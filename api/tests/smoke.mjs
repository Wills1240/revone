// Test de bout en bout du backend (aucune dépendance) : « npm test »
// Démarre un serveur isolé (dossier de données temporaire), exerce l'API comme le feraient le front, le mobile et un
// attaquant, puis redémarre le serveur pour vérifier la persistance (limites de débit, données chiffrées).
import { spawn, spawnSync } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

const API_DIR = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const PORT = 3900 + Math.floor(Math.random() * 90);
const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'revone-test-'));
const dataDir = path.join(tmpRoot, 'data');
const backupDir = path.join(tmpRoot, 'backups');
const anchorFile = path.join(tmpRoot, 'anchors', 'journal.log');
const BACKUP_KEY = 'test-backup-key-0123456789-abcdefghijklmnop';
const BASE = `http://127.0.0.1:${PORT}`;
const ORIGIN = 'http://localhost:5173';
const CONSENT = '2026-12-1';
const ENV = {
  ...process.env, SMTP_HOST: '', GEOCODER_URL: `http://127.0.0.1:${PORT + 101}`, GOOGLE_CLIENT_ID: 'test-client', GOOGLE_CLIENT_SECRET: 'test-secret', GOOGLE_REDIRECT_URI: '', GOOGLE_TOKEN_URL: `http://127.0.0.1:${PORT + 100}/token`, PORT: String(PORT), DATA_DIR: dataDir, ADMIN_ACCESS_CODE: 'TESTADMIN1', MAX_FILE_SIZE_MB: '5', NODE_ENV: 'development',
  APP_URL: ORIGIN, BACKUP_DIR: backupDir, BACKUP_KEY, ANCHOR_FILE: anchorFile, REVONE_DISABLE_JOBS: '1', LOG_LEVEL: 'warn', ADMIN_EMAILS: '',
};

let srv; let logs = '';
function startServer() {
  srv = spawn(process.execPath, [path.join(API_DIR, 'src', 'index.js')], { cwd: API_DIR, env: ENV, stdio: ['ignore', 'pipe', 'pipe'] });
  srv.stdout.on('data', (d) => (logs += d)); srv.stderr.on('data', (d) => (logs += d));
  return srv;
}
function stopServer() {
  return new Promise((resolve) => { if (!srv || srv.exitCode !== null) return resolve(); srv.once('exit', resolve); srv.kill(); });
}

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log(`  ok     ${name}`); } else { fail++; console.log(`  ÉCHEC  ${name} ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`); } };
async function api(method, url, { body, token, admin, headers = {}, raw, cookie, web } = {}) {
  const h = { ...(raw ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(admin ? { 'X-Admin-Grant': admin } : {}), ...(cookie ? { Cookie: cookie } : {}), ...(web ? { 'X-Revone-Client': 'web' } : {}), ...headers };
  const res = await fetch(BASE + url, { method, headers: h, body: raw ? body : body !== undefined ? JSON.stringify(body) : undefined });
  const ct = res.headers.get('content-type') || '';
  const data = ct.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer());
  return { status: res.status, data, headers: res.headers, cookies: res.headers.getSetCookie?.() || [] };
}
const ent = (m, n, o = {}) => api(m, `/api/entities/${n}${o.id ? '/' + o.id : ''}${o.qs || ''}`, o);
const cookieValue = (setCookies, name) => { const c = setCookies.find((x) => x.startsWith(`${name}=`)); return c ? c.split(';')[0] : null; };
async function waitUp() { for (let i = 0; i < 80; i++) { try { if ((await fetch(BASE + '/api/health/live')).ok) return; } catch {} await new Promise((r) => setTimeout(r, 100)); } throw new Error('serveur non démarré\n' + logs); }
const lastOtp = async () => { const o = await api('GET', '/api/dev/outbox'); return /\b(\d{6})\b/.exec(o.data.messages[0].text)[1]; };
const q = (o) => `?q=${encodeURIComponent(JSON.stringify(o))}`;

