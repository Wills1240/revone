// REVONE : serveur HTTP (API + fichiers statiques du front en production).
import http from 'node:http';
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import crypto from 'node:crypto';

const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 13)) {
  console.error(`Node.js 22.13 ou plus récent est requis (version actuelle : ${process.version}). Téléchargez la version LTS sur https://nodejs.org`);
  process.exit(1);
}

// La configuration est validée à l'import (secret applicatif obligatoire en production) : message clair en cas d'erreur.
const { config, ROOT, SECRET_SOURCE } = await import('./config.js').catch((e) => { console.error(`Démarrage impossible : ${e.message}`); process.exit(1); });
const { log } = await import('./logger.js');
const { Router, HttpError, readJson, sendJson, clientIp, baseSecurityHeaders, pageCsp, API_CSP } = await import('./http.js');
const { authenticate, adminGrantFor, requireUser } = await import('./auth.js');
const { registerAuthRoutes } = await import('./routes/auth.js');
const { registerGoogleRoutes } = await import('./routes/google.js');
const { registerEntityRoutes } = await import('./routes/entities.js');
const { registerFileRoutes } = await import('./routes/files.js');
const { registerExplorerRoutes } = await import('./routes/explorer.js');
const { registerLinkRoutes } = await import('./routes/links.js');
const { registerPublicRoutes } = await import('./routes/public.js');
const { registerAdminRoutes, ensureAdminCode } = await import('./routes/admin.js');
const { closeDb, plaintextUploads, markEncrypted } = await import('./db/index.js');
const { encryptExistingFile, uploadPath } = await import('./storage.js');
const { mailerMode } = await import('./mailer.js');
const { openStream, closeStreams } = await import('./realtime.js');
const { startJobs, stopJobs } = await import('./jobs.js');

// Contrôles de démarrage
function startupChecks() {
  const errors = []; const warnings = [];
  if (config.isProd) {
    if (!/^https:\/\//i.test(config.appUrl)) errors.push('APP_URL doit être une URL https en production.');
    if (!config.adminEmails.length) errors.push('ADMIN_EMAILS doit lister les e-mails autorisés à administrer la plateforme.');
    if (mailerMode() !== 'smtp') warnings.push('SMTP non configuré : aucun e-mail (codes, invitations, alertes) ne sera envoyé.');
    if (!config.trustProxy) warnings.push('TRUST_PROXY=false : derrière un reverse-proxy, les adresses IP journalisées seront celles du proxy.');
    if (!config.backup.key || config.backup.key.length < 32) warnings.push('BACKUP_KEY absent : les sauvegardes automatiques sont désactivées.');
    else if (config.backup.hourUtc === null) warnings.push('BACKUP_HOUR_UTC=off : aucune sauvegarde automatique (sauvegardes manuelles uniquement).');
    if (!config.anchor.file && !config.anchor.webhookUrl && !config.anchor.email) warnings.push('Aucune cible d\'ancrage externe (ANCHOR_FILE, ANCHOR_WEBHOOK_URL, ANCHOR_EMAIL) : le journal n\'est ancré qu\'en base.');
  } else if (SECRET_SOURCE === 'file') {
    warnings.push('Développement : secret applicatif lu dans data/secret.key. En production, APP_SECRET est obligatoire.');
  }
  for (const w of warnings) log.warn('startup.warning', { message: w });
  if (errors.length) {
    for (const e of errors) log.error('startup.error', { message: e });
    throw new Error('Configuration de production invalide.');
  }
}

// Chiffrement des fichiers importés avant la version 1.1 (une seule fois, au démarrage)
async function migratePlaintextUploads() {
  const list = plaintextUploads();
  if (!list.length) return;
  log.info('storage.migration_start', { files: list.length });
  let done = 0, missing = 0;
  for (const up of list) {
    if (!fs.existsSync(uploadPath(up.id))) { missing++; continue; }
    const r = await encryptExistingFile(up.id);
    markEncrypted(up.id, r);
    done++;
  }
  log.info('storage.migration_done', { encrypted: done, missing });
}

// Routes
const router = new Router();
registerAuthRoutes(router); registerGoogleRoutes(router); registerEntityRoutes(router); registerFileRoutes(router); registerExplorerRoutes(router);
registerLinkRoutes(router); registerPublicRoutes(router); registerAdminRoutes(router);
router.get('/api/stream', (ctx, res) => { requireUser(ctx); openStream(ctx, res); return 'raw'; });

// Front compilé : ../web/dist (dépôt) ou WEB_DIST (déploiement personnalisé)
const DIST = process.env.WEB_DIST ? path.resolve(process.env.WEB_DIST) : path.join(ROOT, '..', 'web', 'dist');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.webmanifest': 'application/manifest+json', '.map': 'application/json', '.txt': 'text/plain; charset=utf-8', '.wasm': 'application/wasm',
};
const PUBLIC_PAGES = ['/', '/register', '/login', '/cgu', '/privacy'];

