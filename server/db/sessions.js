// Limites de débit persistantes et sessions de lecture du lecteur sécurisé.
import { db } from './connection.js';
import { sha256 } from '../security.js';

// ── Limitation de débit (survit aux redémarrages) ────────────────────────────
// Les clés sont hachées : aucune adresse e-mail ni IP n'est stockée en clair dans cette table.
const rateStmt = db.prepare(`
  INSERT INTO rate_limits (key, count, reset_at) VALUES (?, 1, ?)
  ON CONFLICT(key) DO UPDATE SET
    count = CASE WHEN rate_limits.reset_at <= ? THEN 1 ELSE rate_limits.count + 1 END,
    reset_at = CASE WHEN rate_limits.reset_at <= ? THEN excluded.reset_at ELSE rate_limits.reset_at END
  RETURNING count, reset_at`);
export function hitRateLimit(key, max, windowMs) {
  const now = Date.now();
  const row = rateStmt.get(sha256(`rl:${key}`), now + windowMs, now, now);
  if (row.count > max) return { ok: false, remaining: 0, retryAfter: Math.max(1, Math.ceil((row.reset_at - now) / 1000)) };
  return { ok: true, remaining: max - row.count, retryAfter: 0 };
}
export const resetRateLimit = (key) => db.prepare('DELETE FROM rate_limits WHERE key = ?').run(sha256(`rl:${key}`));
export const purgeRateLimits = () => db.prepare('DELETE FROM rate_limits WHERE reset_at <= ?').run(Date.now()).changes;

// ── Sessions de lecture ──────────────────────────────────────────────────────
export function createViewerSession(s) {
  db.prepare(`INSERT INTO viewer_sessions (id, link_id, email, name, ip, ua_hash, device, consent_version, created_at, last_seen_at, expires_at)
    VALUES (@id, @link_id, @email, @name, @ip, @ua_hash, @device, @consent_version, @created_at, @last_seen_at, @expires_at)`).run(s);
  return getViewerSession(s.id);
}
export const getViewerSession = (id) => db.prepare('SELECT * FROM viewer_sessions WHERE id = ?').get(String(id));
export function touchViewerSession(id, { lastSeenAt, expiresAt }) {
  db.prepare('UPDATE viewer_sessions SET last_seen_at = ?, expires_at = COALESCE(?, expires_at) WHERE id = ? AND revoked_at IS NULL').run(lastSeenAt, expiresAt ?? null, id);
}
export function revokeViewerSession(id, reason) {
  return db.prepare('UPDATE viewer_sessions SET revoked_at = ?, revoked_reason = ? WHERE id = ? AND revoked_at IS NULL').run(Date.now(), reason, id).changes > 0;
}
export function revokeLinkSessions(linkId, reason) {
  return db.prepare('UPDATE viewer_sessions SET revoked_at = ?, revoked_reason = ? WHERE link_id = ? AND revoked_at IS NULL AND expires_at > ?').run(Date.now(), reason, linkId, Date.now()).changes;
}
export function activeLinkSessions(linkId) {
  return db.prepare('SELECT * FROM viewer_sessions WHERE link_id = ? AND revoked_at IS NULL AND expires_at > ? ORDER BY created_at DESC').all(linkId, Date.now());
}
export const deleteLinkSessions = (linkId) => db.prepare('DELETE FROM viewer_sessions WHERE link_id = ?').run(linkId).changes;
// Les sessions expirées depuis plus de 30 jours n'ont plus d'utilité
export const purgeViewerSessions = () => db.prepare('DELETE FROM viewer_sessions WHERE expires_at < ?').run(Date.now() - 30 * 86400_000).changes;

// ── Ancrages du journal ─────────────────────────────────────────────────────
export const lastAnchor = () => db.prepare('SELECT * FROM anchors ORDER BY id DESC LIMIT 1').get() || null;
export const listAnchors = (limit = 50) => db.prepare('SELECT * FROM anchors ORDER BY id DESC LIMIT ?').all(limit);
export function insertAnchor(a) {
  const info = db.prepare('INSERT INTO anchors (created_at, prev_digest, digest, heads, links_count, events_count, published) VALUES (?,?,?,?,?,?,?)')
    .run(a.created_at, a.prev_digest, a.digest, a.heads, a.links_count, a.events_count, a.published || '{}');
  return db.prepare('SELECT * FROM anchors WHERE id = ?').get(info.lastInsertRowid);
}
export const setAnchorPublished = (id, published) => db.prepare('UPDATE anchors SET published = ? WHERE id = ?').run(JSON.stringify(published), id);