// TOTP indépendant de l'implémentation serveur (RFC 6238)
function base32Decode(s) { const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; let bits = 0, v = 0; const out = []; for (const ch of s) { v = (v << 5) | A.indexOf(ch); bits += 5; if (bits >= 8) { out.push((v >>> (bits - 8)) & 255); bits -= 8; } } return Buffer.from(out); }
function totp(secret, t = Date.now()) { const b = Buffer.alloc(8); b.writeBigUInt64BE(BigInt(Math.floor(t / 30000))); const h = crypto.createHmac('sha1', base32Decode(secret)).update(b).digest(); const o = h[h.length - 1] & 15; return String((((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]) % 1e6).padStart(6, '0'); }
// Empreinte v2 du journal recalculée indépendamment (JSON canonique)
const canon = (v) => (v === null || typeof v !== 'object' ? JSON.stringify(v ?? null) : Array.isArray(v) ? `[${v.map(canon).join(',')}]` : `{${Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canon(v[k])}`).join(',')}}`);
const HASHED = ['link_id', 'file_id', 'event_type', 'chain_seq', 'prev_hash', 'server_timestamp', 'action_blocked', 'ip_address', 'country', 'country_code', 'city', 'region', 'lat', 'lng', 'geo_source', 'geo_accuracy_m', 'device_fp', 'session_token', 'consent_version'];
const HASHED_V3 = [...HASHED, 'commune', 'neighborhood', 'street', 'postcode', 'address'];
const hashV2 = (e) => crypto.createHash('sha256').update(`revone-event-v3|${canon(Object.fromEntries(HASHED_V3.map((f) => [f, e[f] === undefined ? null : e[f]])))}`).digest('hex');

// Faux Nominatim : renvoie un lieu détaillé selon les coordonnées demandées
const geocodeCalls = [];
const fakeNominatim = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x'); const lat = Number(u.searchParams.get('lat')); geocodeCalls.push(req.headers['user-agent']);
  const korhogo = Math.abs(lat - 9.458) < 0.01;
  const body = korhogo
    ? { display_name: 'Rue 12, Soba, Korhogo, Savanes, Côte d\'Ivoire', address: { road: 'Rue 12', suburb: 'Soba', city: 'Korhogo', state: 'Savanes', country: 'Côte d\'Ivoire', country_code: 'ci' } }
    : { display_name: 'Boulevard Latrille, Riviera Palmeraie, Cocody, Abidjan, Côte d\'Ivoire', address: { house_number: '4', road: 'Boulevard Latrille', neighbourhood: 'Riviera Palmeraie', city_district: 'Cocody', city: 'Abidjan', state: 'Abidjan', postcode: '00225', country: 'Côte d\'Ivoire', country_code: 'ci' } };
  res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(body));
});
await new Promise((resolve) => fakeNominatim.listen(PORT + 101, '127.0.0.1', resolve));

startServer();
try {
  await waitUp();
  console.log('\nAuthentification');
  let r = await api('POST', '/api/auth/register', { body: { email: 'Owner@Test.com', password: 'abc', first_name: 'A', last_name: 'B' } });
  ok('mot de passe faible refusé', r.status === 400);
  r = await api('POST', '/api/auth/register', { body: { email: 'owner@test.com', password: 'Str0ng!Pass', first_name: 'Awa', last_name: 'Koné', profile: { company: 'Raven', country: 'Côte d\'Ivoire', use_cases: ['x'] } } });
  ok('inscription', r.status === 200);
  r = await api('POST', '/api/auth/login', { body: { email: 'owner@test.com', password: 'Str0ng!Pass' } });
  ok('connexion refusée tant que l\'e-mail n\'est pas vérifié', r.status === 403 && r.data.error.code === 'email_not_verified');
  r = await api('POST', '/api/auth/verify-otp', { body: { email: 'owner@test.com', otpCode: '000000' } });
  ok('mauvais OTP refusé', r.status === 400);
  r = await api('POST', '/api/auth/verify-otp', { body: { email: 'owner@test.com', otpCode: await lastOtp() } });
  ok('OTP valide : jeton (client mobile ou API)', r.status === 200 && !!r.data.access_token);
  const T = r.data.access_token; const owner = r.data.user;
  ok('premier compte = admin (développement)', owner.role === 'admin');
  r = await ent('GET', 'Profile', { token: T });
  ok('profil d\'inscription enregistré avec préférences de notification', r.data.length === 1 && r.data[0].company === 'Raven' && r.data[0].notify_first_view === true);
  r = await api('GET', '/api/auth/me', { token: T }); ok('me', r.data.user.email === 'owner@test.com');
  r = await api('GET', '/api/auth/me'); ok('me sans jeton : 401', r.status === 401);
  r = await api('GET', '/api/auth/session'); ok('état de session sans erreur pour un visiteur', r.status === 200 && r.data.user === null);
  r = await api('GET', '/api/auth/session', { token: T }); ok('état de session pour un connecté', r.data.user?.id === owner.id);
  await api('POST', '/api/auth/register', { body: { email: 'other@test.com', password: 'Str0ng!Pass', first_name: 'O', last_name: 'T' } });
  r = await api('POST', '/api/auth/verify-otp', { body: { email: 'other@test.com', otpCode: await lastOtp() } });
  const T2 = r.data.access_token; const other = r.data.user;
  ok('2e compte = user', other.role === 'user');

  console.log('\nSession web (cookie HttpOnly) et protection CSRF');
  r = await api('POST', '/api/auth/login', { web: true, body: { email: 'owner@test.com', password: 'Str0ng!Pass' } });
  const sessionCookie = cookieValue(r.cookies, 'revone_session');
  ok('connexion web : aucun jeton dans le corps JSON', r.status === 200 && !('access_token' in r.data) && r.data.user.email === 'owner@test.com');
  ok('cookie de session HttpOnly, SameSite=Lax', !!sessionCookie && /HttpOnly/i.test(r.cookies.join(';')) && /SameSite=Lax/i.test(r.cookies.join(';')));
  r = await api('GET', '/api/auth/me', { cookie: sessionCookie }); ok('session lue depuis le cookie', r.status === 200 && r.data.user.id === owner.id);
  r = await ent('POST', 'Alert', { cookie: sessionCookie, body: { type: 'note', title: 'csrf' } }); ok('écriture par cookie sans en-tête client : refusée (anonyme)', r.status === 401);
  r = await ent('POST', 'Alert', { cookie: sessionCookie, web: true, headers: { Origin: 'https://evil.example' }, body: { type: 'note', title: 'csrf' } }); ok('écriture par cookie depuis une autre origine : refusée', r.status === 401);
  r = await ent('POST', 'Alert', { cookie: sessionCookie, web: true, headers: { Origin: ORIGIN }, body: { type: 'note', title: 'ok' } }); ok('écriture par cookie, même origine et en-tête client : acceptée', r.status === 200);
  r = await api('POST', '/api/auth/logout', { cookie: sessionCookie, web: true }); ok('déconnexion : cookie effacé', r.cookies.some((c) => c.startsWith('revone_session=;') && /Max-Age=0/.test(c)));

  console.log('\nFichiers chiffrés au repos');
  const pdf = Buffer.concat([Buffer.from('%PDF-1.4\n'), crypto.randomBytes(200)]);
  r = await api('POST', '/api/files/upload', { token: T, raw: true, body: pdf, headers: { 'X-File-Name': encodeURIComponent('Contrat.pdf'), 'Content-Type': 'application/pdf' } });
  ok('upload', r.status === 200 && /^\/api\/files\/[a-f0-9]{24}$/.test(r.data.file_url));
  ok('empreinte SHA-256 du contenu renvoyée', r.data.sha256 === crypto.createHash('sha256').update(pdf).digest('hex'));
  const fileUrl = r.data.file_url; const pdfId = r.data.id;
  const onDisk = fs.readFileSync(path.join(dataDir, 'uploads', pdfId));
  ok('fichier stocké chiffré (en-tête RVE1, aucun contenu en clair)', onDisk.subarray(0, 4).toString() === 'RVE1' && !onDisk.includes(Buffer.from('%PDF-1.4')) && !onDisk.includes(pdf.subarray(20, 60)));
  for (const nm of ['Budget.xlsx', 'Rapport.docx', 'Deck.pptx', 'archive.zip', 'script.exe']) {
    r = await api('POST', '/api/files/upload', { token: T, raw: true, body: crypto.randomBytes(2000), headers: { 'X-File-Name': encodeURIComponent(nm) } });
    ok(`import accepté : ${nm}`, r.status === 200);
  }
  r = await api('POST', '/api/files/upload', { token: T, raw: true, body: crypto.randomBytes(4 * 1024 * 1024), headers: { 'X-File-Name': 'gros.bin' } }); ok('fichier de 4 Mo importé en flux', r.status === 200 && r.data.size === 4 * 1024 * 1024);
  r = await api('POST', '/api/files/upload', { token: T, raw: true, body: crypto.randomBytes(6 * 1024 * 1024), headers: { 'X-File-Name': 'trop.bin' } }); ok('limite de taille appliquée (413)', r.status === 413 && r.data.error.code === 'payload_too_large');
  ok('aucun fichier temporaire résiduel', !fs.readdirSync(path.join(dataDir, 'uploads')).some((f) => f.endsWith('.part')));
  r = await api('POST', '/api/files/upload', { token: T, raw: true, body: Buffer.alloc(0), headers: { 'X-File-Name': 'vide.txt' } }); ok('fichier vide refusé', r.status === 400);
  r = await api('GET', fileUrl); ok('fichier privé sans auth : 401', r.status === 401);
  r = await api('GET', fileUrl, { token: T2 }); ok('fichier privé d\'un autre utilisateur : 404', r.status === 404);
  r = await api('GET', fileUrl, { token: T }); ok('fichier déchiffré pour le propriétaire, identique à l\'original', r.status === 200 && Buffer.compare(r.data, pdf) === 0);
  const big = crypto.randomBytes(200_000);
  r = await api('POST', '/api/files/upload', { token: T, raw: true, body: big, headers: { 'X-File-Name': 'video.bin' } }); const bigUrl = r.data.file_url; const bigId = r.data.id;
  r = await api('GET', bigUrl, { token: T }); ok('fichier multi-blocs restitué à l\'identique', Buffer.compare(r.data, big) === 0);
  r = await api('GET', bigUrl, { token: T, headers: { Range: 'bytes=65530-65545' } }); ok('Range à cheval sur deux blocs : 206 et octets exacts', r.status === 206 && Buffer.compare(r.data, big.subarray(65530, 65546)) === 0 && r.headers.get('content-range') === `bytes 65530-65545/${big.length}`);
  r = await api('GET', bigUrl, { token: T, headers: { Range: 'bytes=-10' } }); ok('Range suffixe (10 derniers octets)', r.status === 206 && Buffer.compare(r.data, big.subarray(-10)) === 0);
  r = await api('GET', bigUrl, { token: T, headers: { Range: `bytes=${big.length + 5}-` } }); ok('Range hors limites : 416', r.status === 416);
  const bigPath = path.join(dataDir, 'uploads', bigId); const original = fs.readFileSync(bigPath);
  const tampered = Buffer.from(original); tampered[16 + 100] ^= 0x01; fs.writeFileSync(bigPath, tampered);
  r = await api('GET', bigUrl, { token: T }); ok('altération d\'un octet sur disque détectée (409, aucun contenu servi)', r.status === 409 && r.data.error.code === 'integrity_failure');
  const swapped = Buffer.from(original); const C = 65536 + 16; const b0 = Buffer.from(original.subarray(16, 16 + C)); const b1 = Buffer.from(original.subarray(16 + C, 16 + 2 * C)); b1.copy(swapped, 16); b0.copy(swapped, 16 + C); fs.writeFileSync(bigPath, swapped);
  r = await api('GET', bigUrl, { token: T }); ok('permutation de deux blocs chiffrés détectée', r.status === 409);
  fs.writeFileSync(bigPath, original);
  r = await api('GET', bigUrl, { token: T }); ok('fichier intact de nouveau lisible', r.status === 200 && Buffer.compare(r.data, big) === 0);
  r = await api('GET', '/api/account/storage', { token: T }); ok('espace de stockage : utilisé et limite réelle d\'import', r.data.used_bytes > 4 * 1024 * 1024 && r.data.max_upload_bytes === 5 * 1024 * 1024);
  r = await api('GET', '/api/meta'); ok('limite d\'import publiée pour l\'interface', r.data.max_upload_bytes === 5 * 1024 * 1024 && r.data.consent_version === CONSENT);
  r = await ent('POST', 'TrackedFile', { token: T, body: { original_name: 'Contrat.pdf', display_name: 'Contrat.pdf', file_type: 'application/pdf', size_bytes: pdf.length, file_url: 'https://evil.example/x.pdf' } });
  ok('file_url externe refusé', r.status === 400);
  r = await ent('POST', 'TrackedFile', { token: T, body: { original_name: 'Contrat.pdf', display_name: 'Contrat.pdf', file_type: 'application/pdf', size_bytes: pdf.length, file_url: fileUrl } });
  ok('TrackedFile créé', r.status === 200); const file = r.data;
  ok('empreinte du contenu fixée par le serveur (jamais par le client)', file.content_sha256 === crypto.createHash('sha256').update(pdf).digest('hex') && file.size_bytes === pdf.length);
  r = await ent('POST', 'TrackedFile', { token: T2, body: { original_name: 'x.pdf', display_name: 'x.pdf', file_url: fileUrl } }); ok("rattacher le fichier importé d'un autre utilisateur : refusé", r.status === 400);
  r = await ent('GET', 'TrackedFile', { token: T2 }); ok('isolation : l\'autre utilisateur ne voit rien', r.data.length === 0);
  r = await ent('PUT', 'TrackedFile', { token: T2, id: file.id, body: { display_name: 'hack' } }); ok('modification par un tiers refusée', r.status === 404);
  r = await api('POST', `/api/files/${file.id}/fingerprint`, { token: T, body: { sequence: 'ABCDEFGH2345', map: [] } });
  ok('empreinte forensique', r.data.steg_sequence === 'ABCDEFGH2345');
  r = await api('POST', `/api/files/${file.id}/fingerprint`, { token: T, body: { sequence: 'ZZZZZZZZ2222', map: [] } });
  ok('empreinte permanente (non écrasée)', r.data.steg_sequence === 'ABCDEFGH2345');

  console.log('\nFiltrage et pagination dans la base');
  for (const n of ['Alpha.pdf', 'Beta.pdf', 'Gamma.pdf']) await ent('POST', 'TrackedFile', { token: T, body: { original_name: n, display_name: n, file_type: 'application/pdf', tags: ['lot-1', n[0]] } });
  r = await ent('GET', 'TrackedFile', { token: T, qs: '?limit=2&sort=display_name' }); ok('page 1 (limit=2) et total', r.data.length === 2 && r.headers.get('x-total-count') === '4' && r.data[0].display_name === 'Alpha.pdf');
  r = await ent('GET', 'TrackedFile', { token: T, qs: '?limit=2&offset=2&sort=display_name' }); ok('page 2 (offset=2)', r.data.length === 2 && r.data[0].display_name === 'Contrat.pdf');
  r = await ent('GET', 'TrackedFile', { token: T, qs: q({ display_name: { $in: ['Beta.pdf', 'Gamma.pdf'] } }) }); ok('filtre $in', r.data.length === 2);
  r = await ent('GET', 'TrackedFile', { token: T, qs: q({ tags: 'lot-1' }) }); ok('égalité sur champ tableau = appartenance', r.data.length === 3);
  r = await ent('GET', 'TrackedFile', { token: T, qs: q({ $or: [{ display_name: 'Alpha.pdf' }, { tags: 'G' }] }) }); ok('filtre $or', r.data.length === 2);
  console.log('\nExplorateur : dossiers, déplacement, copie');
  const filesBefore = new Set((await ent('GET', 'TrackedFile', { token: T })).data.map((f) => f.id));
  r = await ent('POST', 'Folder', { token: T, body: { name: 'Contrats' } }); ok('dossier créé', r.status === 200 && r.data.parent_id === null, [r.status, r.data]); const dA = r.data;
  r = await ent('POST', 'Folder', { token: T, body: { name: 'contrats' } }); ok('nom en double rendu unique (style Windows)', r.status === 200 && r.data.name === 'contrats (2)');
  r = await ent('POST', 'Folder', { token: T, body: { name: 'Clients/2026:*' } }); ok('caractères interdits remplacés', r.status === 200 && !/[\/:*?"<>|]/.test(r.data.name));
  r = await ent('POST', 'Folder', { token: T, body: { name: '   ' } }); ok('nom vide refusé', r.status === 400);
  r = await ent('POST', 'Folder', { token: T, body: { name: 'Sous', parent_id: dA.id } }); ok('sous-dossier créé', r.status === 200 && r.data.parent_id === dA.id); const dB = r.data;
  r = await ent('POST', 'Folder', { token: T, body: { name: 'Profond', parent_id: dB.id } }); const dC = r.data;
  r = await ent('POST', 'Folder', { token: T, body: { name: 'Intrus', parent_id: dA.id } }); const dI = r.data;
  r = await ent('POST', 'Folder', { token: T2, body: { name: 'Pirate', parent_id: dA.id } }); ok("créer dans le dossier d'un autre : refusé", r.status === 400);
  r = await ent('GET', 'Folder', { token: T2 }); ok("isolation : l'autre utilisateur ne voit aucun dossier", r.status === 200 && r.data.length === 0);
  r = await ent('PUT', 'Folder', { token: T2, id: dA.id, body: { name: 'hack' } }); ok("renommer le dossier d'un autre : refusé", r.status === 404);
  r = await ent('PUT', 'Folder', { token: T, id: dA.id, body: { parent_id: dC.id } }); ok('cycle refusé (dossier dans son descendant)', r.status === 400);
  r = await ent('PUT', 'Folder', { token: T, id: dA.id, body: { parent_id: dA.id } }); ok('dossier dans lui-même refusé', r.status === 400);
  r = await ent('PUT', 'Folder', { token: T, id: dI.id, body: { name: 'Sous' } }); ok('renommage en doublon rendu unique', r.status === 200 && r.data.name === 'Sous (2)');
  r = await ent('PUT', 'TrackedFile', { token: T, id: file.id, body: { folder_id: dB.id } }); ok('fichier rangé dans un dossier', r.status === 200 && r.data.folder_id === dB.id);
  r = await ent('PUT', 'TrackedFile', { token: T, id: file.id, body: { folder_id: 'inconnu' } }); ok('rangement dans un dossier inexistant refusé', r.status === 400);
  r = await ent('POST', 'Folder', { token: T2, body: { name: 'Mien' } }); const dT2 = r.data;
  r = await ent('PUT', 'TrackedFile', { token: T, id: file.id, body: { folder_id: dT2.id } }); ok("rangement dans le dossier d'un autre refusé", r.status === 400);
  // Copie : nouveau document, même contenu chiffré
  r = await api('POST', '/api/explorer/copy', { token: T, body: { file_ids: [file.id], target: dA.id } }); ok('copie de fichier', r.status === 200 && r.data.files === 1); const cp = r.data.created.files[0];
  r = await ent('GET', 'TrackedFile', { token: T, id: cp }); ok('copie indépendante du même contenu', r.data.id !== file.id && r.data.file_url === fileUrl && r.data.folder_id === dA.id && r.data.content_sha256 === file.content_sha256);
  r = await api('POST', '/api/explorer/copy', { token: T, body: { file_ids: [file.id], target: dB.id } }); ok('copie dans le même dossier : nom suffixé', r.status === 200);
  r = await ent('GET', 'TrackedFile', { token: T, id: r.data.created.files[0] }); ok('nom « - copie »', /- copie/.test(r.data.display_name), r.data.display_name);
  r = await api('POST', '/api/explorer/copy', { token: T, body: { folder_ids: [dA.id], target: dC.id } }); ok('copier un dossier dans son descendant refusé', r.status === 400);
  r = await api('POST', '/api/explorer/copy', { token: T, body: { folder_ids: [dB.id], target: null } }); ok('copie récursive de dossier', r.status === 200 && r.data.folders === 2 && r.data.files === 2, r.data);
  r = await api('POST', '/api/explorer/copy', { token: T2, body: { file_ids: [file.id] } }); ok("copier le fichier d'un autre : refusé", r.status === 404);
  r = await api('POST', '/api/explorer/move', { token: T2, body: { file_ids: [file.id], target: null } }); ok("déplacer le fichier d'un autre : refusé", r.status === 404);
  r = await api('POST', '/api/explorer/move', { token: T, body: { folder_ids: [dA.id], target: dC.id } }); ok('déplacer un dossier dans son descendant refusé', r.status === 400);
  r = await api('POST', '/api/explorer/move', { token: T, body: { file_ids: [file.id], folder_ids: [dI.id], target: dC.id } }); ok('déplacement en lot', r.status === 200 && r.data.moved === 2);
  // Supprimer un dossier ne détruit jamais son contenu ; le fichier copié survit à la suppression de l'original
  // Supprimer un dossier supprime aussi ses sous-dossiers et les fichiers qu'ils contiennent (comme sous Windows) ;
  // le contenu chiffré n'est effacé que si plus aucun fichier ne le référence.
  r = await api('POST', '/api/explorer/move', { token: T, body: { file_ids: [file.id], target: null } });
  r = await api('POST', '/api/explorer/copy', { token: T, body: { file_ids: [file.id], target: dC.id } }); const cp2 = r.data.created.files[0];
  r = await ent('DELETE', 'Folder', { token: T, id: dA.id }); ok('dossier supprimé avec son arborescence', r.status === 200);
  r = await ent('GET', 'Folder', { token: T, id: dC.id }); ok('sous-dossiers supprimés', r.status === 404);
  r = await ent('GET', 'Folder', { token: T, id: dI.id }); ok('autre sous-dossier supprimé', r.status === 404);
  r = await ent('GET', 'TrackedFile', { token: T, id: cp2 }); ok('fichier du sous-dossier supprimé', r.status === 404);
  r = await ent('GET', 'TrackedFile', { token: T, id: cp }); ok('copie rangée dans le dossier supprimée', r.status === 404);
  r = await ent('GET', 'TrackedFile', { token: T, id: file.id }); ok('fichier original hors du dossier conservé', r.status === 200);
  r = await api('GET', fileUrl, { token: T }); ok('contenu conservé tant que référencé', r.status === 200 && Buffer.compare(r.data, pdf) === 0);
  // Nettoyage : le reste de la suite attend l'état initial
  for (const f of (await ent('GET', 'TrackedFile', { token: T })).data) if (!filesBefore.has(f.id)) await ent('DELETE', 'TrackedFile', { token: T, id: f.id });
  await ent('PUT', 'TrackedFile', { token: T, id: file.id, body: { folder_id: null } });
  for (const f of (await ent('GET', 'Folder', { token: T })).data) await ent('DELETE', 'Folder', { token: T, id: f.id });
  await ent('DELETE', 'Folder', { token: T2, id: dT2.id });

  r = await ent('GET', 'TrackedFile', { token: T, qs: q({ display_name: { $ne: 'Alpha.pdf' }, folder: null }) }); ok('filtres $ne et null', r.data.length === 3);
  r = await ent('GET', 'TrackedFile', { token: T2, qs: q({ display_name: 'Alpha.pdf' }) }); ok('le filtre ne sort jamais du périmètre de l\'utilisateur', r.data.length === 0 && r.headers.get('x-total-count') === '0');
  r = await ent('GET', 'TrackedFile', { token: T, qs: `?q=${encodeURIComponent('{"display_name":{"$where":"1"}}')}` }); ok('opérateur inconnu : aucun résultat', r.data.length === 0);
  r = await ent('GET', 'TrackedFile', { token: T, qs: `?q=${encodeURIComponent('{"a) OR 1=1 --":1}')}` }); ok('nom de champ malveillant neutralisé', r.status === 200 && r.data.length === 0);

  console.log('\nLien protégé et lecteur public');
  r = await ent('POST', 'ProtectedLink', { token: T, body: { file_id: file.id, access_token: 'forced', code_required: true, config: { recipient_email: 'Reader@Mail.com', require_email: true, stego_combination: true, block_download: true, block_print: true, allow_request: true, max_views: 2, file_url: 'https://evil', owner_user_id: 'x', geo_pin: 'FR' } } });
  ok('lien créé', r.status === 200); const link = r.data;
  ok('jeton généré par le serveur (le client ne le choisit pas)', link.access_token !== 'forced' && link.access_token.length === 48);
  ok('configuration de confiance forcée (propriétaire, fichier, empreinte, pays non pré-épinglé)', link.config.owner_user_id === owner.id && link.config.file_url === fileUrl && link.config.steg_sequence === 'ABCDEFGH2345' && link.config.geo_pin === null);
  r = await api('POST', `/api/links/${link.id}/codes`, { token: T, body: { recipient_email: 'reader@mail.com' } });
  ok('code émis', r.status === 200 && /^[A-Z2-9]{8}$/.test(r.data.code)); const CODE = r.data.code;
  r = await ent('GET', 'AccessCode', { token: T }); ok('AccessCode illisible via le CRUD', r.data.length === 0);
  r = await ent('GET', 'ProtectedLink'); ok('ProtectedLink illisible en anonyme', r.status === 401);
  const tk = link.access_token;
  r = await api('GET', `/api/public/links/${tk}`);
  ok('infos publiques sans secret, version du consentement', r.status === 200 && !('file_url' in r.data.config) && !('recipient_email' in r.data.config) && !('steg_sequence' in r.data.config) && r.data.requires_email && r.data.consent_version === CONSENT);
  r = await api('GET', '/api/public/links/inconnu'); ok('lien inconnu : 404', r.status === 404);
  const idStranger = await api('POST', `/api/public/links/${tk}/identify`, { body: { email: 'stranger@x.com' } });
  const idReader = await api('POST', `/api/public/links/${tk}/identify`, { body: { email: 'reader@mail.com' } });
  ok('identification : réponse identique pour une adresse attendue ou non (aucune fuite)', idStranger.status === 200 && JSON.stringify(idStranger.data) === JSON.stringify(idReader.data) && idReader.data.next === 'code');
  r = await ent('GET', 'AccessRequest', { token: T }); ok('AUCUNE demande créée automatiquement par une erreur d\'identifiants', r.data.length === 0);
  r = await ent('GET', 'Alert', { token: T }); ok('la tentative est signalée au propriétaire (personne non reconnue)', r.data.some((a) => a.type === 'unauthorized_attempt' && /stranger@x\.com/.test(a.message)));
  await api('POST', `/api/public/links/${tk}/identify`, { body: { email: 'stranger@x.com' } });
  r = await ent('GET', 'Alert', { token: T }); ok('alerte non répétée pour la même personne', r.data.filter((a) => a.type === 'unauthorized_attempt').length === 1);
  r = await api('POST', `/api/public/links/${tk}/request`, { body: { type: 'access', email: 'stranger@x.com', first_name: 'Sam', message: 'Je suis le comptable' } });
  ok('demande explicite de la personne', r.status === 200);
  r = await ent('GET', 'AccessRequest', { token: T }); ok('demande visible par le propriétaire', r.data.length === 1 && r.data[0].request_type === 'access');
  r = await api('POST', `/api/public/links/${tk}/unlock`, { body: { email: 'reader@mail.com', code: CODE } });
  ok('consentement à la journalisation exigé avant l\'ouverture (428)', r.status === 428 && r.data.error.code === 'consent_required');
  r = await api('POST', `/api/public/links/${tk}/unlock`, { body: { email: 'reader@mail.com', code: 'WRONG123', consent_version: CONSENT } });
  const wrongCode = r;
  r = await api('POST', `/api/public/links/${tk}/unlock`, { body: { email: 'stranger@x.com', code: CODE, consent_version: CONSENT } });
  ok('mauvais code et mauvais e-mail : même refus générique (401)', wrongCode.status === 401 && r.status === 401 && wrongCode.data.error.message === r.data.error.message && r.data.error.code === 'access_denied');
  const geo = { source: 'gps', lat: 9.458, lng: -5.629, accuracy: 40, city: 'Korhogo', region: 'Savanes', country: 'Côte d\'Ivoire', country_code: 'CI', ip_address: '8.8.8.8' };
  r = await api('POST', `/api/public/links/${tk}/unlock`, { body: { email: 'reader@mail.com', code: CODE, first_name: 'Rita', last_name: 'R', device_fp: { device: 'Test', junk: 'x'.repeat(10000) }, geo, consent_version: CONSENT } });
  ok('déverrouillage (le code n\'a pas été consommé par la tentative à mauvais e-mail)', r.status === 200 && !!r.data.viewer_token); const VT = r.data.viewer_token; const FURL = r.data.file_url;
  const VC = cookieValue(r.cookies, 'rv_viewer');
  ok('aucun jeton dans l\'URL du fichier', !/[?&]vt=/.test(FURL) && FURL === `/api/public/links/${tk}/file`);
  ok('cookie de lecture HttpOnly, SameSite=Strict, limité au chemin du lien', !!VC && r.cookies.some((c) => c.startsWith('rv_viewer=') && /HttpOnly/i.test(c) && /SameSite=Strict/i.test(c) && c.includes(`Path=/api/public/links/${tk}`)));
  r = await api('GET', FURL, { cookie: VC }); ok('flux du fichier avec session', r.status === 200 && Buffer.compare(r.data, pdf) === 0);
  ok('PDF intégrable par le site uniquement (frame-ancestors self)', r.headers.get('content-security-policy') === "frame-ancestors 'self'");
  r = await api('GET', FURL); ok('flux du fichier sans session : 401', r.status === 401);
  const incidents = async () => (await api('GET', '/api/dev/outbox')).data.messages.filter((m) => m.type === 'incident');
  const MAPS = 'https://www.google.com/maps/search/?api=1&query=9.458%2C-5.629';
  const mailOf = async (type) => (await api('GET', '/api/dev/outbox')).data.messages.find((m) => m.type === type);
  let mail = await mailOf('first_view');
  ok('e-mail de première consultation : lien Google Maps vers la position GPS', !!mail && mail.text.includes(MAPS) && mail.html.includes('Voir la position sur Google Maps') && /précise à environ 40 m/.test(mail.text));
  r = await api('GET', FURL, { cookie: VC, headers: { 'User-Agent': 'Autre-Navigateur/1.0' } }); ok('session liée à l\'appareil : autre navigateur refusé', r.status === 401 && r.data.error.code === 'session_device_mismatch');
  r = await api('GET', FURL, { cookie: VC, headers: { Range: 'bytes=0-9' } }); ok('Range : 206', r.status === 206 && r.data.length === 10);
  r = await api('POST', `/api/public/links/${tk}/session/refresh`, { body: { viewer_token: VT } }); ok('session de lecture prolongée tant que la page est ouverte', r.status === 200 && r.data.expires_in > 60 && !!cookieValue(r.cookies, 'rv_viewer'));
  r = await api('POST', `/api/public/links/${tk}/event`, { body: { viewer_token: VT, event_type: 'print_attempt' } }); ok('événement client journalisé', r.status === 200);
  r = await api('POST', `/api/public/links/${tk}/event`, { body: { viewer_token: VT, event_type: 'print_attempt' } }); ok('double envoi du même geste dédoublonné', r.data.deduped === true);
  await new Promise((z) => setTimeout(z, 1300));
  r = await api('POST', `/api/public/links/${tk}/event`, { body: { viewer_token: VT, event_type: 'print_attempt' } }); ok('une 2e tentative distincte est enregistrée immédiatement', r.status === 200 && !r.data.deduped);
  r = await api('POST', `/api/public/links/${tk}/event`, { body: { viewer_token: VT, event_type: 'screenshot_attempt' } }); ok('capture signalée instantanément', r.status === 200 && !r.data.deduped);
  await new Promise((z) => setTimeout(z, 1300));
  r = await api('POST', `/api/public/links/${tk}/event`, { body: { viewer_token: VT, event_type: 'screenshot_attempt' } }); ok('2e capture distincte également signalée', r.status === 200 && !r.data.deduped);
  let before = (await incidents()).length;
  for (const event_type of ['download_attempt', 'copy_attempt', 'context_menu_attempt', 'drag_attempt']) await api('POST', `/api/public/links/${tk}/event`, { body: { viewer_token: VT, event_type, geo } });
  const sent = await incidents();
  ok('un e-mail pour CHAQUE action non autorisée (aucun regroupement horaire)', sent.length - before === 4, String(sent.length - before));
  ok('e-mail d\'incident : action nommée, appareil et lien Google Maps', sent.some((m) => /Téléchargement restreint/.test(m.subject) && m.text.includes(MAPS) && /Appareil : Test/.test(m.text)));
  r = await api('POST', `/api/public/links/${tk}/event`, { body: { viewer_token: VT, event_type: 'visibility_hidden' } }); ok('changer de fenêtre n\'est ni journalisé ni signalé', r.data.ignored === true);
  r = await api('POST', `/api/public/links/${tk}/event`, { body: { viewer_token: VT, event_type: 'view' } }); ok('événement « view » falsifié refusé', r.status === 400);
  r = await api('POST', `/api/public/links/${tk}/event`, { body: { viewer_token: VT, event_type: 'constructor' } }); ok('type d\'événement hérité du prototype refusé', r.status === 400);
  r = await api('POST', `/api/public/links/${tk}/event`, { body: { viewer_token: 'x', event_type: 'print_attempt' } }); ok('événement sans session refusé', r.status === 401);
  r = await ent('GET', 'TrackingEvent', { token: T, qs: `${q({ link_id: link.id })}&sort=chain_seq` });
  const evs = r.data;
  const viewEv = evs.find((e) => e.event_type === 'view');
  ok('géolocalisation précise : Korhogo (GPS)', viewEv.city === 'Korhogo' && viewEv.country_code === 'CI' && viewEv.geo_source === 'gps' && viewEv.lat === 9.458);
  ok('lieu fin déterminé par le serveur : quartier, ville, région, rue', viewEv.neighborhood === 'Soba' && viewEv.region === 'Savanes' && viewEv.street === 'Rue 12' && viewEv.country === "Côte d'Ivoire" && /Soba/.test(viewEv.address || ''));
  ok('le géocodeur est appelé avec une identité neutre', geocodeCalls.length >= 1 && geocodeCalls.every((ua) => /^REVONE-Geocoder\//.test(ua)));
  ok('appareil : champs déclarés filtrés et bornés', viewEv.device_fp.device === 'Test' && !('junk' in viewEv.device_fp));
  ok('consultation rattachée à sa session et à la version du consentement', !!viewEv.session_token && viewEv.consent_version === CONSENT);
  ok('aucun événement « visibility_hidden »', !evs.some((e) => e.event_type === 'visibility_hidden'));
  ok('2 captures distinctes = 2 signalements', evs.filter((e) => e.event_type === 'screenshot_attempt').length === 2);
  let prev = 'GENESIS', chainOk = true;
  evs.forEach((e, i) => { if (e.hash_v !== 3 || hashV2(e) !== e.event_hash || e.prev_hash !== prev || e.chain_seq !== i + 1) chainOk = false; prev = e.event_hash; });
  ok('chaîne v2 intègre, recalculée indépendamment (IP, lieu, appareil, session inclus)', chainOk && evs.length >= 5);
  const forged = { ...viewEv, city: 'Abidjan' };
  ok('une modification du lieu change l\'empreinte (preuve d\'altération)', hashV2(forged) !== viewEv.event_hash);
  r = await api('GET', `/api/links/${link.id}/verify`, { token: T }); ok('vérification de la chaîne côté serveur', r.data.ok === true && r.data.count === evs.length && r.data.head === prev);
  r = await api('GET', `/api/links/${link.id}/verify`, { token: T2 }); ok('vérification interdite à un tiers', r.status === 404);
  r = await ent('PUT', 'TrackingEvent', { token: T, id: evs[0].id, body: { event_type: 'x' } }); ok('journal immuable (modification refusée)', r.status === 403);
  r = await ent('DELETE', 'TrackingEvent', { token: T, id: evs[0].id }); ok('journal immuable (suppression refusée)', r.status === 403);
  r = await ent('GET', 'Alert', { token: T }); ok('alertes générées', r.data.some((a) => a.type === 'view') && r.data.some((a) => a.type === 'print_attempt'));
  r = await ent('GET', 'TrackingEvent', { token: T2 }); ok('journal invisible pour un tiers', r.data.length === 0);
  r = await api('GET', `/api/links/${link.id}/sessions`, { token: T }); ok('le propriétaire voit les sessions de lecture ouvertes', r.status === 200 && r.data.length === 1 && r.data[0].email === 'reader@mail.com');
  const S1 = r.data[0].id;
  r = await api('GET', `/api/links/${link.id}/sessions`, { token: T2 }); ok('sessions invisibles pour un tiers', r.status === 403);

  console.log('\nDemande d\'autorisation d\'action (impression)');
  r = await api('POST', `/api/public/links/${tk}/request`, { body: { viewer_token: VT, type: 'print', message: 'besoin', email: 'usurpation@x.com', first_name: 'Rita', geo } });
  ok('demande d\'impression créée', r.status === 200);
  mail = await mailOf('access_request');
  ok('e-mail de demande d\'autorisation : lieu et lien Google Maps', !!mail && mail.text.includes(MAPS) && /Korhogo/.test(mail.text));
  r = await ent('GET', 'AccessRequest', { token: T, qs: q({ status: 'pending' }) });
  const preq = r.data.find((x) => x.request_type === 'print'); ok('demande visible, e-mail pris de la session (pas du formulaire)', !!preq && preq.requester_email === 'reader@mail.com');
  r = await api('POST', `/api/requests/${preq.id}/approve`, { token: T2 }); ok('un tiers ne peut pas approuver', r.status === 403);
  r = await ent('PUT', 'AccessRequest', { token: T, id: preq.id, body: { status: 'approved' } }); ok('approbation directe via CRUD refusée', r.status === 403);
  r = await api('POST', `/api/requests/${preq.id}/approve`, { token: T }); ok('approbation', r.status === 200 && /^[A-Z2-9]{8}$/.test(r.data.code)); const ACODE = r.data.code;
  r = await api('POST', `/api/requests/${preq.id}/approve`, { token: T }); ok('double approbation refusée', r.status === 409);
  r = await api('POST', `/api/public/links/${tk}/authorize`, { body: { viewer_token: VT, action: 'download', code: ACODE } }); ok('code d\'impression inutilisable pour le téléchargement', r.status === 401);
  r = await api('POST', `/api/public/links/${tk}/authorize`, { body: { viewer_token: VT, action: 'print', code: CODE } }); ok('code d\'accès inutilisable pour une action', r.status === 401);
  r = await api('POST', `/api/public/links/${tk}/authorize`, { body: { viewer_token: VT, action: 'print', code: ACODE } }); ok('code d\'action valide', r.status === 200);
  r = await api('POST', `/api/public/links/${tk}/authorize`, { body: { viewer_token: VT, action: 'print', code: ACODE } }); ok('code d\'action à usage unique', r.status === 401);

  console.log('\nSessions, limite de consultations et révocation');
  r = await api('POST', `/api/links/${link.id}/sessions/${S1}/revoke`, { token: T }); ok('le propriétaire ferme une session de lecture', r.status === 200);
  r = await api('POST', `/api/public/links/${tk}/event`, { body: { viewer_token: VT, event_type: 'print_attempt' } }); ok('session fermée : le lecteur est déconnecté immédiatement', r.status === 401 && r.data.error.code === 'session_revoked');
  r = await api('GET', FURL, { cookie: VC }); ok('session fermée : fichier inaccessible', r.status === 401);
  r = await api('POST', `/api/public/links/${tk}/unlock`, { body: { email: 'reader@mail.com', code: CODE, consent_version: CONSENT } }); ok('2e consultation (nouvelle session)', r.status === 200); const VT2 = r.data.viewer_token; const VC2 = cookieValue(r.cookies, 'rv_viewer');
  r = await api('POST', `/api/public/links/${tk}/unlock`, { body: { email: 'reader@mail.com', code: CODE, consent_version: CONSENT } }); ok('3e consultation : limite atteinte (max_views=2)', r.status === 410 && r.data.error.code === 'limit_reached');
  r = await ent('PUT', 'ProtectedLink', { token: T, id: link.id, body: { is_revoked: true, revocation_message: 'Retiré', view_count: 0, access_token: 'z' } });
  ok('révocation (champs protégés ignorés)', r.status === 200 && r.data.is_revoked && r.data.view_count === 2 && r.data.access_token === tk);
  r = await api('GET', `/api/public/links/${tk}`); ok('lien révoqué : 410 et message', r.status === 410 && r.data.error.code === 'revoked');
  ok("ouverture d'un lien révoqué : signalée par e-mail", (await incidents()).some((m) => /Ouverture d'un lien révoqué/.test(m.subject) && /Adresse IP/.test(m.text)));
  r = await api('GET', FURL, { cookie: VC2 }); ok('fichier inaccessible après révocation', r.status === 410);
  r = await api('GET', `/api/links/${link.id}/sessions`, { token: T }); ok('révocation : toutes les sessions fermées', r.data.length === 0);
  r = await api('POST', `/api/public/links/${tk}/event`, { body: { viewer_token: VT2, event_type: 'print_attempt' } }); ok('aucun événement accepté sur un lien révoqué', r.status === 410);

  console.log('\nOuverture par le propriétaire (accès personnel tracé)');
  r = await api('POST', `/api/files/${file.id}/open`, { token: T2 }); ok('ouverture refusée à un autre utilisateur', r.status === 403);
  r = await api('POST', `/api/files/${file.id}/open`); ok('ouverture refusée sans compte', r.status === 401);
  r = await api('POST', `/api/files/${file.id}/open`, { token: T }); ok('accès personnel créé pour le propriétaire', r.status === 200 && /^\/v\/[a-f0-9]{48}$/.test(r.data.path)); const OTK = r.data.token;
  r = await api('POST', `/api/files/${file.id}/open`, { token: T }); ok('accès personnel réutilisé à chaque ouverture', r.data.token === OTK);
  r = await api('GET', `/api/public/links/${OTK}`); ok('lien personnel inutilisable sans être connecté', r.status === 403 && r.data.error.code === 'owner_only');
  r = await api('GET', `/api/public/links/${OTK}`, { token: T2 }); ok('lien personnel inutilisable par un autre compte', r.status === 403);
  r = await api('GET', `/api/public/links/${OTK}`, { token: T }); ok('lecteur sécurisé en accès propriétaire, sans e-mail ni code', r.status === 200 && r.data.owner_access === true && !r.data.requires_email && !r.data.requires_code);
  r = await api('POST', `/api/public/links/${OTK}/unlock`, { body: { consent_version: CONSENT } }); ok('déverrouillage refusé sans compte', r.status === 403);
  r = await api('POST', `/api/public/links/${OTK}/unlock`, { token: T }); ok('consentement à la journalisation exigé du propriétaire aussi', r.status === 428);
  const alertsBefore = (await ent('GET', 'Alert', { token: T, qs: '?limit=500' })).data.length;
  const ogeo = { source: 'gps', lat: 5.3364, lng: -4.0267, accuracy: 20, city: 'Abidjan', country: "Côte d'Ivoire", country_code: 'CI' };
  r = await api('POST', `/api/public/links/${OTK}/unlock`, { token: T, body: { consent_version: CONSENT, geo: ogeo, email: 'intrus@x.com', first_name: 'Faux' } });
  ok('propriétaire : lecture ouverte, session de lecture émise', r.status === 200 && !!r.data.viewer_token); const OVT = r.data.viewer_token;
  r = await api('POST', `/api/public/links/${OTK}/event`, { body: { viewer_token: OVT, event_type: 'screenshot_attempt', geo: ogeo } }); ok('tentative de capture du propriétaire journalisée', r.status === 200);
  const ownerLink = (await ent('GET', 'ProtectedLink', { token: T, qs: q({ kind: 'owner' }) })).data[0];
  ok('accès personnel marqué « owner », sans filigrane ni empreinte', !!ownerLink && ownerLink.config.watermark === false && !ownerLink.config.steg_sequence && ownerLink.config.block_download === false);
  const oev = (await ent('GET', 'TrackingEvent', { token: T, qs: q({ link_id: ownerLink.id }) })).data;
  ok('consultation du propriétaire chaînée et géolocalisée', oev.some((e) => e.event_type === 'view' && e.city === 'Abidjan' && e.event_hash && e.file_id === file.id) && oev.some((e) => e.event_type === 'screenshot_attempt'));
  r = await api('GET', `/api/links/${ownerLink.id}/sessions`, { token: T }); ok('session de lecture au nom du compte, jamais de la saisie', (r.data.items || r.data).some((x) => x.email === owner.email.toLowerCase()) && !(r.data.items || r.data).some((x) => x.email === 'intrus@x.com'));
  r = await api('GET', `/api/links/${ownerLink.id}/verify`, { token: T }); ok('chaîne de l\'accès personnel intègre', r.status === 200 && (r.data.valid === true || r.data.ok === true));
  ok('aucune alerte envers soi-même', (await ent('GET', 'Alert', { token: T, qs: '?limit=500' })).data.length === alertsBefore);
  r = await ent('POST', 'ProtectedLink', { token: T, body: { file_id: file.id, kind: 'owner', code_required: false, config: {} } });
  ok('accès propriétaire impossible à forger par le CRUD', r.status === 200 && r.data.kind === undefined);
  await ent('DELETE', 'ProtectedLink', { token: T, id: r.data.id });

  console.log('\nCollaboration');
  r = await api('POST', '/api/collaborators/invite', { token: T2, body: { file_id: file.id, email: 'x@y.com' } }); ok('invitation par un non-propriétaire refusée', r.status === 403);
  r = await api('POST', '/api/collaborators/invite', { token: T, body: { file_id: file.id, email: 'other@test.com', permissions: { can_protect: true, can_approve_requests: true } } });
  ok('invitation', r.status === 200 && r.data.record.invitation_token); const inv = r.data.record;
  r = await api('POST', '/api/collaborators/invite', { token: T, body: { file_id: file.id, email: 'other@test.com' } }); ok('doublon refusé', r.status === 409);
  r = await ent('GET', 'Alert', { token: T2 });
  ok('l\'invité reçoit une NOTIFICATION « vous avez été invité »', r.data.some((a) => a.type === 'collaboration_received' && a.category === 'notification' && a.target_url === `/invite/${inv.invitation_token}`));
  r = await ent('GET', 'Alert', { token: T });
  const byType = (t) => r.data.find((a) => a.type === t);
  ok('classification : tentative d\'impression = INCIDENT', byType('print_attempt')?.category === 'incident');
  ok('classification : code incorrect = INCIDENT', byType('code_invalid')?.category === 'incident');
  ok('classification : personne non reconnue = INCIDENT', byType('unauthorized_attempt')?.category === 'incident');
  ok('classification : consultation = NOTIFICATION (activité)', byType('view')?.category === 'notification' && byType('view')?.group === 'activity');
  ok('classification : demande d\'accès = NOTIFICATION (demandes)', byType('access_request')?.category === 'notification' && byType('access_request')?.group === 'request');
  ok('classification : code approuvé = NOTIFICATION', byType('access_approved')?.category === 'notification');
  ok('classification : invitation envoyée = NOTIFICATION (collaboration)', byType('collaboration_invite')?.group === 'collaboration');
  ok('aucune alerte sans catégorie', r.data.every((a) => a.category === 'incident' || a.category === 'notification'));
  r = await api('GET', `/api/collaborators/by-token/${inv.invitation_token}`, { token: T }); ok('invitation illisible pour un autre e-mail', r.status === 403);
  r = await api('GET', `/api/collaborators/by-token/${inv.invitation_token}`, { token: T2 }); ok('invitation lisible par le destinataire', r.status === 200);
  r = await ent('PUT', 'DocumentCollaborator', { token: T2, id: inv.id, body: { status: 'accepted', permissions: { can_protect: true, can_approve_requests: true, can_view_combination: true }, owner_id: 'x' } });
  ok('acceptation (permissions non modifiables par l\'invité)', r.status === 200 && r.data.status === 'accepted' && r.data.collaborator_user_id === other.id && !r.data.permissions.can_view_combination && r.data.owner_id === owner.id);
  r = await ent('POST', 'ProtectedLink', { token: T2, body: { file_id: file.id, config: { recipient_email: 'z@z.com' } } });
  ok('l\'associé (can_protect) peut protéger le fichier partagé', r.status === 200 && r.data.config.owner_user_id === owner.id && r.data.config.collaborator_user_id === other.id);
  ok('et reçoit l\'empreinte permanente du fichier', r.data.config.steg_sequence === 'ABCDEFGH2345');
  const collabLink = r.data;
  r = await ent('GET', 'ProtectedLink', { token: T2, qs: q({ id: collabLink.id }) }); ok('périmètre SQL : l\'associé voit le lien qu\'il a créé', r.data.length === 1);
  r = await ent('GET', 'ProtectedLink', { token: T }); ok('périmètre SQL : le propriétaire du fichier voit tous les liens de son fichier', r.data.some((l) => l.id === collabLink.id) && r.data.some((l) => l.id === link.id));
  r = await api('GET', fileUrl, { token: T2 }); ok('l\'associé accepté peut lire le fichier', r.status === 200);

  console.log('\nModèles de protection');
  r = await ent('POST', 'ProtectionTemplate', { token: T, body: { name: 'Juridique strict', settings: { block_download: 1, max_views: '3', watermark: true, evil: '<script>' } } });
  ok('modèle créé, paramètres assainis (types forcés, champs inconnus retirés)', r.status === 200 && r.data.settings.block_download === true && r.data.settings.max_views === 3 && !('evil' in r.data.settings));
  r = await ent('GET', 'ProtectionTemplate', { token: T2 }); ok('modèles privés à leur auteur', r.data.length === 0);

  console.log('\nAdministration et secrets');
  r = await ent('GET', 'SiteConfig'); ok('SiteConfig lisible en anonyme', r.status === 200);
  r = await ent('POST', 'SiteConfig', { token: T, body: { company_name: 'Raven' } }); ok('écriture SiteConfig sans grant admin refusée', r.status === 403);
  r = await api('POST', '/api/admin/unlock', { token: T2, body: { code: 'TESTADMIN1' } }); ok('non-admin ne peut pas déverrouiller', r.status === 403);
  r = await api('POST', '/api/admin/unlock', { token: T, body: { code: 'ISG001' } }); ok('mauvais code refusé', r.status === 401);
  r = await api('POST', '/api/admin/unlock', { token: T, body: { code: 'testadmin1' } }); ok('code admin valide (insensible à la casse)', r.status === 200); const G = r.data.grant;
  r = await api('GET', '/api/admin/grant', { token: T, admin: G }); ok('état du grant admin', r.data.active === true && !!r.data.expires_at);
  r = await ent('POST', 'SiteConfig', { token: T, admin: G, body: { company_name: 'Raven', admin_access_code: 'LEAK', email: 'c@raven.com' } });
  ok('SiteConfig créé, sans code admin', r.status === 200 && !('admin_access_code' in r.data));
  r = await ent('GET', 'SiteConfig'); ok('code admin jamais exposé', !('admin_access_code' in r.data[0]));
  r = await ent('POST', 'PaymentMethod', { token: T, admin: G, body: { name: 'Stripe', type: 'card', api_secret: 'sk_live_SECRET' } });
  ok('PaymentMethod : secret masqué', r.status === 200 && r.data.api_secret !== 'sk_live_SECRET'); const pm = r.data;
  r = await ent('GET', 'PaymentMethod', { token: T }); ok('PaymentMethod interdit sans grant', r.data.length === 0 || r.status >= 400);
  r = await ent('PUT', 'PaymentMethod', { token: T, admin: G, id: pm.id, body: { name: 'Stripe 2', api_secret: '••••••••' } }); ok('mise à jour sans écraser le secret', r.status === 200 && r.data.has_secret);
  r = await ent('POST', 'ContactMessage', { body: { name: 'Visiteur', email: 'v@x.com', message: 'Bonjour !' } }); ok('message de contact public', r.status === 200);
  r = await ent('GET', 'ContactMessage'); ok('messages de contact illisibles en anonyme', r.status === 401);
  r = await ent('GET', 'ContactMessage', { token: T, admin: G }); ok('messages lisibles par l\'admin', r.data.length === 1);
  r = await api('GET', '/api/admin/users', { token: T2 }); ok('liste des utilisateurs interdite aux non-admins', r.status === 403);
  r = await api('GET', '/api/admin/users', { token: T, admin: G }); ok('liste des utilisateurs (admin) avec espace consommé', r.data.length === 2 && r.data.some((u) => u.storage_used_bytes > 0));
  r = await api('PUT', `/api/admin/users/${owner.id}`, { token: T, admin: G, body: { role: 'user' } }); ok('auto-rétrogradation refusée', r.status === 400);
  r = await api('GET', '/api/admin/stats', { token: T, admin: G }); ok('statistiques', r.data.users === 2 && r.data.links >= 2 && r.data.storage.files >= 8);
  r = await api('GET', '/api/admin/status', { token: T, admin: G }); ok('état de la plateforme (version, schéma, disque)', !!r.data.version && r.data.schema >= 2 && 'disk_free_bytes' in r.data);
  r = await api('POST', '/api/admin/access-code', { token: T, admin: G, body: { current_code: 'TESTADMIN1', new_code: 'Rév1', case_sensitive: false } }); ok('code admin trop faible refusé', r.status === 400);
  r = await api('POST', '/api/admin/access-code', { token: T, admin: G, body: { current_code: 'TESTADMIN1', new_code: 'Mon Code 2026!' } }); ok('code avec espace refusé', r.status === 400);
  r = await api('POST', '/api/admin/access-code', { token: T, admin: G, body: { current_code: 'TESTADMIN1', new_code: 'revone123', case_sensitive: false } }); ok('code par défaut refusé', r.status === 400);
  r = await api('POST', '/api/admin/access-code', { token: T, admin: G, body: { current_code: 'testadmin1', new_code: 'Revone@2026!', case_sensitive: true } }); ok('changement du code (sensible à la casse)', r.status === 200);
  r = await api('POST', '/api/admin/unlock', { token: T, body: { code: 'TESTADMIN1' } }); ok('ancien code admin invalide', r.status === 401);
  r = await api('POST', '/api/admin/unlock', { token: T, body: { code: 'revone@2026!' } }); ok('mode sensible : mauvaise casse refusée', r.status === 401);
  r = await api('POST', '/api/admin/unlock', { token: T, body: { code: 'Revone@2026!' } }); ok('mode sensible : casse exacte acceptée', r.status === 200);
  r = await api('POST', '/api/admin/access-code', { token: T, admin: G, body: { current_code: 'Revone@2026!', new_code: 'Revone-2027', case_sensitive: false } }); ok('retour au mode insensible', r.status === 200);
  for (const v of ['Revone-2027', 'REVONE-2027', 'revone-2027']) { r = await api('POST', '/api/admin/unlock', { token: T, body: { code: v } }); ok(`mode insensible : « ${v} » accepté`, r.status === 200); }
  r = await api('POST', '/api/admin/unlock', { web: true, cookie: (await api('POST', '/api/auth/login', { web: true, body: { email: 'owner@test.com', password: 'Str0ng!Pass' } })).cookies.map((c) => c.split(';')[0]).join('; '), body: { code: 'Revone-2027' } });
  ok('grant admin web dans un cookie HttpOnly (jamais dans le corps)', r.status === 200 && !r.data.grant && r.cookies.some((c) => c.startsWith('revone_admin=') && /HttpOnly/.test(c) && /SameSite=Strict/.test(c)));

  console.log('\nQuotas de stockage');
  r = await api('PUT', `/api/admin/users/${other.id}`, { token: T, admin: G, body: { storage_quota_mb: 1 } }); ok('quota personnalisé (1 Mo) fixé par l\'admin', r.status === 200 && r.data.storage_quota_mb === 1);
  r = await api('POST', '/api/files/upload', { token: T2, raw: true, body: crypto.randomBytes(1_500_000), headers: { 'X-File-Name': 'q.bin' } }); ok('import au-delà du quota refusé (413 quota_exceeded)', r.status === 413 && r.data.error.code === 'quota_exceeded');
  r = await api('POST', '/api/files/upload', { token: T2, raw: true, body: crypto.randomBytes(500_000), headers: { 'X-File-Name': 'q.bin' } }); ok('import dans le quota accepté', r.status === 200);
  r = await api('GET', '/api/account/storage', { token: T2 }); ok('espace restant calculé', r.data.quota_bytes === 1024 * 1024 && r.data.remaining_bytes === 1024 * 1024 - 500_000);

  console.log('\nAncrage externe du journal et sauvegarde chiffrée');
  r = await api('POST', '/api/admin/anchors', { token: T, admin: G }); ok('ancrage créé et publié hors base', r.status === 200 && r.data.created && r.data.anchor.published.file === 'ok');
  const anchorLine = fs.existsSync(anchorFile) ? JSON.parse(fs.readFileSync(anchorFile, 'utf8').trim().split('\n').pop()) : {};
  ok('copie externe de l\'empreinte d\'ancrage', anchorLine.digest === r.data.anchor.digest && anchorLine.events >= 5);
  r = await api('GET', '/api/admin/anchors/verify', { token: T, admin: G }); ok('ancrages cohérents avec la base', r.data.ok === true && r.data.anchors === 1);
  r = await api('POST', '/api/admin/backups', { token: T, admin: G }); ok('sauvegarde chiffrée créée', r.status === 200 && /\.rvbk$/.test(r.data.file) && r.data.uploads >= 8);
  const archive = path.join(backupDir, r.data.file);
  const archiveBytes = fs.readFileSync(archive);
  ok('archive chiffrée (aucune donnée lisible : base, e-mails, secret)', archiveBytes.subarray(0, 5).toString() === 'RVBK1' && !archiveBytes.includes(Buffer.from('owner@test.com')) && !archiveBytes.includes(Buffer.from('SQLite format')));
  const restoreDir = path.join(tmpRoot, 'restored');
  let rr = spawnSync(process.execPath, [path.join(API_DIR, 'scripts', 'restore.js'), archive, restoreDir, '--no-verify'], { env: { ...process.env, BACKUP_KEY: 'mauvaise-cle-mauvaise-cle-mauvaise-cle' }, encoding: 'utf8' });
  ok('restauration refusée avec une mauvaise clé', rr.status !== 0 && /BACKUP_KEY incorrect|archive altérée/.test(rr.stderr));
  fs.rmSync(restoreDir, { recursive: true, force: true });
  rr = spawnSync(process.execPath, [path.join(API_DIR, 'scripts', 'restore.js'), archive, restoreDir], { env: { ...process.env, BACKUP_KEY }, encoding: 'utf8' });
  ok('restauration complète et vérifiée (base, fichiers authentifiés, chaînes, ancrages)', rr.status === 0 && /Vérification réussie/.test(rr.stdout), rr.stdout + rr.stderr);

  console.log('\nSMTP');
  r = await api('GET', '/api/admin/smtp', { token: T2 }); ok('SMTP interdit aux non-admins', r.status === 403);
  r = await api('PUT', '/api/admin/smtp', { token: T, admin: G, body: { host: 'smtp.exemple.com', port: 587, user: 'u', pass: 'secret!', from: 'REVONE <a@b.com>' } });
  ok('SMTP enregistré, mot de passe jamais renvoyé', r.status === 200 && r.data.has_password && !JSON.stringify(r.data).includes('secret!') && r.data.mode === 'smtp');
  r = await api('PUT', '/api/admin/smtp', { token: T, admin: G, body: { host: 'smtp.exemple.com', port: 587, user: 'u', pass: '••••••••' } }); ok('mot de passe conservé si masqué', r.data.has_password);
  r = await api('PUT', '/api/admin/smtp', { token: T, admin: G, body: { host: 'x y;', port: 587 } }); ok('hôte invalide refusé', r.status === 400);
  r = await api('PUT', '/api/admin/smtp', { token: T, admin: G, body: { host: 'smtp.exemple.com', port: 587, from: 'a@b.com\r\nBcc: x@y.com' } }); ok('injection d\'en-tête dans l\'expéditeur refusée', r.status === 400);
  r = await api('PUT', '/api/admin/smtp', { token: T, admin: G, body: { host: '' } }); ok('retour au mode console', r.data.mode === 'console');
  r = await api('POST', '/api/admin/smtp/test', { token: T, admin: G, body: {} }); ok('test SMTP (mode console)', r.status === 200 && r.data.delivered === false);

  console.log('\nMFA TOTP, mot de passe oublié');
  r = await api('POST', '/api/auth/mfa/setup', { token: T2 }); ok('MFA : configuration', !!r.data.secret); const secret = r.data.secret;
  r = await api('POST', '/api/auth/mfa/enable', { token: T2, body: { code: '000000' } }); ok('MFA : mauvais code refusé', r.status === 400);
  r = await api('POST', '/api/auth/mfa/enable', { token: T2, body: { code: totp(secret) } }); ok('MFA activée et codes de secours', r.data.enabled && r.data.backup_codes.length === 8); const backup = r.data.backup_codes[0];
  r = await api('POST', '/api/auth/login', { body: { email: 'other@test.com', password: 'Str0ng!Pass' } }); ok('connexion : défi MFA (aucun jeton)', r.data.mfa_required && !r.data.access_token); const mt = r.data.mfa_token;
  r = await api('POST', '/api/auth/mfa/login', { body: { mfa_token: mt, code: '123456' } }); ok('MFA : mauvais code, 401', r.status === 401);
  r = await api('POST', '/api/auth/mfa/login', { body: { mfa_token: mt, code: totp(secret) } }); ok('MFA : code valide, jeton', !!r.data.access_token); const T2b = r.data.access_token;
  r = await api('POST', '/api/auth/mfa/login', { body: { mfa_token: mt, code: backup } }); ok('code de secours accepté', !!r.data.access_token);
  r = await api('POST', '/api/auth/mfa/login', { body: { mfa_token: mt, code: backup } }); ok('code de secours à usage unique', r.status === 401);
  r = await api('POST', '/api/auth/reset-request', { body: { email: 'nobody@nowhere.com' } }); ok('reset : e-mail inconnu signalé (404)', r.status === 404 && r.data.error.code === 'account_not_found');
  r = await api('POST', '/api/auth/reset-request', { body: { email: 'owner@test.com' } });
  await new Promise((z) => setTimeout(z, 200));
  const mailTxt = (await api('GET', '/api/dev/outbox')).data.messages[0].text; const rtoken = /token=([a-f0-9]+)/.exec(mailTxt)[1];
  r = await api('POST', '/api/auth/reset-password', { body: { reset_token: rtoken, new_password: 'weak' } }); ok('reset : mot de passe faible refusé', r.status === 400);
  r = await api('POST', '/api/auth/reset-password', { body: { reset_token: rtoken, new_password: 'N3w!Passw0rd' } }); ok('reset du mot de passe', r.status === 200);
  r = await api('POST', '/api/auth/reset-password', { body: { reset_token: rtoken, new_password: 'N3w!Passw0rd' } }); ok('jeton de reset à usage unique', r.status === 400);
  r = await api('GET', '/api/auth/me', { token: T }); ok('anciens jetons invalidés après reset', r.status === 401);
  r = await api('POST', '/api/auth/login', { body: { email: 'owner@test.com', password: 'N3w!Passw0rd' } }); ok('connexion avec le nouveau mot de passe', !!r.data.access_token); const T3 = r.data.access_token;
  for (let i = 0; i < 5; i++) await api('POST', '/api/auth/login', { body: { email: 'owner@test.com', password: 'bad' } });
  r = await api('POST', '/api/auth/login', { body: { email: 'owner@test.com', password: 'N3w!Passw0rd' } }); ok('verrouillage après 5 échecs', r.status === 429);

  console.log('\nDroits RGPD : export et suppression du compte');
  r = await api('GET', '/api/account/export', { token: T3 });
  const exported = Buffer.isBuffer(r.data) ? JSON.parse(r.data.toString('utf8')) : r.data;
  ok('export complet au format JSON (pièce jointe)', r.status === 200 && /attachment/.test(r.headers.get('content-disposition')) && exported.format === 'revone-export-v1' && exported.files.length >= 4 && exported.tracking_events.length >= 5);
  ok('export sans secret (codes hachés, clés de fichier)', !JSON.stringify(exported).includes('code_hash') && !JSON.stringify(exported).includes('enc_key') && !JSON.stringify(exported).includes('password_hash'));
  r = await api('POST', '/api/account/delete', { token: T2b, body: { password: 'Str0ng!Pass', code: totp(secret), confirm: 'non' } }); ok('suppression : confirmation écrite exigée', r.status === 400);
  r = await api('POST', '/api/account/delete', { token: T2b, body: { password: 'mauvais', code: totp(secret), confirm: 'SUPPRIMER' } }); ok('suppression : mot de passe exigé', r.status === 401);
  r = await api('POST', '/api/account/delete', { token: T2b, body: { password: 'Str0ng!Pass', code: '000000', confirm: 'SUPPRIMER' } }); ok('suppression : code MFA exigé si actif', r.status === 401);
  const otherUpload = fs.readdirSync(path.join(dataDir, 'uploads')).length;
  r = await api('POST', '/api/account/delete', { token: T2b, body: { password: 'Str0ng!Pass', code: totp(secret), confirm: 'SUPPRIMER' } }); ok('compte supprimé avec toutes ses données', r.status === 200 && r.data.deleted.uploads >= 1);
  await new Promise((z) => setTimeout(z, 200));
  ok('fichiers du compte effacés du disque', fs.readdirSync(path.join(dataDir, 'uploads')).length < otherUpload);
  r = await api('POST', '/api/auth/login', { body: { email: 'other@test.com', password: 'Str0ng!Pass' } }); ok('le compte supprimé ne peut plus se connecter', r.status === 401);
  r = await api('GET', `/api/entities/DocumentCollaborator/${inv.id}`, { token: T3 }); ok('collaborations du compte supprimé effacées', r.status === 404);

  console.log('\nSanté, référencement, en-têtes');
  r = await api('GET', '/api/health'); ok('santé : base et disque', r.status === 200 && r.data.ok && r.data.checks.database === 'ok' && !!r.data.version);
  ok('en-têtes : Permissions-Policy autorise la géolocalisation du site uniquement', /geolocation=\(self\)/.test(r.headers.get('permissions-policy')) && r.headers.get('x-content-type-options') === 'nosniff');
  ok('identifiant de requête renvoyé', /^[\w-]{8,}$/.test(r.headers.get('x-request-id') || ''));
  r = await api('GET', '/robots.txt'); ok('robots.txt avec sitemap', r.status === 200 && /Sitemap: http:\/\/localhost:5173\/sitemap\.xml/.test(r.data.toString()) && /Disallow: \/v\//.test(r.data.toString()));
  r = await api('GET', '/sitemap.xml'); ok('sitemap.xml des pages publiques', r.status === 200 && /<loc>http:\/\/localhost:5173\/privacy<\/loc>/.test(r.data.toString()));
  r = await api('DELETE', '/api/auth/me', { token: T3 }); ok('méthode non autorisée : 405', r.status === 405);
  r = await api('POST', '/api/entities/Alert', { token: T3, raw: true, body: '{"type":', headers: { 'Content-Type': 'application/json' } }); ok('JSON invalide : 400', r.status === 400);

  console.log('\nConnexion avec Google');
  // Faux serveur de jetons : le « code » transporte les attributs que Google renverrait
  const fakeGoogle = http.createServer((req, res) => {
    let body = ''; req.on('data', (d) => (body += d)); req.on('end', () => {
      const claims = JSON.parse(Buffer.from(new URLSearchParams(body).get('code'), 'base64url').toString());
      const idToken = `x.${Buffer.from(JSON.stringify({ iss: 'https://accounts.google.com', aud: 'test-client', exp: Math.floor(Date.now() / 1000) + 600, email_verified: true, ...claims })).toString('base64url')}.y`;
      res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ id_token: idToken }));
    });
  });
  await new Promise((resolve) => fakeGoogle.listen(PORT + 100, '127.0.0.1', resolve));
  const hop = async (url, cookie) => { const res = await fetch(BASE + url, { redirect: 'manual', headers: cookie ? { Cookie: cookie } : {} }); return { status: res.status, to: res.headers.get('location') || '', cookies: res.headers.getSetCookie() }; };
  async function google(claims, { redirect, state, nonce } = {}) {
    const start = await hop(`/api/auth/google/start${redirect ? `?redirect=${encodeURIComponent(redirect)}` : ''}`);
    const auth = new URL(start.to);
    const code = Buffer.from(JSON.stringify({ nonce: nonce || auth.searchParams.get('nonce'), ...claims })).toString('base64url');
    const back = await hop(`/api/auth/google/callback?code=${code}&state=${state || auth.searchParams.get('state')}`, cookieValue(start.cookies, 'revone_oauth'));
    return { start, auth, back, session: cookieValue(back.cookies, 'revone_session') };
  }
  r = await api('GET', '/api/auth/providers'); ok('fournisseur Google annoncé', r.data.google === true);
  const nina = { sub: 'g-100', email: 'nina@gmail.com', given_name: 'Nina', family_name: 'Bamba' };
  let g = await google(nina);
  ok('départ vers Google avec état, nonce et PKCE', g.start.status === 302 && g.auth.host === 'accounts.google.com' && g.auth.searchParams.get('code_challenge_method') === 'S256' && !!g.auth.searchParams.get('state') && g.auth.searchParams.get('redirect_uri').endsWith('/api/auth/google/callback'));
  ok('première visite : finalisation demandée, aucune session', g.back.to === `${ORIGIN}/register?google=1` && !g.session);
  const signup = cookieValue(g.back.cookies, 'revone_google_signup');
  r = await api('GET', '/api/auth/google/pending', { cookie: signup }); ok('identité en attente relue', r.data.pending?.email === 'nina@gmail.com' && r.data.pending.first_name === 'Nina');
  r = await api('POST', '/api/auth/google/complete', { cookie: signup, web: true, body: {} }); ok('création Google refusée sans acceptation des conditions', r.status === 400);
  r = await api('POST', '/api/auth/google/complete', { cookie: signup, body: { accept_terms: true } }); ok('création Google refusée sans en-tête client (CSRF)', r.status === 401);
  r = await api('POST', '/api/auth/google/complete', { cookie: signup, web: true, body: { accept_terms: true, profile: { country: 'Bénin' } } });
  ok('compte Google créé et connecté', r.status === 200 && r.data.user.email === 'nina@gmail.com' && r.data.user.has_password === false && r.data.user.google_linked === true && !!cookieValue(r.cookies, 'revone_session'));
  g = await google(nina, { redirect: '/files' }); ok('retour : session ouverte et page demandée', g.back.to === `${ORIGIN}/login?google=ok&redirect=%2Ffiles` && !!g.session);
  g = await google(nina, { redirect: '//evil.example' }); ok('redirection externe ignorée', g.back.to === `${ORIGIN}/login?google=ok&redirect=%2Fdashboard`);
  g = await google(nina, { state: 'faux' }); ok('état falsifié refusé', g.back.to.endsWith('google=expired') && !g.session);
  g = await google(nina, { nonce: 'faux' }); ok('nonce falsifié refusé', g.back.to.endsWith('google=failed') && !g.session);
  g = await google({ ...nina, aud: 'autre-client' }); ok('jeton destiné à une autre application refusé', g.back.to.endsWith('google=failed'));
  g = await google({ sub: 'g-101', email: 'x@gmail.com', email_verified: false }); ok('adresse Google non vérifiée refusée', g.back.to.endsWith('google=unverified'));
  r = await api('POST', '/api/auth/login', { body: { email: 'nina@gmail.com', password: 'Str0ng!Pass' } }); ok('compte sans mot de passe : invitation à utiliser Google', r.status === 401 && r.data.error.code === 'google_account');
  g = await google(nina); const gs = g.session;
  r = await api('POST', '/api/account/delete', { cookie: gs, web: true, body: { confirm: 'SUPPRIMER' } }); ok('action sensible : mot de passe à définir d\'abord', r.status === 400 && r.data.error.code === 'password_not_set');
  r = await api('POST', '/api/auth/mfa/setup', { cookie: gs, web: true });
  await api('POST', '/api/auth/mfa/enable', { cookie: gs, web: true, body: { code: totp(r.data.secret) } });
  g = await google(nina); ok('double authentification exigée après Google', g.back.to.includes('/login?redirect=') && g.back.to.includes('#mfa=') && !g.session);

  await api('POST', '/api/auth/register', { body: { email: 'paul@societe.test', password: 'Str0ng!Pass', first_name: 'Paul', last_name: 'A' } });
  g = await google({ sub: 'g-200', email: 'paul@societe.test', hd: 'societe.test' });
  ok('inscription non confirmée reprise par Google', !!g.session);
  r = await api('POST', '/api/auth/login', { body: { email: 'paul@societe.test', password: 'Str0ng!Pass' } }); ok('mot de passe posé avant confirmation effacé', r.status === 401);
  await api('POST', '/api/auth/register', { body: { email: 'marc@autre.test', password: 'Str0ng!Pass', first_name: 'Marc', last_name: 'B' } });
  await api('POST', '/api/auth/verify-otp', { body: { email: 'marc@autre.test', otpCode: await lastOtp() } });
  g = await google({ sub: 'g-300', email: 'marc@autre.test' }); ok('compte confirmé hors Google : pas de liaison automatique', g.back.to.endsWith('google=use_password') && !g.session);
  g = await google({ sub: 'g-300', email: 'marc@autre.test', hd: 'autre.test' }); ok('compte confirmé sur domaine Google : liaison', !!g.session);
  g = await google({ sub: 'g-999', email: 'marc@autre.test', hd: 'autre.test' }); ok('autre compte Google sur la même adresse refusé', g.back.to.endsWith('google=conflict'));
  fakeGoogle.close();


  console.log('\nPersistance après redémarrage');
  for (let i = 0; i < 5; i++) await api('POST', '/api/admin/unlock', { token: T3, body: { code: 'mauvais-code' } });
  r = await api('POST', '/api/admin/unlock', { token: T3, body: { code: 'mauvais-code' } }); ok('limite de débit atteinte sur le code admin', r.status === 429);
  await stopServer(); startServer(); await waitUp();
  r = await api('POST', '/api/admin/unlock', { token: T3, body: { code: 'Revone-2027' } }); ok('limite de débit conservée après redémarrage', r.status === 429);
  r = await api('GET', fileUrl, { token: T3 }); ok('fichiers chiffrés lisibles après redémarrage', r.status === 200 && Buffer.compare(r.data, pdf) === 0);
} catch (e) { fail++; console.error('\nException du test :', e.stack || e, '\n--- logs serveur ---\n', logs); }
await stopServer();
console.log(`\n${fail === 0 ? 'Succès' : 'Échec'} : ${pass} réussis, ${fail} échecs\n`);
try { fs.rmSync(tmpRoot, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch (e) { console.warn(`(nettoyage du dossier temporaire incomplet : ${e.code})`); }
process.exit(fail ? 1 : 0);
