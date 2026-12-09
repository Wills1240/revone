// Import et diffusion des fichiers : contenu chiffré au repos (voir storage.js), quotas, empreinte forensique.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';
import {
  getEntity, updateEntity, insertEntity, selectEntities, getUpload, insertUpload, storageUsedBy, userById, acceptedCollaborationsForUrl,
} from '../db/index.js';
import { config } from '../config.js';
import { newId, randomToken } from '../security.js';
import { HttpError, badRequest, forbidden, notFound, unauthorized } from '../http.js';
import { acceptedCollab } from '../policy.js';
import { EncryptStream, newFileKey, ENC_ALG, uploadPath, openDecryptedStream, diskFreeBytes, IntegrityError } from '../storage.js';
import { log } from '../logger.js';
import { notifyAdmins } from '../ops.js';

const SAFE_INLINE = /^(application\/pdf|image\/(png|jpe?g|gif|webp|bmp)|video\/(mp4|webm|ogg)|audio\/(mpeg|ogg|wav|webm|mp4)|text\/plain)/i;
const PUBLIC_IMG = /^image\/(png|jpe?g|gif|webp)$/i;
const MB = 1024 * 1024;

function cleanName(n) { return String(n || 'fichier').replace(/[\\/\0\r\n"<>|:*?]/g, '_').replace(/^\.+/, '_').slice(0, 200) || 'fichier'; }
function sniffMime(buf, declared) {
  const h = buf.subarray(0, 12);
  if (h.subarray(0, 4).toString() === '%PDF') return 'application/pdf';
  if (h[0] === 0x89 && h.subarray(1, 4).toString() === 'PNG') return 'image/png';
  if (h[0] === 0xff && h[1] === 0xd8) return 'image/jpeg';
  if (h.subarray(0, 3).toString() === 'GIF') return 'image/gif';
  if (h.subarray(0, 4).toString() === 'RIFF' && h.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
  // Le type déclaré n'est conservé que s'il a une forme valide ; il ne sert jamais à un rendu « inline » non sûr.
  return /^[a-z0-9.+-]+\/[a-z0-9.+-]+$/i.test(declared || '') ? declared.toLowerCase() : 'application/octet-stream';
}

// Quota de l'utilisateur en octets (0 = illimité)
export function quotaBytesFor(user) {
  const mb = user?.storage_quota_mb ?? config.storageQuotaMb;
  return mb > 0 ? mb * MB : 0;
}
export function storageInfo(user) {
  const used = storageUsedBy(user.id);
  const quota = quotaBytesFor(user);
  return { used_bytes: used, quota_bytes: quota, max_upload_bytes: config.maxUploadMb * MB, remaining_bytes: quota ? Math.max(0, quota - used) : null };
}

// Compte les octets reçus, capture l'en-tête pour l'identification du type, et coupe au-delà de la limite.
class Meter extends Transform {
  constructor(limit, limitError) { super(); this.limit = limit; this.limitError = limitError; this.size = 0; this.head = Buffer.alloc(0); }
  _transform(chunk, _e, cb) {
    this.size += chunk.length;
    if (this.head.length < 16) this.head = Buffer.concat([this.head, chunk.subarray(0, 16 - this.head.length)]);
    if (this.size > this.limit) return cb(this.limitError());
    cb(null, chunk);
  }
}

// Réception en flux vers le disque, chiffrée à la volée : aucun fichier n'est chargé en mémoire ni écrit en clair.
async function saveUpload(ctx, { isPublic }) {
  const user = ctx.user;
  const name = (() => { try { return cleanName(decodeURIComponent(String(ctx.req.headers['x-file-name'] || 'fichier'))); } catch { return cleanName(ctx.req.headers['x-file-name']); } })();
  const maxBytes = config.maxUploadMb * MB;
  const declaredLen = Number(ctx.req.headers['content-length'] || 0);
  const tooLarge = () => new HttpError(413, `Fichier trop volumineux (maximum ${config.maxUploadMb} Mo par fichier).`, 'payload_too_large', { max_bytes: maxBytes });
  const quota = quotaBytesFor(user);
  const used = quota ? storageUsedBy(user.id) : 0;
  const remaining = quota ? Math.max(0, quota - used) : Infinity;
  const quotaError = () => new HttpError(413, `Espace de stockage insuffisant : ${Math.round(used / MB)} Mo utilisés sur ${Math.round(quota / MB)} Mo. Supprimez des fichiers ou contactez votre administrateur.`, 'quota_exceeded', { used_bytes: used, quota_bytes: quota });
  if (declaredLen > maxBytes) throw tooLarge();
  if (declaredLen > remaining) throw quotaError();
  // Réserve disque : on refuse plutôt que de remplir le volume
  const free = diskFreeBytes();
  if (free !== null && free - Math.max(declaredLen, 0) < config.diskReserveMb * MB) {
    notifyAdmins('disk_full', 'Espace disque insuffisant', `Un import a été refusé : il reste ${Math.round(free / MB)} Mo libres (réserve configurée : ${config.diskReserveMb} Mo).`).catch(() => {});
    throw new HttpError(507, 'Le stockage est momentanément saturé. L\'équipe technique a été prévenue ; réessayez plus tard.', 'storage_full');
  }

  const id = newId();
  const target = uploadPath(id);
  const tmp = `${target}.part`;
  const { dek, wrapped } = newFileKey();
  const meter = new Meter(Math.min(maxBytes, remaining), () => (remaining < maxBytes ? quotaError() : tooLarge()));
  const enc = new EncryptStream(id, dek);
  // Connexion coupée avant la fin de l'envoi : on interrompt la chaîne (sinon elle attendrait indéfiniment).
  const onClose = () => { if (!ctx.req.complete) meter.destroy(Object.assign(new Error('Envoi interrompu.'), { code: 'ERR_STREAM_PREMATURE_CLOSE' })); };
  ctx.req.on('close', onClose);
  ctx.req.pipe(meter);
  try {
    await pipeline(meter, enc, fs.createWriteStream(tmp, { mode: 0o600 }));
  } catch (e) {
    ctx.req.unpipe(meter);
    ctx.req.resume(); // on vide le reste de la requête pour pouvoir répondre proprement
    await fsp.rm(tmp, { force: true });
    if (e instanceof HttpError) throw e;
    if (ctx.req.aborted || e.code === 'ERR_STREAM_PREMATURE_CLOSE') throw new HttpError(400, 'Envoi interrompu.', 'upload_aborted');
    throw e;
  } finally {
    ctx.req.off('close', onClose);
  }
  if (!meter.size) { await fsp.rm(tmp, { force: true }); throw badRequest('Fichier vide.', 'empty_file'); }
  const declared = String(ctx.req.headers['content-type'] || 'application/octet-stream').split(';')[0].trim();
  const mime = sniffMime(meter.head, declared === 'application/octet-stream' ? '' : declared);
  if (isPublic && !PUBLIC_IMG.test(mime)) { await fsp.rm(tmp, { force: true }); throw badRequest('Seules les images PNG, JPEG, GIF ou WebP sont acceptées.', 'blocked_type'); }
  await fsp.rename(tmp, target);
  insertUpload({ id, ownerId: user.id, name, mime, size: meter.size, isPublic, encAlg: ENC_ALG, encKey: wrapped, sha256: enc.digest });
  log.info('upload.stored', { id, user: user.id, size: meter.size, mime });
  return { id, name, mime, size: meter.size, sha256: enc.digest, file_url: isPublic ? `/api/public-files/${id}` : `/api/files/${id}` };
}

export function canReadUpload(user, up) {
  if (!user) return false;
  if (up.owner_id === user.id) return true;
  const url = `/api/files/${up.id}`;
  return acceptedCollaborationsForUrl(url).some((c) => c.status === 'accepted' && (c.collaborator_user_id === user.id || String(c.collaborator_email || '').toLowerCase() === user.email));
}

// Diffuse un fichier déchiffré, avec prise en charge des plages (vidéo, PDF).
export async function streamUpload(req, res, up, { inline = true, name } = {}) {
  let size = up.size;
  if (!up.enc_alg) {
    try { size = fs.statSync(uploadPath(up.id)).size; } catch { throw notFound('Fichier introuvable.'); }
  } else if (!fs.existsSync(uploadPath(up.id))) throw notFound('Fichier introuvable.');
  const safe = SAFE_INLINE.test(up.mime);
  const headers = {
    'Content-Type': safe ? up.mime : 'application/octet-stream',
    'Content-Disposition': `${inline && safe ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(name || up.name)}`,
    'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store', 'Accept-Ranges': 'bytes',
    // Types non affichables sans risque : téléchargement neutre, jamais interprétés par le navigateur.
    // (Les types sûrs n'ont pas de CSP restrictive : la visionneuse PDF intégrée des navigateurs en serait bloquée.)
    // Types sûrs : affichables dans un cadre du site lui-même (lecteur PDF), jamais d'un site tiers.
    'Content-Security-Policy': safe ? "frame-ancestors 'self'" : "sandbox; default-src 'none'; frame-ancestors 'none'",
  };
  let start = 0; let end = size - 1; let status = 200;
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (range && (range[1] || range[2])) {
    start = range[1] ? parseInt(range[1], 10) : 0; end = range[2] ? parseInt(range[2], 10) : size - 1;
    if (!range[1] && range[2]) { start = Math.max(size - parseInt(range[2], 10), 0); end = size - 1; }
    if (start > end || start >= size) { res.writeHead(416, { 'Content-Range': `bytes */${size}` }); res.end(); return; }
    end = Math.min(end, size - 1);
    status = 206;
    headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
  }
  let stream;
  try {
    stream = await openDecryptedStream(up, start, end);
  } catch (e) {
    if (e instanceof IntegrityError) {
      log.error('file.integrity_failure', { upload: up.id, reason: e.message });
      notifyAdmins(`integrity:${up.id}`, 'Fichier altéré détecté', `Le fichier ${up.id} n'a pas pu être authentifié au déchiffrement : ${e.message}`).catch(() => {});
      throw new HttpError(409, 'Ce fichier ne peut pas être authentifié : il a été altéré sur le serveur. L\'équipe technique a été prévenue.', 'integrity_failure');
    }
    throw e;
  }
  res.writeHead(status, { ...headers, 'Content-Length': end - start + 1 });
  try {
    await pipeline(stream, res);
  } catch (e) {
    if (e instanceof IntegrityError) log.error('file.integrity_failure', { upload: up.id, reason: e.message });
    else if (e.code !== 'ERR_STREAM_PREMATURE_CLOSE') log.warn('file.stream_interrupted', { upload: up.id, error: e.message });
  }
}

export function registerFileRoutes(r) {
  r.post('/api/files/upload', async (ctx) => { if (!ctx.user) throw unauthorized(); return saveUpload(ctx, { isPublic: false }); }, { rawBody: true });
  r.post('/api/public-files/upload', async (ctx) => {
    if (!ctx.admin) throw forbidden('Réservé aux administrateurs.');
    return saveUpload(ctx, { isPublic: true });
  }, { rawBody: true });

  r.get('/api/files/:id', async (ctx, res) => {
    if (!ctx.user) throw unauthorized();
    const up = getUpload(ctx.params.id); if (!up || up.is_public || !canReadUpload(ctx.user, up)) throw notFound();
    await streamUpload(ctx.req, res, up, { inline: ctx.query.download !== '1' });
    return 'raw';
  });
  r.get('/api/public-files/:id', async (ctx, res) => {
    const up = getUpload(ctx.params.id); if (!up || !up.is_public) throw notFound();
    await streamUpload(ctx.req, res, up, { inline: true });
    return 'raw';
  });

  // Espace de stockage de l'utilisateur connecté
  r.get('/api/account/storage', (ctx) => {
    if (!ctx.user) throw unauthorized();
    return storageInfo(userById(ctx.user.id));
  });

  // Ouverture d'un document par son propriétaire. Elle passe par le lecteur sécurisé, exactement comme pour un
  // destinataire (consentement, géolocalisation, détection des captures, journal chaîné, carte, rapports), sans
  // filigrane, via un accès personnel au document (kind « owner ») que seul le propriétaire connecté peut ouvrir :
  // le lien seul ne donne accès à rien. Téléchargement et impression lui restent permis, et sont journalisés.
  r.post('/api/files/:id/open', (ctx) => {
    if (!ctx.user) throw unauthorized();
    const user = ctx.user;
    const file = getEntity('TrackedFile', ctx.params.id); if (!file) throw notFound();
    if (file.created_by_id !== user.id) throw forbidden('Seul le propriétaire du document peut l\'ouvrir depuis son espace.');
    if (!file.file_url) throw badRequest('Ce document n\'a pas de contenu enregistré.');
    const email = String(user.email || '').trim().toLowerCase();
    const config = {
      owner_user_id: user.id, collaborator_user_id: null, collaborator_name: null,
      recipient_name: user.full_name || '', recipient_email: email, require_email: false,
      file_url: file.file_url, file_type: file.file_type, display_name: file.display_name, original_name: file.original_name,
      // Le propriétaire lit son propre document tel quel : ni filigrane, ni empreinte sur ses copies
      watermark: false, watermark_text: '',
      block_screenshot: true, block_copy: true, block_devtools: true, block_download: false, block_print: false,
      allow_request: false, geo_lock: false, geo_pin: null, max_views: 0,
      stego_combination: false, steg_sequence: '', fingerprint_sequence: [],
    };
    const existing = selectEntities('ProtectedLink', { file_id: file.id, kind: 'owner' })
      .find((l) => !l.is_revoked && l.config?.owner_user_id === user.id);
    const link = existing
      ? updateEntity('ProtectedLink', existing.id, { config: { ...existing.config, ...config } })
      : insertEntity('ProtectedLink', {
        kind: 'owner', file_id: file.id, access_token: randomToken(24), config,
        is_revoked: false, revocation_message: '', view_count: 0, expires_at: null,
        code_required: false, code_max_uses: 1, code_ttl_minutes: 0,
        authorized_viewer_ids: [], authorized_approver_ids: [user.id],
      }, user);
    return { token: link.access_token, path: `/v/${link.access_token}` };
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