function serveSeo(res, pathname) {
  if (pathname === '/robots.txt') {
    const body = `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /v/\nDisallow: /invite/\nDisallow: /dashboard\nDisallow: /admin\nDisallow: /settings\nSitemap: ${config.appUrl}/sitemap.xml\n`;
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' });
    res.end(body); return true;
  }
  if (pathname === '/sitemap.xml') {
    const today = new Date().toISOString().slice(0, 10);
    const urls = PUBLIC_PAGES.map((p) => `  <url><loc>${config.appUrl}${p === '/' ? '/' : p}</loc><lastmod>${today}</lastmod><changefreq>${p === '/' ? 'weekly' : 'monthly'}</changefreq><priority>${p === '/' ? '1.0' : '0.5'}</priority></url>`).join('\n');
    res.writeHead(200, { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' });
    res.end(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);
    return true;
  }
  return false;
}

// Fichiers texte compressés une fois puis gardés en mémoire (les noms de /assets changent à chaque compilation)
const COMPRESSIBLE = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg', '.webmanifest', '.txt', '.xml', '.map']);
const compressed = new Map();
function compressedFile(file, stat, encoding) {
  const key = `${encoding}:${file}:${stat.mtimeMs}`;
  let body = compressed.get(key);
  if (!body) {
    const raw = fs.readFileSync(file);
    body = encoding === 'br' ? zlib.brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } }) : zlib.gzipSync(raw, { level: 6 });
    if (compressed.size > 400) compressed.clear();
    compressed.set(key, body);
  }
  return body;
}

