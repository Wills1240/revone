// @ts-check
// Primitives de sécurité : mots de passe, jetons signés, chiffrement de champs, dérivation de clés, TOTP.
// Module pur : aucun accès à la base ni au réseau.
import crypto from 'node:crypto';
import { SECRET } from './config.js';

/** @param {Buffer | Uint8Array | string} buf */
const b64u = (buf) => Buffer.from(buf).toString('base64url');

// ── Mots de passe (scrypt, asynchrone : le serveur n'est jamais bloqué) ─────
// Format courant : scrypt2$N$r$p$sel$empreinte. L'ancien format « scrypt$sel$empreinte » (N=16384) reste vérifiable
// et est automatiquement re-haché à la connexion suivante (voir needsRehash).
const SCRYPT = { N: 32768, r: 8, p: 1, keylen: 64 };
const LEGACY = { N: 16384, r: 8, p: 1 };

/**
 * @param {string} password @param {Buffer} salt @param {number} keylen
 * @param {{ N: number, r: number, p: number }} params
 * @returns {Promise<Buffer>}
 */
function scryptAsync(password, salt, keylen, params) {
  const maxmem = 256 * params.N * params.r + 1024 * 1024;
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, keylen, { ...params, maxmem }, (err, key) => (err ? reject(err) : resolve(key)));
  });
}

/** @param {string} password @returns {Promise<string>} */
export async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const { N, r, p, keylen } = SCRYPT;
  const hash = await scryptAsync(String(password), salt, keylen, { N, r, p });
  return `scrypt2$${N}$${r}$${p}$${b64u(salt)}$${b64u(hash)}`;
}

/** @param {unknown} stored */
function parseHash(stored) {
  const parts = String(stored || '').split('$');
  if (parts[0] === 'scrypt2' && parts.length === 6) {
    const [, N, r, p, salt, hash] = parts;
    return { params: { N: Number(N), r: Number(r), p: Number(p) }, salt, hash };
  }
  if (parts[0] === 'scrypt' && parts.length === 3) return { params: LEGACY, salt: parts[1], hash: parts[2] };
  return null;
}

/** @param {string} password @param {unknown} stored @returns {Promise<boolean>} */
export async function verifyPassword(password, stored) {
  const parsed = parseHash(stored);
  if (!parsed) return false;
  const { N, r, p } = parsed.params;
  if (!Number.isInteger(N) || N < 1024 || N > 1 << 20 || !Number.isInteger(r) || r < 1 || r > 32 || !Number.isInteger(p) || p < 1 || p > 16) return false;
  try {
    const expected = Buffer.from(parsed.hash, 'base64url');
    if (expected.length < 16) return false;
    const actual = await scryptAsync(String(password), Buffer.from(parsed.salt, 'base64url'), expected.length, { N, r, p });
    return crypto.timingSafeEqual(expected, actual);
  } catch { return false; }
}

/** Vrai si l'empreinte stockée utilise des paramètres plus faibles que les paramètres actuels. @param {unknown} stored */
export function needsRehash(stored) {
  const parsed = parseHash(stored);
  return !parsed || String(stored).startsWith('scrypt$') || parsed.params.N < SCRYPT.N;
}

// Empreinte factice calculée une fois : la vérification d'un compte inexistant coûte autant qu'un vrai mot de passe.
/** @type {Promise<string>} */
export const DUMMY_HASH = hashPassword(crypto.randomBytes(16).toString('hex'));

// Règle de robustesse (alignée avec l'indicateur du formulaire d'inscription)
/** @param {unknown} pw @returns {string | null} */
export function passwordIssue(pw) {
  if (typeof pw !== 'string' || pw.length < 8) return 'Le mot de passe doit contenir au moins 8 caractères.';
  if (pw.length > 200) return 'Mot de passe trop long.';
  if (characterClasses(pw) < 3) return 'Utilisez au moins 3 types de caractères (minuscules, majuscules, chiffres, symboles).';
  return null;
}
/** @param {string} s */
export function characterClasses(s) {
  let n = 0;
  if (/[a-z]/.test(s)) n++;
  if (/[A-Z]/.test(s)) n++;
  if (/\d/.test(s)) n++;
  if (/[^A-Za-z0-9]/.test(s)) n++;
  return n;
}

