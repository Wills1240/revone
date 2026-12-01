// Stockage chiffré des fichiers importés.
//
// Chaque fichier a sa propre clé (DEK, 256 bits), elle-même chiffrée par une clé maîtresse (KEK) dérivée d'APP_SECRET.
// Le contenu est découpé en blocs de 64 Ko chiffrés en AES-256-GCM (construction « STREAM ») :
//   - nonce = numéro du bloc (unique, la clé étant propre au fichier) ;
//   - données associées = identifiant du fichier + numéro du bloc + indicateur « dernier bloc »,
//     ce qui interdit de permuter, déplacer ou tronquer des blocs sans que la lecture échoue.
// Les lectures partielles (Range) ne déchiffrent que les blocs concernés, chacun étant authentifié.
//
// Format sur disque : en-tête de 16 octets (« RVE1 », version, taille de bloc) suivi des blocs (chiffré + étiquette).
import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { Transform, Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { config } from './config.js';
import { deriveKey } from './security.js';

export const UPLOAD_DIR = path.join(config.dataDir, 'uploads');
export const ENC_ALG = 'aes-256-gcm-stream64k-v1';
const MAGIC = Buffer.from('RVE1', 'ascii');
const VERSION = 1;
const HEADER_LEN = 16;
export const CHUNK = 64 * 1024;
const TAG = 16;

const KEK = deriveKey('revone/file-kek/v1');

export class IntegrityError extends Error {
  constructor(message) { super(message); this.name = 'IntegrityError'; this.code = 'integrity'; }
}

export const uploadPath = (id) => {
  if (!/^[a-f0-9]{24}$/.test(String(id))) throw new Error('Identifiant de fichier invalide.');
  return path.join(UPLOAD_DIR, id);
};

// ── Clés de fichier ──────────────────────────────────────────────────────────
export function newFileKey() {
  const dek = crypto.randomBytes(32);
  return { dek, wrapped: wrapKey(dek) };
}
function wrapKey(dek) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', KEK, iv);
  c.setAAD(Buffer.from('revone-dek-v1'));
  const ct = Buffer.concat([c.update(dek), c.final()]);
  return `k1:${Buffer.concat([iv, c.getAuthTag(), ct]).toString('base64url')}`;
}
export function unwrapKey(wrapped) {
  const raw = String(wrapped || '');
  if (!raw.startsWith('k1:')) throw new IntegrityError('Clé de fichier absente ou illisible.');
  const buf = Buffer.from(raw.slice(3), 'base64url');
  if (buf.length !== 12 + 16 + 32) throw new IntegrityError('Clé de fichier corrompue.');
  try {
    const d = crypto.createDecipheriv('aes-256-gcm', KEK, buf.subarray(0, 12));
    d.setAAD(Buffer.from('revone-dek-v1'));
    d.setAuthTag(buf.subarray(12, 28));
    return Buffer.concat([d.update(buf.subarray(28)), d.final()]);
  } catch {
    throw new IntegrityError('Impossible de déchiffrer la clé du fichier (APP_SECRET modifié ?).');
  }
}

const nonce = (i) => { const n = Buffer.alloc(12); n.writeBigUInt64BE(BigInt(i), 4); return n; };
const aad = (fileId, i, last) => Buffer.from(`revone:${fileId}:${i}:${last ? 1 : 0}`, 'utf8');
const header = () => { const h = Buffer.alloc(HEADER_LEN); MAGIC.copy(h, 0); h.writeUInt8(VERSION, 4); h.writeUInt32BE(CHUNK, 8); return h; };
export const totalChunks = (size) => Math.max(1, Math.ceil(size / CHUNK));
export const encryptedSize = (size) => HEADER_LEN + size + totalChunks(size) * TAG;

// ── Chiffrement en flux ──────────────────────────────────────────────────────
// Calcule aussi l'empreinte SHA-256 du contenu en clair (preuve d'intégrité, export).
export class EncryptStream extends Transform {
  constructor(fileId, dek) {
    super();
    this.fileId = fileId; this.dek = dek;
    this.buf = Buffer.alloc(0); this.index = 0; this.size = 0;
    this.hash = crypto.createHash('sha256');
    this.push(header());
  }
  sealChunk(plain, last) {
    const c = crypto.createCipheriv('aes-256-gcm', this.dek, nonce(this.index));
    c.setAAD(aad(this.fileId, this.index, last));
    const ct = Buffer.concat([c.update(plain), c.final()]);
    this.push(Buffer.concat([ct, c.getAuthTag()]));
    this.index++;
  }
  _transform(chunk, _enc, cb) {
    try {
      this.hash.update(chunk); this.size += chunk.length;
      this.buf = this.buf.length ? Buffer.concat([this.buf, chunk]) : chunk;
      // On garde toujours au moins un octet en réserve : le dernier bloc n'est scellé qu'à la fin du flux.
      while (this.buf.length > CHUNK) {
        this.sealChunk(this.buf.subarray(0, CHUNK), false);
        this.buf = this.buf.subarray(CHUNK);
      }
      cb();
    } catch (e) { cb(e); }
  }
  _flush(cb) {
    try { this.sealChunk(this.buf, true); this.buf = Buffer.alloc(0); this.digest = this.hash.digest('hex'); cb(); } catch (e) { cb(e); }
  }
}

