// Primitives de sécurité : mots de passe, jetons signés, chiffrement, TOTP, limitation de débit.
import crypto from 'node:crypto';
import { SECRET } from './config.js';

const b64u = (buf) => Buffer.from(buf).toString('base64url');

// ── Mots de passe (scrypt) ───────────────────────────────────────────────────
export function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${b64u(salt)}$${b64u(hash)}`;
}
export function verifyPassword(password, stored) {
  try {
    const [algo, salt, hash] = String(stored).split('$');
    if (algo !== 'scrypt') return false;
    const expected = Buffer.from(hash, 'base64url');
    const actual = crypto.scryptSync(password, Buffer.from(salt, 'base64url'), expected.length, { N: 16384, r: 8, p: 1 });
    return crypto.timingSafeEqual(expected, actual);
  } catch { return false; }
}
// Règle de robustesse (alignée avec l'indicateur du formulaire d'inscription)
export function passwordIssue(pw) {
  if (typeof pw !== 'string' || pw.length < 8) return 'Le mot de passe doit contenir au moins 8 caractères.';
  if (pw.length > 200) return 'Mot de passe trop long.';
  let s = 0;
  if (/[a-z]/.test(pw)) s++; if (/[A-Z]/.test(pw)) s++; if (/\d/.test(pw)) s++; if (/[^A-Za-z0-9]/.test(pw)) s++;
  if (s < 3) return 'Utilisez au moins 3 types de caractères (minuscules, majuscules, chiffres, symboles).';
  return null;
}

// ── Jetons signés HS256 ──────────────────────────────────────────────────────
export function signToken(payload, ttlSeconds) {
  const header = b64u(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64u(JSON.stringify({ ...payload, iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + ttlSeconds }));
  const sig = crypto.createHmac('sha256', SECRET).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${sig}`;
}
export function verifyToken(token, expectedKind) {
  try {
    const [h, b, s] = String(token).split('.');
    if (!h || !b || !s) return null;
    const expected = crypto.createHmac('sha256', SECRET).update(`${h}.${b}`).digest();
    const given = Buffer.from(s, 'base64url');
    if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return null;
    const payload = JSON.parse(Buffer.from(b, 'base64url').toString('utf8'));
    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return null;
    if (expectedKind && payload.kind !== expectedKind) return null;
    return payload;
  } catch { return null; }
}

// ── Aléatoire ────────────────────────────────────────────────────────────────
export const randomToken = (bytes = 24) => crypto.randomBytes(bytes).toString('hex');
export const uuid = () => crypto.randomUUID();
export const newId = () => crypto.randomBytes(12).toString('hex'); // 24 car. hex, comme les ids existants
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function randomCode(n = 8) {
  let out = '';
  for (let i = 0; i < n; i++) out += CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)];
  return out;
}
export const randomDigits = (n = 6) => String(crypto.randomInt(0, 10 ** n)).padStart(n, '0');

// ── Hachage de codes d'accès (HMAC avec poivre applicatif) ───────────────────
export const hmac = (value) => crypto.createHmac('sha256', SECRET).update(String(value)).digest('hex');
export const sha256 = (value) => crypto.createHash('sha256').update(String(value)).digest('hex');
export function safeEqual(a, b) {
  const x = Buffer.from(String(a)); const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

// ── Chiffrement au repos (clés API des moyens de paiement, secret TOTP) ──────
const encKey = crypto.createHash('sha256').update(`enc:${SECRET}`).digest();
export function encrypt(text) {
  if (text === undefined || text === null || text === '') return '';
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', encKey, iv);
  const data = Buffer.concat([c.update(String(text), 'utf8'), c.final()]);
  return `enc1:${b64u(iv)}:${b64u(c.getAuthTag())}:${b64u(data)}`;
}
export function decrypt(payload) {
  try {
    const [tag, iv, auth, data] = String(payload).split(':');
    if (tag !== 'enc1') return String(payload);
    const d = crypto.createDecipheriv('aes-256-gcm', encKey, Buffer.from(iv, 'base64url'));
    d.setAuthTag(Buffer.from(auth, 'base64url'));
    return Buffer.concat([d.update(Buffer.from(data, 'base64url')), d.final()]).toString('utf8');
  } catch { return ''; }
}

// ── TOTP (RFC 6238) ──────────────────────────────────────────────────────────
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function base32Encode(buf) {
  let bits = 0, value = 0, out = '';
  for (const byte of buf) {
    value = (value << 8) | byte; bits += 8;
    while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}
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
export function totpAt(secret, counter) {
  const buf = Buffer.alloc(8); buf.writeBigUInt64BE(BigInt(counter));
  const h = crypto.createHmac('sha1', base32Decode(secret)).update(buf).digest();
  const o = h[h.length - 1] & 15;
  const code = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(code % 1_000_000).padStart(6, '0');
}
export function verifyTotp(secret, code, window = 1) {
  const c = String(code || '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(c)) return false;
  const now = Math.floor(Date.now() / 30000);
  for (let w = -window; w <= window; w++) if (safeEqual(totpAt(secret, now + w), c)) return true;
  return false;
}
export const totpUri = (secret, email) =>
  `otpauth://totp/REVONE:${encodeURIComponent(email)}?secret=${secret}&issuer=REVONE&digits=6&period=30`;

// ── Limitation de débit en mémoire ───────────────────────────────────────────
const buckets = new Map();
export function rateLimit(key, max, windowMs) {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.reset < now) { buckets.set(key, { count: 1, reset: now + windowMs }); return { ok: true, remaining: max - 1, retryAfter: 0 }; }
  b.count++;
  if (b.count > max) return { ok: false, remaining: 0, retryAfter: Math.ceil((b.reset - now) / 1000) };
  return { ok: true, remaining: max - b.count, retryAfter: 0 };
}
export const rateReset = (key) => buckets.delete(key);
setInterval(() => { const n = Date.now(); for (const [k, v] of buckets) if (v.reset < n) buckets.delete(k); }, 60_000).unref();
