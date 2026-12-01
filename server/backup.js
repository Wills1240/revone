// Sauvegardes chiffrées : base SQLite (copie cohérente à chaud), fichiers importés (déjà chiffrés) et secret applicatif,
// réunis dans une archive unique chiffrée par BACKUP_KEY (scrypt puis AES-256-GCM par blocs authentifiés).
//
// Format « .rvbk » :
//   ligne 1 : « RVBK1 »
//   ligne 2 : en-tête JSON en clair (version, date, paramètres de dérivation de clé) ; aucune donnée sensible
//   suite   : flux chiffré (même construction que les fichiers, voir storage.js) contenant des entrées
//             [longueur du nom : u16][nom][taille : u64][contenu], terminées par un nom vide.
import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { config, SECRET } from './config.js';
import { db, SCHEMA_VERSION, kvGet, kvSet } from './db/index.js';
import { EncryptStream, decryptChunks, plainSizeFromEncrypted, IntegrityError, UPLOAD_DIR } from './storage.js';
import { log } from './logger.js';

const MAGIC_LINE = 'RVBK1\n';
const KDF = { N: 32768, r: 8, p: 1 };

export const backupConfigured = () => (config.backup.key || '').length >= 32;

function deriveBackupKey(passphrase, salt, params = KDF) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(String(passphrase), salt, 32, { ...params, maxmem: 256 * params.N * params.r + 1024 * 1024 }, (e, k) => (e ? reject(e) : resolve(k)));
  });
}

function frameHeader(name, size) {
  const nameBuf = Buffer.from(name, 'utf8');
  const h = Buffer.alloc(2 + nameBuf.length + 8);
  h.writeUInt16BE(nameBuf.length, 0); nameBuf.copy(h, 2); h.writeBigUInt64BE(BigInt(size), 2 + nameBuf.length);
  return h;
}

async function* archiveEntries(entries) {
  for (const e of entries) {
    if (e.buffer) { yield frameHeader(e.name, e.buffer.length); if (e.buffer.length) yield e.buffer; continue; }
    const { size } = await fsp.stat(e.file);
    yield frameHeader(e.name, size);
    let written = 0;
    for await (const chunk of fs.createReadStream(e.file)) { written += chunk.length; yield chunk; }
    if (written !== size) throw new Error(`Fichier modifié pendant la sauvegarde : ${e.name}`);
  }
  yield Buffer.from([0, 0]); // fin d'archive
}

let running = null;

// Crée une sauvegarde complète. Une seule à la fois.
export function runBackup({ reason = 'scheduled' } = {}) {
  if (!backupConfigured()) return Promise.reject(new Error('BACKUP_KEY absent ou trop court (32 caractères minimum).'));
  if (running) return running;
  running = doBackup(reason).finally(() => { running = null; });
  return running;
}

async function doBackup(reason) {
  const started = Date.now();
  const id = crypto.randomBytes(8).toString('hex');
  const createdAt = new Date().toISOString();
  const stamp = createdAt.replace(/[-:]/g, '').replace(/\..+$/, '').replace('T', '-');
  await fsp.mkdir(config.backup.dir, { recursive: true });
  const name = `revone-backup-${stamp}-${id.slice(0, 6)}.rvbk`;
  const target = path.join(config.backup.dir, name);
  const part = `${target}.part`;
  const snapshot = path.join(config.backup.dir, `.snapshot-${id}.db`);
  try {
    await db.backup(snapshot); // copie cohérente de la base, sans interrompre le service
    const uploads = db.prepare('SELECT id, size, sha256, enc_alg FROM uploads').all();
    const entries = [];
    const missing = [];
    for (const up of uploads) {
      const file = path.join(UPLOAD_DIR, up.id);
      if (fs.existsSync(file)) entries.push({ name: `uploads/${up.id}`, file }); else missing.push(up.id);
    }
    const manifest = {
      format: 'revone-backup-v1', id, created_at: createdAt, reason, app_version: config.version, schema: SCHEMA_VERSION,
      uploads: uploads.length - missing.length, missing_uploads: missing,
    };
    const all = [
      { name: 'manifest.json', buffer: Buffer.from(JSON.stringify(manifest, null, 2)) },
      { name: 'secret.json', buffer: Buffer.from(JSON.stringify({ APP_SECRET: SECRET })) },
      { name: 'revone.db', file: snapshot },
      ...entries,
    ];
    const salt = crypto.randomBytes(16);
    const key = await deriveBackupKey(config.backup.key, salt);
    const header = { format: 'revone-backup-v1', id, created_at: createdAt, app_version: config.version, kdf: { alg: 'scrypt', ...KDF, salt: salt.toString('base64url') } };
    const out = fs.createWriteStream(part, { mode: 0o600 });
    out.write(MAGIC_LINE + JSON.stringify(header) + '\n');
    await pipeline(Readable.from(archiveEntries(all)), new EncryptStream(`backup:${id}`, key), out);
    const fh = await fsp.open(part, 'r+'); await fh.sync(); await fh.close();
    await fsp.rename(part, target);
    const { size } = await fsp.stat(target);
    let copied = null;
    if (config.backup.copyDir) {
      try { await fsp.mkdir(config.backup.copyDir, { recursive: true }); await fsp.copyFile(target, path.join(config.backup.copyDir, name)); copied = config.backup.copyDir; } catch (e) { log.error('backup.copy_failed', { error: e }); }
    }
    await applyRetention();
    const result = { file: name, size, created_at: createdAt, uploads: manifest.uploads, missing_uploads: missing.length, copied_to: copied, duration_ms: Date.now() - started };
    kvSet('last_backup', JSON.stringify(result));
    log.info('backup.created', result);
    if (missing.length) log.warn('backup.missing_uploads', { count: missing.length });
    return result;
  } catch (e) {
    await fsp.rm(part, { force: true });
    log.error('backup.failed', { error: e });
    throw e;
  } finally {
    await fsp.rm(snapshot, { force: true });
  }
}