// Taille du contenu en clair déduite de la taille chiffrée (flux dont la longueur n'était pas connue à l'avance).
export function plainSizeFromEncrypted(encLen) {
  const body = encLen - HEADER_LEN;
  if (body < TAG) throw new IntegrityError('Flux chiffré trop court.');
  const chunks = Math.ceil(body / (CHUNK + TAG));
  return body - chunks * TAG;
}

// ── Déchiffrement d'une plage [start, end] (octets du contenu en clair, bornes incluses) ──
// baseOffset : position de l'en-tête « RVE1 » dans le fichier (0 pour les fichiers importés).
export async function* decryptChunks({ file, baseOffset = 0, aadId, key, size, start, end }) {
  const fh = await fsp.open(file, 'r');
  try {
    const stat = await fh.stat();
    if (stat.size - baseOffset !== encryptedSize(size)) throw new IntegrityError('Taille du fichier chiffré incohérente.');
    const head = Buffer.alloc(HEADER_LEN);
    await fh.read(head, 0, HEADER_LEN, baseOffset);
    if (!head.subarray(0, 4).equals(MAGIC) || head.readUInt8(4) !== VERSION || head.readUInt32BE(8) !== CHUNK) throw new IntegrityError('En-tête de fichier chiffré invalide.');
    const fileId = aadId; const dek = key;
    const count = totalChunks(size);
    const first = Math.floor(start / CHUNK);
    const last = Math.floor(end / CHUNK);
    for (let i = first; i <= last; i++) {
      const isLast = i === count - 1;
      const plainLen = isLast ? size - i * CHUNK : CHUNK;
      const enc = Buffer.allocUnsafe(plainLen + TAG);
      const { bytesRead } = await fh.read(enc, 0, enc.length, baseOffset + HEADER_LEN + i * (CHUNK + TAG));
      if (bytesRead !== enc.length) throw new IntegrityError('Fichier chiffré tronqué.');
      let plain;
      try {
        const d = crypto.createDecipheriv('aes-256-gcm', dek, nonce(i));
        d.setAAD(aad(fileId, i, isLast));
        d.setAuthTag(enc.subarray(plainLen));
        plain = Buffer.concat([d.update(enc.subarray(0, plainLen)), d.final()]);
      } catch {
        throw new IntegrityError(`Bloc ${i} altéré : authentification impossible.`);
      }
      const from = i === first ? start - i * CHUNK : 0;
      const to = i === last ? end - i * CHUNK + 1 : plainLen;
      yield plain.subarray(from, to);
    }
  } finally {
    await fh.close();
  }
}

// Ouvre un flux de lecture déchiffré. Le premier bloc est vérifié AVANT de rendre la main :
// une altération est donc signalée par une erreur propre, et non par une réponse HTTP interrompue.
export async function openDecryptedStream(up, start, end) {
  const file = uploadPath(up.id);
  if (!up.enc_alg) {
    // Fichier hérité non encore migré (ne devrait plus exister après la migration au démarrage)
    return fs.createReadStream(file, { start, end });
  }
  if (up.enc_alg !== ENC_ALG) throw new IntegrityError(`Algorithme de chiffrement inconnu : ${up.enc_alg}`);
  const dek = unwrapKey(up.enc_key);
  const gen = decryptChunks({ file, aadId: up.id, key: dek, size: up.size, start, end });
  const firstPiece = await gen.next();
  return Readable.from((async function* () {
    if (!firstPiece.done) yield firstPiece.value;
    yield* gen;
  })(), { objectMode: false });
}

// Lit tout le contenu déchiffré en mémoire (petits fichiers uniquement : export, tests).
export async function readDecrypted(up) {
  const chunks = [];
  for await (const c of await openDecryptedStream(up, 0, Math.max(0, up.size - 1))) chunks.push(c);
  return Buffer.concat(chunks);
}

// Vérifie l'intégrité complète d'un fichier (tous les blocs + empreinte du contenu).
export async function verifyFile(up) {
  const hash = crypto.createHash('sha256');
  for await (const c of await openDecryptedStream(up, 0, Math.max(0, up.size - 1))) hash.update(c);
  const digest = hash.digest('hex');
  if (up.sha256 && digest !== up.sha256) throw new IntegrityError('Empreinte SHA-256 du contenu différente de celle enregistrée.');
  return digest;
}

// Chiffre un fichier en clair existant (migration des fichiers importés avant la version 1.1).
export async function encryptExistingFile(id) {
  const src = uploadPath(id);
  const tmp = `${src}.enc-tmp`;
  const { dek, wrapped } = newFileKey();
  const enc = new EncryptStream(id, dek);
  await pipeline(fs.createReadStream(src), enc, fs.createWriteStream(tmp, { mode: 0o600 }));
  const fh = await fsp.open(tmp, 'r+'); await fh.sync(); await fh.close();
  await fsp.rename(tmp, src);
  return { encAlg: ENC_ALG, encKey: wrapped, sha256: enc.digest, size: enc.size };
}

export async function removeStoredFile(id) {
  await fsp.rm(uploadPath(id), { force: true });
}

// Espace disque disponible sur le volume des données (octets)
export function diskFreeBytes() {
  try {
    const s = fs.statfsSync(UPLOAD_DIR);
    return Number(s.bavail) * Number(s.bsize);
  } catch { return null; }
}