// ── Jetons signés HS256 ──────────────────────────────────────────────────────
/** @param {Record<string, unknown>} payload @param {number} ttlSeconds */
export function signToken(payload, ttlSeconds) {
  const now = Math.floor(Date.now() / 1000);
  const header = b64u(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64u(JSON.stringify({ ...payload, iat: now, exp: now + Math.max(1, Math.floor(ttlSeconds)) }));
  const sig = crypto.createHmac('sha256', SECRET).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${sig}`;
}
/**
 * @param {unknown} token @param {string} [expectedKind]
 * @returns {Record<string, any> | null}
 */
export function verifyToken(token, expectedKind) {
  try {
    const [h, b, s] = String(token || '').split('.');
    if (!h || !b || !s) return null;
    const expected = crypto.createHmac('sha256', SECRET).update(`${h}.${b}`).digest();
    const given = Buffer.from(s, 'base64url');
    if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return null;
    const payload = JSON.parse(Buffer.from(b, 'base64url').toString('utf8'));
    if (!payload || typeof payload !== 'object') return null;
    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return null;
    if (expectedKind && payload.kind !== expectedKind) return null;
    return payload;
  } catch { return null; }
}

// ── Aléatoire ────────────────────────────────────────────────────────────────
export const randomToken = (bytes = 24) => crypto.randomBytes(bytes).toString('hex');
export const uuid = () => crypto.randomUUID();
export const newId = () => crypto.randomBytes(12).toString('hex'); // 24 car. hexadécimaux
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function randomCode(n = 8) {
  let out = '';
  for (let i = 0; i < n; i++) out += CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)];
  return out;
}
export const randomDigits = (n = 6) => String(crypto.randomInt(0, 10 ** n)).padStart(n, '0');

// ── Empreintes ───────────────────────────────────────────────────────────────
/** HMAC avec poivre applicatif (codes d'accès, OTP, codes de secours). @param {unknown} value */
export const hmac = (value) => crypto.createHmac('sha256', SECRET).update(String(value)).digest('hex');
/** @param {unknown} value */
export const sha256 = (value) => crypto.createHash('sha256').update(String(value)).digest('hex');
/** @param {unknown} a @param {unknown} b */
export function safeEqual(a, b) {
  const x = Buffer.from(String(a)); const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

// JSON canonique : clés triées récursivement, valeurs « undefined » omises. Sert au hachage du journal.
/** @param {unknown} value @returns {string} */
export function canonicalJson(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value ?? null);
  if (Array.isArray(value)) return `[${value.map((v) => canonicalJson(v === undefined ? null : v)).join(',')}]`;
  const obj = /** @type {Record<string, unknown>} */ (value);
  const keys = Object.keys(obj).filter((k) => obj[k] !== undefined).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(',')}}`;
}

// ── Dérivation de clés (HKDF-SHA256) à partir du secret applicatif ───────────
/** @param {string} info @returns {Buffer} */
export function deriveKey(info) {
  return Buffer.from(crypto.hkdfSync('sha256', Buffer.from(SECRET, 'utf8'), Buffer.from('revone', 'utf8'), Buffer.from(info, 'utf8'), 32));
}

// ── Chiffrement de champs au repos (secrets TOTP, mots de passe SMTP, clés API) ──
const encKey = crypto.createHash('sha256').update(`enc:${SECRET}`).digest();
/** @param {unknown} text */
export function encrypt(text) {
  if (text === undefined || text === null || text === '') return '';
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', encKey, iv);
  const data = Buffer.concat([c.update(String(text), 'utf8'), c.final()]);
  return `enc1:${b64u(iv)}:${b64u(c.getAuthTag())}:${b64u(data)}`;
}
/** @param {unknown} payload */
export function decrypt(payload) {
  try {
    const [tag, iv, auth, data] = String(payload).split(':');
    if (tag !== 'enc1') return String(payload ?? '');
    const d = crypto.createDecipheriv('aes-256-gcm', encKey, Buffer.from(iv, 'base64url'));
    d.setAuthTag(Buffer.from(auth, 'base64url'));
    return Buffer.concat([d.update(Buffer.from(data, 'base64url')), d.final()]).toString('utf8');
  } catch { return ''; }
}

// ── TOTP (RFC 6238) ──────────────────────────────────────────────────────────
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
/** @param {Uint8Array} buf */
export function base32Encode(buf) {
  let bits = 0, value = 0, out = '';
  for (const byte of buf) {
    value = (value << 8) | byte; bits += 8;
    while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}
/** @param {string} str */
export function base32Decode(str) {
  let bits = 0, value = 0; const out = [];
  for (const ch of str.replace(/=+$/, '').toUpperCase()) {
    const i = B32.indexOf(ch); if (i < 0) continue;
    value = (value << 5) | i; bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}
export const newTotpSecret = () => base32Encode(crypto.randomBytes(20));
/** @param {string} secret @param {number} counter */
export function totpAt(secret, counter) {
  const buf = Buffer.alloc(8); buf.writeBigUInt64BE(BigInt(counter));
  const h = crypto.createHmac('sha1', base32Decode(secret)).update(buf).digest();
  const o = h[h.length - 1] & 15;
  const code = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(code % 1_000_000).padStart(6, '0');
}
/** @param {string} secret @param {unknown} code */
export function verifyTotp(secret, code, window = 1) {
  const c = String(code || '').replace(/\s/g, '');
  if (!secret || !/^\d{6}$/.test(c)) return false;
  const now = Math.floor(Date.now() / 30000);
  for (let w = -window; w <= window; w++) if (safeEqual(totpAt(secret, now + w), c)) return true;
  return false;
}
/** @param {string} secret @param {string} email */
export const totpUri = (secret, email) =>
  `otpauth://totp/REVONE:${encodeURIComponent(email)}?secret=${secret}&issuer=REVONE&digits=6&period=30`;