async function applyRetention() {
  const files = listBackups();
  for (const f of files.slice(config.backup.retention)) {
    await fsp.rm(path.join(config.backup.dir, f.file), { force: true });
    log.info('backup.rotated', { file: f.file });
  }
}

export function listBackups() {
  if (!fs.existsSync(config.backup.dir)) return [];
  return fs.readdirSync(config.backup.dir)
    .filter((f) => /^revone-backup-.+\.rvbk$/.test(f))
    .map((f) => { const s = fs.statSync(path.join(config.backup.dir, f)); return { file: f, size: s.size, created_at: s.mtime.toISOString() }; })
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}
export const lastBackupInfo = () => { try { return JSON.parse(kvGet('last_backup') || 'null'); } catch { return null; } };

// ── Lecture d'une archive ────────────────────────────────────────────────────
async function readHeader(file) {
  const fh = await fsp.open(file, 'r');
  try {
    const buf = Buffer.alloc(4096);
    const { bytesRead } = await fh.read(buf, 0, buf.length, 0);
    const text = buf.subarray(0, bytesRead).toString('utf8');
    if (!text.startsWith(MAGIC_LINE)) throw new IntegrityError('Ce fichier n\'est pas une sauvegarde REVONE.');
    const end = text.indexOf('\n', MAGIC_LINE.length);
    if (end < 0) throw new IntegrityError('En-tête de sauvegarde illisible.');
    const header = JSON.parse(text.slice(MAGIC_LINE.length, end));
    return { header, offset: Buffer.byteLength(text.slice(0, end + 1), 'utf8') };
  } finally { await fh.close(); }
}

// Restaure une archive dans un dossier de données vide. Retourne le manifeste et le secret applicatif.
export async function restoreBackup(file, targetDir, passphrase) {
  const { header, offset } = await readHeader(file);
  if (header.format !== 'revone-backup-v1') throw new IntegrityError(`Format de sauvegarde inconnu : ${header.format}`);
  const salt = Buffer.from(header.kdf.salt, 'base64url');
  const key = await deriveBackupKey(passphrase, salt, { N: header.kdf.N, r: header.kdf.r, p: header.kdf.p });
  const { size: total } = await fsp.stat(file);
  const size = plainSizeFromEncrypted(total - offset);
  await fsp.mkdir(path.join(targetDir, 'uploads'), { recursive: true });

  let manifest = null; let secret = null; const restored = [];
  let pending = Buffer.alloc(0);
  let current = null; // { name, remaining, fh, chunks }
  let finished = false;
  const openEntry = async (name, entrySize) => {
    if (name.includes('..') || path.isAbsolute(name) || !/^(manifest\.json|secret\.json|revone\.db|uploads\/[a-f0-9]{24})$/.test(name)) throw new IntegrityError(`Entrée d'archive inattendue : ${name}`);
    if (name === 'manifest.json' || name === 'secret.json') return { name, remaining: entrySize, chunks: [] };
    const fh = await fsp.open(path.join(targetDir, name), 'w', 0o600);
    return { name, remaining: entrySize, fh };
  };
  const closeEntry = async (e) => {
    if (e.fh) { await e.fh.sync(); await e.fh.close(); restored.push(e.name); return; }
    const json = JSON.parse(Buffer.concat(e.chunks).toString('utf8'));
    if (e.name === 'manifest.json') manifest = json; else secret = json.APP_SECRET;
  };
  try {
    for await (const piece of decryptChunks({ file, baseOffset: offset, aadId: `backup:${header.id}`, key, size, start: 0, end: Math.max(0, size - 1) })) {
      pending = pending.length ? Buffer.concat([pending, piece]) : piece;
      while (pending.length) {
        if (finished) throw new IntegrityError('Données après la fin de l\'archive.');
        if (!current) {
          if (pending.length < 2) break;
          const nameLen = pending.readUInt16BE(0);
          if (nameLen === 0) { finished = true; pending = pending.subarray(2); continue; }
          if (pending.length < 2 + nameLen + 8) break;
          const name = pending.subarray(2, 2 + nameLen).toString('utf8');
          const entrySize = Number(pending.readBigUInt64BE(2 + nameLen));
          pending = pending.subarray(2 + nameLen + 8);
          current = await openEntry(name, entrySize);
          if (current.remaining === 0) { await closeEntry(current); current = null; }
          continue;
        }
        const take = Math.min(current.remaining, pending.length);
        const part = pending.subarray(0, take);
        if (current.fh) await current.fh.write(part); else current.chunks.push(Buffer.from(part));
        current.remaining -= take; pending = pending.subarray(take);
        if (current.remaining === 0) { await closeEntry(current); current = null; }
      }
    }
  } catch (e) {
    if (current?.fh) await current.fh.close().catch(() => {});
    if (e instanceof IntegrityError && /Bloc 0/.test(e.message)) throw new IntegrityError('Déchiffrement impossible : BACKUP_KEY incorrect ou archive altérée.');
    throw e;
  }
  if (!finished || current) throw new IntegrityError('Archive incomplète.');
  if (!manifest || !secret) throw new IntegrityError('Archive incomplète (manifeste ou secret manquant).');
  return { manifest, secret, restored };
}
