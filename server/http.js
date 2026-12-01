// Utilitaires HTTP : routeur, lecture du corps, cookies, réponses, erreurs, en-têtes de sécurité.
import { config } from './config.js';

export class HttpError extends Error {
  constructor(status, message, code, extra) { super(message); this.status = status; this.code = code; this.extra = extra; }
}
export const badRequest = (m, c) => new HttpError(400, m, c || 'bad_request');
export const unauthorized = (m = 'Authentification requise.') => new HttpError(401, m, 'unauthorized');
export const forbidden = (m = 'Accès refusé.', c = 'forbidden') => new HttpError(403, m, c);
export const notFound = (m = 'Introuvable.') => new HttpError(404, m, 'not_found');
export const tooMany = (retryAfter, m = 'Trop de tentatives. Réessayez plus tard.') => new HttpError(429, m, 'rate_limited', { retryAfter });

export class Router {
  constructor() { this.routes = []; }
  add(method, pattern, handler, opts = {}) {
    const keys = [];
    const re = new RegExp('^' + pattern.replace(/:([a-zA-Z_]+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '/?$');
    this.routes.push({ method, re, keys, handler, opts });
  }
  get(p, h, o) { this.add('GET', p, h, o); } post(p, h, o) { this.add('POST', p, h, o); }
  put(p, h, o) { this.add('PUT', p, h, o); } delete(p, h, o) { this.add('DELETE', p, h, o); }
  match(method, pathname) {
    let pathMatched = false;
    for (const r of this.routes) {
      const m = r.re.exec(pathname); if (!m) continue;
      pathMatched = true;
      if (r.method !== method) continue;
      const params = {};
      try { r.keys.forEach((k, i) => (params[k] = decodeURIComponent(m[i + 1]))); } catch { return { badPath: true }; }
      return { handler: r.handler, params, opts: r.opts };
    }
    return pathMatched ? { methodNotAllowed: true } : null;
  }
}

export function clientIp(req) {
  if (config.trustProxy) {
    const xf = req.headers['x-forwarded-for'];
    if (xf) {
      // Lecture depuis la fin : chaque proxy de confiance ajoute l'adresse qu'il voit ; ce qui précède vient du client.
      const parts = String(xf).split(',').map((s) => s.trim()).filter(Boolean);
      const ip = parts[Math.max(0, parts.length - config.trustProxyHops)];
      if (ip) return ip.replace(/^::ffff:/, '');
    }
  }
  return (req.socket?.remoteAddress || '').replace(/^::ffff:/, '');
}
export const isPrivateIp = (ip) => !ip || /^(::1|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|fc|fd|fe80)/i.test(ip) || ip === 'localhost';

// Lecture du corps avec limite de taille ET délai maximal : un client lent ne peut pas immobiliser une connexion.
export function readBody(req, limitBytes, timeoutMs = 30_000) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0; let done = false;
    const finish = (err, value) => {
      if (done) return; done = true; clearTimeout(timer);
      req.off('data', onData); req.off('end', onEnd); req.off('error', onError);
      if (err) { req.resume(); reject(err); } else resolve(value);
    };
    const onData = (c) => {
      size += c.length;
      if (size > limitBytes) return finish(new HttpError(413, 'Corps de requête trop volumineux.', 'payload_too_large'));
      chunks.push(c);
    };
    const onEnd = () => finish(null, Buffer.concat(chunks));
    const onError = (e) => finish(e);
    const timer = setTimeout(() => finish(new HttpError(408, 'Délai de réception dépassé.', 'request_timeout')), timeoutMs);
    req.on('data', onData); req.on('end', onEnd); req.on('error', onError);
  });
}
export async function readJson(req, limitBytes = 2 * 1024 * 1024) {
  const buf = await readBody(req, limitBytes);
  if (!buf.length) return {};
  let parsed;
  try { parsed = JSON.parse(buf.toString('utf8')); } catch { throw badRequest('JSON invalide.'); }
  if (parsed === null || typeof parsed !== 'object') throw badRequest('Corps JSON attendu (objet).');
  return parsed;
}

export function parseCookies(header = '') {
  const out = {};
  for (const part of String(header).split(';')) {
    const i = part.indexOf('=');
    if (i <= 0) continue;
    const k = part.slice(0, i).trim();
    try { out[k] = decodeURIComponent(part.slice(i + 1).trim()); } catch { /* cookie mal encodé ignoré */ }
  }
  return out;
}
export const secureCookies = () => config.isProd && /^https:/i.test(config.appUrl);
export function serializeCookie(name, value, { path = '/', maxAge, httpOnly = true, sameSite = 'Lax' } = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${path}`, `SameSite=${sameSite}`];
  if (httpOnly) parts.push('HttpOnly');
  if (maxAge !== undefined) parts.push(`Max-Age=${Math.max(0, Math.floor(maxAge))}`);
  if (secureCookies()) parts.push('Secure');
  return parts.join('; ');
}
export function appendCookie(res, cookie) {
  const prev = res.getHeader('Set-Cookie');
  res.setHeader('Set-Cookie', prev ? [...(Array.isArray(prev) ? prev : [String(prev)]), cookie] : [cookie]);
}

export function sendJson(res, status, body, headers = {}) {
  const data = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(data), 'Cache-Control': 'no-store', ...headers });
  res.end(data);
}

// ── En-têtes de sécurité ─────────────────────────────────────────────────────
// Services tiers appelés depuis le navigateur, uniquement après consentement explicite du lecteur (géolocalisation).
export const GEO_PROVIDERS = ['https://ipapi.co', 'https://api.bigdatacloud.net'];
export function baseSecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  // La géolocalisation est autorisée pour la page elle-même (lecteur sécurisé), jamais pour un contenu tiers.
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self), payment=(), usb=(), interest-cohort=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  if (config.isProd) res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
}
export const API_CSP = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'";
export function pageCsp() {
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob: https:",
    `connect-src 'self' ${GEO_PROVIDERS.join(' ')}`,
    "media-src 'self' blob:",
    "frame-src 'self' blob:",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
    ...(config.isProd ? ['upgrade-insecure-requests'] : []),
  ].join('; ');
}
