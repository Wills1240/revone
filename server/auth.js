// Authentification des requêtes.
//
// Web : session dans un cookie HttpOnly (inaccessible aux scripts). Toute requête qui modifie un état et s'appuie sur
// ce cookie doit porter l'en-tête « X-Revone-Client » et venir de la même origine : une page tierce ne peut ni lire
// le cookie, ni forger une requête authentifiée (protection CSRF). Sinon, la requête est traitée comme anonyme.
// Mobile et intégrations : jeton « Authorization: Bearer », renvoyé dans le corps des réponses de connexion.
import { signToken, verifyToken } from './security.js';
import { userById } from './db/index.js';
import { config } from './config.js';
import { unauthorized, forbidden, parseCookies, serializeCookie, appendCookie, secureCookies } from './http.js';

export const CLIENT_HEADER = 'x-revone-client';
const sessionCookieName = () => (secureCookies() ? '__Host-revone_session' : 'revone_session');
const adminCookieName = () => (secureCookies() ? '__Host-revone_admin' : 'revone_admin');
export const ADMIN_GRANT_TTL = 3600;

export function issueAccessToken(user) {
  return signToken({ kind: 'access', sub: user.id, tv: user.token_version }, config.tokenTtlHours * 3600);
}
export function setSessionCookie(res, token) {
  appendCookie(res, serializeCookie(sessionCookieName(), token, { maxAge: config.tokenTtlHours * 3600, sameSite: 'Lax' }));
}
export function clearSessionCookies(res) {
  appendCookie(res, serializeCookie(sessionCookieName(), '', { maxAge: 0 }));
  appendCookie(res, serializeCookie(adminCookieName(), '', { maxAge: 0, sameSite: 'Strict' }));
}
export function setAdminCookie(res, grant) {
  appendCookie(res, serializeCookie(adminCookieName(), grant, { maxAge: ADMIN_GRANT_TTL, sameSite: 'Strict' }));
}
export function clearAdminCookie(res) {
  appendCookie(res, serializeCookie(adminCookieName(), '', { maxAge: 0, sameSite: 'Strict' }));
}
// Le client web s'identifie : le jeton n'est alors jamais renvoyé dans le corps JSON (il reste dans le cookie HttpOnly).
export const isWebClient = (req) => String(req.headers[CLIENT_HEADER] || '').toLowerCase() === 'web';

const expectedOrigins = () => {
  const set = new Set();
  try { set.add(new URL(config.appUrl).origin); } catch { /* APP_URL invalide : vérifié au démarrage */ }
  return set;
};
// Une requête « cookie » est légitime si elle porte l'en-tête client et, quand le navigateur l'indique,
// provient de la même origine que l'application (ou de l'hôte qui sert l'API).
function sameOriginRequest(req) {
  if (!isWebClient(req)) return false;
  const origin = req.headers.origin;
  if (!origin) return true; // navigateurs anciens : l'en-tête personnalisé suffit (il impose une requête de même origine)
  if (expectedOrigins().has(origin)) return true;
  const host = req.headers['x-forwarded-host'] && config.trustProxy ? req.headers['x-forwarded-host'] : req.headers.host;
  try { return new URL(origin).host === String(host); } catch { return false; }
}
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function userFromToken(token) {
  const payload = verifyToken(token, 'access');
  if (!payload) return null;
  const user = userById(payload.sub);
  if (!user || user.token_version !== payload.tv) return null;
  return { user, payload };
}

// Retourne { user, via, payload } ; via = 'bearer' | 'cookie' | null.
export function authenticate(req) {
  const h = req.headers.authorization;
  if (h && /^Bearer\s+/i.test(h)) {
    const r = userFromToken(h.replace(/^Bearer\s+/i, '').trim());
    return r ? { ...r, via: 'bearer' } : { user: null, via: null, payload: null };
  }
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[sessionCookieName()];
  if (!token) return { user: null, via: null, payload: null };
  if (!SAFE_METHODS.has(req.method) && !sameOriginRequest(req)) return { user: null, via: null, payload: null, csrfRejected: true };
  const r = userFromToken(token);
  return r ? { ...r, via: 'cookie' } : { user: null, via: null, payload: null, expiredCookie: true };
}

export function requireUser(ctx) { if (!ctx.user) throw unauthorized(); return ctx.user; }

// ── Accès administrateur : rôle + code d'accès validé (grant de 1 h) ─────────
export function issueAdminGrant(user) { return signToken({ kind: 'admin', sub: user.id, tv: user.token_version }, ADMIN_GRANT_TTL); }
export function adminGrantFor(req, user, via) {
  if (!user || user.role !== 'admin') return null;
  let g = req.headers['x-admin-grant'];
  if (!g && via === 'cookie') g = parseCookies(req.headers.cookie)[adminCookieName()];
  if (!g) return null;
  const p = verifyToken(g, 'admin');
  return p && p.sub === user.id && p.tv === user.token_version ? p : null;
}
// Exige le rôle admin ET le code d'accès administrateur validé.
export function requireAdmin(ctx) {
  const u = requireUser(ctx);
  if (u.role !== 'admin') throw forbidden('Réservé aux administrateurs.');
  if (!ctx.adminGrant) throw forbidden('Code d\'accès administrateur requis.', 'admin_grant_required');
  return u;
}
