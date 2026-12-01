// Import et diffusion de fichiers (disque local), empreinte forensique permanente par fichier.
import fs from 'node:fs';
import path from 'node:path';
import { db, nowIso, getEntity, updateEntity } from '../db.js';
import { config } from '../config.js';
import { newId } from '../security.js';
import { HttpError, badRequest, forbidden, notFound, unauthorized } from '../http.js';
import { acceptedCollab } from '../policy.js';

const UPLOAD_DIR = path.join(config.dataDir, 'uploads');
const SAFE_INLINE = /^(application\/pdf|image\/(png|jpe?g|gif|webp|bmp)|video\/(mp4|webm|ogg)|audio\/(mpeg|ogg|wav|webm|mp4)|text\/plain)/i;
const PUBLIC_IMG = /^image\/(png|jpe?g|gif|webp)$/i;

function cleanName(n) { return String(n || 'fichier').replace(/[\\/\0\r\n"]/g, '_').slice(0, 200) || 'fichier'; }
function sniffMime(buf, declared) {
  const h = buf.subarray(0, 12);
  if (h.subarray(0, 4).toString() === '%PDF') return 'application/pdf';
  if (h[0] === 0x89 && h.subarray(1, 4).toString() === 'PNG') return 'image/png';
  if (h[0] === 0xff && h[1] === 0xd8) return 'image/jpeg';
  if (h.subarray(0, 3).toString() === 'GIF') return 'image/gif';
  if (h.subarray(0, 4).toString() === 'RIFF' && h.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
  return declared || 'application/octet-stream';
}

// Réception en flux vers le disque : aucun fichier n'est chargé en mémoire, quelle que soit sa taille.
// Tous les types de documents sont acceptés ; les types non « sûrs » ne sont jamais interprétés par le navigateur
// (ils sont servis en pièce jointe neutre, voir streamUpload).
async function saveUpload(ctx, { isPublic }) {
  const name = cleanName(decodeURIComponent(String(ctx.req.headers['x-file-name'] || 'fichier')));
  const max = config.maxUploadMb * 1024 * 1024;
  const declaredLen = Number(ctx.req.headers['content-length'] || 0);
  if (declaredLen > max) throw new HttpError(413, `Fichier trop volumineux (max ${config.maxUploadMb} Mo).`, 'payload_too_large');
  const id = newId();
  const target = path.join(UPLOAD_DIR, id);
  const out = fs.createWriteStream(target);
  let size = 0; let head = Buffer.alloc(0); let tooBig = false;
  try {
    await new Promise((resolve, reject) => {
      ctx.req.on('data', (chunk) => {
        size += chunk.length;
        if (head.length < 16) head = Buffer.concat([head, chunk.subarray(0, 16 - head.length)]);
        if (size > max) { tooBig = true; ctx.req.unpipe(out); out.destroy(); reject(new HttpError(413, `Fichier trop volumineux (max ${config.maxUploadMb} Mo).`, 'payload_too_large')); }
      });
      ctx.req.on('error', reject); out.on('error', reject); out.on('finish', resolve);
      ctx.req.pipe(out);
    });
  } catch (e) { fs.rm(target, { force: true }, () => {}); if (tooBig) ctx.req.resume(); throw e; }
  if (!size) { fs.rmSync(target, { force: true }); throw badRequest('Fichier vide.'); }
  const declared = String(ctx.req.headers['content-type'] || 'application/octet-stream').split(';')[0];
  const mime = sniffMime(head, declared === 'application/octet-stream' ? '' : declared);
  if (isPublic && !PUBLIC_IMG.test(mime)) { fs.rmSync(target, { force: true }); throw badRequest('Seules les images PNG, JPEG, GIF ou WebP sont acceptées.', 'blocked_type'); }
  db.prepare('INSERT INTO uploads (id, owner_id, name, mime, size, is_public, created_date) VALUES (?,?,?,?,?,?,?)').run(id, ctx.user.id, name, mime, size, isPublic ? 1 : 0, nowIso());
  return { id, name, mime, size, file_url: isPublic ? `/api/public-files/${id}` : `/api/files/${id}` };
}

export function canReadUpload(user, up) {
  if (!user) return false;
  if (up.owner_id === user.id) return true;
  const url = `/api/files/${up.id}`;
  const rows = db.prepare("SELECT id, data FROM entities WHERE entity = 'DocumentCollaborator' AND json_extract(data,'$.file_url') = ?").all(url);
  return rows.some((row) => { const c = JSON.parse(row.data); return c.status === 'accepted' && (c.collaborator_user_id === user.id || String(c.collaborator_email).toLowerCase() === user.email); });
}

// Diffuse un fichier avec support des plages (vidéo/PDF).
export function streamUpload(req, res, up, { inline = true, name } = {}) {
  const file = path.join(UPLOAD_DIR, up.id);
  if (!fs.existsSync(file)) throw notFound('Fichier introuvable.');
  const size = fs.statSync(file).size;
  const safe = SAFE_INLINE.test(up.mime);
  const headers = {
    'Content-Type': safe ? up.mime : 'application/octet-stream',
    'Content-Disposition': `${inline && safe ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(name || up.name)}`,
    'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store', 'Accept-Ranges': 'bytes',
    ...(safe ? {} : { 'Content-Security-Policy': "sandbox; default-src 'none'" }),
  };
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (range) {
    let start = range[1] ? parseInt(range[1], 10) : 0; let end = range[2] ? parseInt(range[2], 10) : size - 1;
    if (!range[1] && range[2]) { start = Math.max(size - parseInt(range[2], 10), 0); end = size - 1; }
    if (start > end || start >= size) { res.writeHead(416, { 'Content-Range': `bytes */${size}` }); return res.end(); }
    end = Math.min(end, size - 1);
    res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': end - start + 1 });
    return fs.createReadStream(file, { start, end }).pipe(res);
  }
  res.writeHead(200, { ...headers, 'Content-Length': size });
  fs.createReadStream(file).pipe(res);
}
export const getUpload = (id) => db.prepare('SELECT * FROM uploads WHERE id = ?').get(id);

export function registerFileRoutes(r) {
  r.post('/api/files/upload', async (ctx) => { if (!ctx.user) throw unauthorized(); return saveUpload(ctx, { isPublic: false }); });
  r.post('/api/public-files/upload', async (ctx) => { if (!ctx.admin) throw forbidden('Réservé aux administrateurs.'); return saveUpload(ctx, { isPublic: true }); });

  r.get('/api/files/:id', (ctx, res) => {
    if (!ctx.user) throw unauthorized();
    const up = getUpload(ctx.params.id); if (!up || up.is_public || !canReadUpload(ctx.user, up)) throw notFound();
    streamUpload(ctx.req, res, up, { inline: true });
    return 'raw';
  });
  r.get('/api/public-files/:id', (ctx, res) => {
    const up = getUpload(ctx.params.id); if (!up || !up.is_public) throw notFound();
    streamUpload(ctx.req, res, up, { inline: true });
    return 'raw';
  });

  // Empreinte forensique permanente : générée une seule fois par fichier, partagée entre propriétaire et associés autorisés.
  r.post('/api/files/:id/fingerprint', (ctx) => {
    if (!ctx.user) throw unauthorized();
    const file = getEntity('TrackedFile', ctx.params.id); if (!file) throw notFound();
    const own = file.created_by_id === ctx.user.id;
    if (!own && !acceptedCollab(ctx.user, file.id)?.permissions?.can_protect) throw forbidden();
    if (file.steg_sequence && file.steg_sequence.length === 12) return { steg_sequence: file.steg_sequence, steg_map: file.steg_map || [] };
    const seq = String(ctx.body.sequence || ''); const map = Array.isArray(ctx.body.map) ? ctx.body.map.slice(0, 64) : [];
    if (!/^[A-Z2-9@#$%&*+=?]{12}$/.test(seq)) throw badRequest('Séquence invalide.');
    const updated = updateEntity('TrackedFile', file.id, { steg_sequence: seq, steg_map: map });
    return { steg_sequence: updated.steg_sequence, steg_map: updated.steg_map };
  });
}
