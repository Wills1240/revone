// Authentification des requêtes : jeton Bearer (ou cookie de session pour les ressources <img>/<iframe>) + grant admin.
import { signToken, verifyToken } from './security.js';
import { userById } from './db.js';
import { config } from './config.js';
import { unauthorized, forbidden } from './http.js';

export const SESSION_COOKIE = 'revone_session';

export function issueAccessToken(user) {
  return signToken({ kind: 'access', sub: user.id, tv: user.token_version }, config.tokenTtlHours * 3600);
}
export function sessionCookie(token, { clear = false } = {}) {
  const parts = [`${SESSION_COOKIE}=${clear ? '' : token}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', clear ? 'Max-Age=0' : `Max-Age=${config.tokenTtlHours * 3600}`];
  if (config.isProd && /^https:/i.test(config.appUrl)) parts.push('Secure');
  return parts.join('; ');
}
function parseCookies(header = '') {
  const out = {};
  for (const part of header.split(';')) { const i = part.indexOf('='); if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim()); }
  return out;
}

// Retourne la ligne utilisateur ou null. `allowCookie` : uniquement pour les requêtes GET de lecture de fichiers.
export function authenticate(req, { allowCookie = false } = {}) {
  let token = null;
  const h = req.headers.authorization;
  if (h && /^Bearer /i.test(h)) token = h.slice(7).trim();
  else if (allowCookie && req.method === 'GET') token = parseCookies(req.headers.cookie)[SESSION_COOKIE] || null;
  if (!token) return null;
  const payload = verifyToken(token, 'access');
  if (!payload) return null;
  const user = userById(payload.sub);
  if (!user || user.token_version !== payload.tv) return null;
  return user;
}

export function requireUser(ctx) { if (!ctx.user) throw unauthorized(); return ctx.user; }

export function issueAdminGrant(user) { return signToken({ kind: 'admin', sub: user.id, tv: user.token_version }, 3600); }
export function hasAdminGrant(req, user) {
  if (!user || user.role !== 'admin') return false;
  const g = req.headers['x-admin-grant'];
  if (!g) return false;
  const p = verifyToken(g, 'admin');
  return !!p && p.sub === user.id && p.tv === user.token_version;
}
// Exige le rôle admin ET le code d'accès administrateur validé (grant valable 1 h).
export function requireAdmin(ctx) {
  const u = requireUser(ctx);
  if (u.role !== 'admin') throw forbidden('Réservé aux administrateurs.');
  if (!ctx.adminGrant) throw forbidden('Code d\'accès administrateur requis.');
  return u;
}