function serveStatic(req, res, pathname) {
  if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405, { Allow: 'GET, HEAD' }); return res.end(); }
  if (serveSeo(res, pathname)) return;
  if (!fs.existsSync(DIST)) {
    res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Front non compilé. Lancez « npm run build » dans le dossier web (ou « npm run dev » dans web pour le mode développement).');
  }
  let decoded;
  try { decoded = decodeURIComponent(pathname); } catch { res.writeHead(400); return res.end(); }
  let file = path.normalize(path.join(DIST, decoded));
  if (!file.startsWith(DIST + path.sep) && file !== DIST) { res.writeHead(403); return res.end(); }
  let isFallback = false;
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) { file = path.join(DIST, 'index.html'); isFallback = true; } // application monopage
  const ext = path.extname(file);
  const immutable = /[\\/]assets[\\/]/.test(file);
  const headers = { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache' };
  if (ext === '.html') headers['Content-Security-Policy'] = pageCsp();
  // Ressource statique introuvable (hors navigation) : vraie 404 plutôt que la page d'accueil
  if (isFallback && /\.[a-z0-9]{2,5}$/i.test(decoded)) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Introuvable.'); }
  const stat = fs.statSync(file);
  const accepts = String(req.headers['accept-encoding'] || '');
  const encoding = /\bbr\b/.test(accepts) ? 'br' : /\bgzip\b/.test(accepts) ? 'gzip' : null;
  if (encoding && COMPRESSIBLE.has(ext) && stat.size > 1024) {
    const body = compressedFile(file, stat, encoding);
    res.writeHead(200, { ...headers, 'Content-Encoding': encoding, Vary: 'Accept-Encoding', 'Content-Length': body.length });
    return res.end(req.method === 'HEAD' ? undefined : body);
  }
  res.writeHead(200, { ...headers, 'Content-Length': stat.size });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(file).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const started = process.hrtime.bigint();
  const requestId = /^[\w-]{8,64}$/.test(String(req.headers['x-request-id'] || '')) ? String(req.headers['x-request-id']) : crypto.randomUUID();
  res.setHeader('X-Request-Id', requestId);
  baseSecurityHeaders(res);
  let url;
  try { url = new URL(req.url, 'http://localhost'); } catch { res.writeHead(400); return res.end(); }
  const pathname = url.pathname;
  const ctx = { req, res, ip: clientIp(req), user: null, requestId };
  res.on('finish', () => {
    if (!pathname.startsWith('/api/') || pathname.startsWith('/api/health') || pathname === '/api/stream') return;
    const ms = Number(process.hrtime.bigint() - started) / 1e6;
    const level = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'info' : 'debug';
    log[level]('http', { id: requestId, method: req.method, path: pathname, status: res.statusCode, ms: Math.round(ms), ip: ctx.ip, user: ctx.user?.id });
  });
  try {
    if (!pathname.startsWith('/api/')) return serveStatic(req, res, pathname);
    res.setHeader('Content-Security-Policy', API_CSP);
    const m = router.match(req.method, pathname);
    if (!m) throw new HttpError(404, 'Route inconnue.', 'not_found');
    if (m.badPath) throw new HttpError(400, 'Chemin invalide.', 'bad_path');
    if (m.methodNotAllowed) throw new HttpError(405, 'Méthode non autorisée.', 'method_not_allowed');
    const auth = authenticate(req);
    const adminGrant = auth.user ? adminGrantFor(req, auth.user, auth.via) : null;
    Object.assign(ctx, { params: m.params, query: Object.fromEntries(url.searchParams), user: auth.user, auth, adminGrant, admin: !!adminGrant, body: {} });
    if (!['GET', 'HEAD', 'DELETE'].includes(req.method) && !m.opts?.rawBody) ctx.body = await readJson(req);
    const result = await m.handler(ctx, res);
    if (result === 'raw' || res.writableEnded || res.headersSent) return;
    sendJson(res, 200, result ?? { ok: true });
  } catch (e) {
    if (res.headersSent) { res.destroy(); return; }
    if (e instanceof HttpError) {
      const headers = e.extra?.retryAfter ? { 'Retry-After': String(e.extra.retryAfter) } : {};
      if (e.status === 401 && ctx.auth?.csrfRejected) e.message = 'Requête refusée : origine non vérifiée. Rechargez la page.';
      return sendJson(res, e.status, { error: { message: e.message, code: e.code, ...(e.extra || {}) }, detail: e.message }, headers);
    }
    log.error('http.unhandled', { id: requestId, method: req.method, path: pathname, error: e });
    sendJson(res, 500, { error: { message: 'Erreur interne du serveur.', code: 'internal', request_id: requestId }, detail: 'Erreur interne du serveur.' });
  }
});
// Les gros fichiers peuvent mettre longtemps à arriver : pas de délai global par requête, mais un délai d'inactivité
// de la connexion, un délai de réception des en-têtes et un délai de lecture des corps JSON (voir http.js).
server.requestTimeout = 0;
server.headersTimeout = 30_000;
server.keepAliveTimeout = 5_000;
server.timeout = 120_000;

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  log.info('server.stopping', { signal });
  stopJobs();
  closeStreams();
  server.close(() => { closeDb(); log.info('server.stopped'); process.exit(0); });
  setTimeout(() => { closeDb(); process.exit(0); }, 10_000).unref();
}
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => shutdown(sig));
process.on('unhandledRejection', (e) => log.error('process.unhandled_rejection', { error: e }));

try {
  startupChecks();
  ensureAdminCode();
  await migratePlaintextUploads();
} catch (e) {
  log.error('startup.failed', { error: e });
  process.exit(1);
}

server.listen(config.port, config.host, () => {
  log.info(`REVONE ${config.version} : API prête sur http://localhost:${config.port}`, { env: config.nodeEnv, mailer: mailerMode() === 'smtp' ? 'SMTP' : 'console' });
  if (!config.isProd) log.info(`Front de développement : ${config.appUrl}`);
  if (process.env.REVONE_DISABLE_JOBS !== '1') startJobs();
});
