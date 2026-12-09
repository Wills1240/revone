// Utilisateurs, codes à usage unique (OTP) et magasin clé-valeur.
import { db, nowIso } from './connection.js';

export const userByEmail = (email) => db.prepare('SELECT * FROM users WHERE email = ?').get(String(email || '').trim().toLowerCase());
export const userByGoogleSub = (sub) => db.prepare('SELECT * FROM users WHERE google_sub = ?').get(String(sub));
export const userById = (id) => db.prepare('SELECT * FROM users WHERE id = ?').get(String(id));
export const countUsers = () => db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
export const countAdmins = () => db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'admin'").get().n;
export const listUsers = () => db.prepare('SELECT * FROM users ORDER BY created_date DESC').all();
export const listAdminEmails = () => db.prepare("SELECT email FROM users WHERE role = 'admin' AND email_verified = 1").all().map((r) => r.email);

export function publicUser(u) {
  if (!u) return null;
  return {
    id: u.id, email: u.email, full_name: u.full_name, role: u.role, email_verified: !!u.email_verified, mfa_enabled: !!u.mfa_enabled,
    has_password: !!u.password_hash, google_linked: !!u.google_sub,
    created_date: u.created_date, updated_date: u.updated_date, last_login: u.last_login, storage_quota_mb: u.storage_quota_mb ?? null,
  };
}

export function createUser({ id, email, fullName, passwordHash, role }) {
  const now = nowIso();
  db.prepare('INSERT INTO users (id, email, full_name, password_hash, role, email_verified, created_date, updated_date) VALUES (?,?,?,?,?,0,?,?)')
    .run(id, email, fullName, passwordHash, role, now, now);
  return userById(id);
}

// Mise à jour de colonnes explicitement autorisées (jamais de nom de colonne venant du client).
const UPDATABLE = new Set(['full_name', 'password_hash', 'role', 'email_verified', 'totp_secret', 'mfa_enabled', 'pending_totp_secret', 'backup_codes', 'failed_logins', 'locked_until', 'last_login', 'storage_quota_mb', 'google_sub']);
export function updateUser(id, patch, { bumpTokenVersion = false } = {}) {
  const keys = Object.keys(patch).filter((k) => UPDATABLE.has(k));
  const sets = keys.map((k) => `${k} = ?`);
  if (bumpTokenVersion) sets.push('token_version = token_version + 1');
  sets.push('updated_date = ?');
  db.prepare(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`).run(...keys.map((k) => patch[k]), nowIso(), String(id));
  return userById(id);
}
// Connexion réussie : remise à zéro des échecs (sans toucher à updated_date)
export function recordLogin(id) {
  db.prepare('UPDATE users SET last_login = ?, failed_logins = 0, locked_until = NULL WHERE id = ?').run(nowIso(), id);
}
export function recordFailedLogin(id, failedCount, lockedUntil) {
  db.prepare('UPDATE users SET failed_logins = ?, locked_until = ? WHERE id = ?').run(failedCount, lockedUntil, id);
}
export const deleteUserRow = (id) => db.prepare('DELETE FROM users WHERE id = ?').run(id).changes > 0;

// OTP (vérification d'e-mail, réinitialisation)
export function putOtp(email, kind, codeHash, expiresAt) {
  db.prepare('INSERT OR REPLACE INTO otps (email, kind, code_hash, expires_at, attempts, created_date) VALUES (?,?,?,?,0,?)').run(email, kind, codeHash, expiresAt, nowIso());
}
export const getOtp = (email, kind) => db.prepare('SELECT * FROM otps WHERE email = ? AND kind = ?').get(email, kind);
export const getOtpByHash = (kind, codeHash) => db.prepare('SELECT * FROM otps WHERE kind = ? AND code_hash = ?').get(kind, codeHash);
export const bumpOtpAttempts = (email, kind) => db.prepare('UPDATE otps SET attempts = attempts + 1 WHERE email = ? AND kind = ?').run(email, kind);
export const deleteOtp = (email, kind) => db.prepare('DELETE FROM otps WHERE email = ? AND kind = ?').run(email, kind);
export const deleteOtpsFor = (email) => db.prepare('DELETE FROM otps WHERE email = ?').run(email);
export const purgeExpiredOtps = () => db.prepare('DELETE FROM otps WHERE expires_at < ?').run(nowIso()).changes;

// Clé-valeur
export const kvGet = (k) => db.prepare('SELECT value FROM kv WHERE key = ?').get(k)?.value ?? null;
export const kvSet = (k, v) => db.prepare('INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(k, String(v));
export const kvDelete = (k) => db.prepare('DELETE FROM kv WHERE key = ?').run(k);
