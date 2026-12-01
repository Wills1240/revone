// REVONE — serveur HTTP (API + fichiers statiques du front en production). Aucune dépendance npm.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { config, ROOT } from './config.js';
import { Router, HttpError, readJson, sendJson, clientIp } from './http.js';
import { authenticate, hasAdminGrant } from './auth.js';
import { registerAuthRoutes } from './routes/auth.js';
import { registerEntityRoutes } from './routes/entities.js';
import { registerFileRoutes } from './routes/files.js';
import { registerLinkRoutes } from './routes/links.js';
import { registerPublicRoutes } from './routes/public.js';
import { registerAdminRoutes, ensureAdminCode } from './routes/admin.js';
import { db } from './db.js';
import { mailerMode } from './mailer.js';

const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 13)) {
  console.error(`✖ Node.js >= 22.13 requis (version actuelle : ${process.version}). Téléchargez la version LTS sur https://nodejs.org`);
  process.exit(1);
}

const router = new Router();
registerAuthRoutes(router); registerEntityRoutes(router); registerFileRoutes(router);
registerLinkRoutes(router); registerPublicRoutes(router); registerAdminRoutes(router);
ensureAdminCode();

const RAW_BODY = new Set(['/api/files/upload', '/api/public-files/upload']);
const DIST = path.join(ROOT, 'dist');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.webmanifest': 'application/manifest+json', '.map': 'application/json' };

function securityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (config.isProd) res.setHeader('Strict-Transport-Security', 'max-age=15552000; includeSubDomains');
}

function serveStatic(req, res, pathname) {
  if (!fs.existsSync(DIST)) {
    res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Front non compilé. Lancez « npm run build » (ou utilisez « npm run dev » pour le mode développement).');
  }
  let file = path.normalize(path.join(DIST, decodeURIComponent(pathname)));
  if (!file.startsWith(DIST)) { res.writeHead(403); return res.end(); }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(DIST, 'index.html'); // SPA fallback
  const ext = path.extname(file);
  const immutable = /\/assets\//.test(file.replace(/\\/g, '/'));
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache' });
  fs.createReadStream(file).pipe(res);
}

const server = http.createServer(async (req, res) => {
  securityHeaders(res);
  const url = new URL(req.url, 'http://localhost');
  const pathname = url.pathname;
  try {
    if (!pathname.startsWith('/api/')) return serveStatic(req, res, pathname);
    const m = router.match(req.method, pathname);
    if (!m) throw new HttpError(404, 'Route inconnue.', 'not_found');
    const isFileGet = req.method === 'GET' && (/^\/api\/files\//.test(pathname));
    const user = authenticate(req, { allowCookie: isFileGet });
    const ctx = {
      req, res, params: m.params, query: Object.fromEntries(url.searchParams), ip: clientIp(req), user,
      admin: !!user && hasAdminGrant(req, user), adminGrant: !!user && hasAdminGrant(req, user), body: {},
    };
    if (!['GET', 'HEAD', 'DELETE'].includes(req.method) && !RAW_BODY.has(pathname)) ctx.body = await readJson(req);
    const result = await m.handler(ctx, res);
    if (result === 'raw' || res.writableEnded || res.headersSent) return;
    sendJson(res, 200, result ?? { ok: true });
  } catch (e) {
    if (res.headersSent) { res.destroy(); return; }
    if (e instanceof HttpError) {
      const headers = e.extra?.retryAfter ? { 'Retry-After': String(e.extra.retryAfter) } : {};
      return sendJson(res, e.status, { error: { message: e.message, code: e.code, ...(e.extra || {}) }, detail: e.message }, headers);
    }
    console.error('✖ Erreur interne:', e);
    sendJson(res, 500, { error: { message: 'Erreur interne du serveur.', code: 'internal' }, detail: 'Erreur interne du serveur.' });
  }
});
server.requestTimeout = 0; // les gros fichiers peuvent mettre longtemps à arriver
server.headersTimeout = 60_000;

server.listen(config.port, config.host, () => {
  console.log(`\n◈ REVONE — API prête sur http://localhost:${config.port}  (e-mail : ${mailerMode() === 'smtp' ? 'SMTP' : 'simulé dans la console'})`);
  if (!config.isProd) console.log(`  Front de développement : ${config.appUrl}`);
});
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { server.close(); try { db.close(); } catch {} process.exit(0); });
