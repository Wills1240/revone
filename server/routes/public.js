// Lecteur sécurisé (public) : toute la logique de contrôle d'accès est ici, côté serveur.
// Le navigateur ne reçoit jamais : l'URL du fichier avant déverrouillage, les codes, ni l'identité du destinataire.
import { db, getEntity, updateEntity, selectEntities, insertEntity, nowIso, tx } from '../db.js';
import { HttpError, badRequest, notFound } from '../http.js';
import { rateLimit, signToken, verifyToken, safeEqual } from '../security.js';
import { recordEvent, resolveGeo, createAlert, shouldAlert, geoLabel } from '../events.js';
import { codeHash } from './links.js';
import { getUpload, streamUpload } from './files.js';

const lc = (s) => String(s || '').trim().toLowerCase();
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const HIDDEN_CFG = ['file_url', 'owner_user_id', 'collaborator_user_id', 'collaborator_name', 'recipient_email', 'recipient_name', 'recipient_first_name', 'recipient_last_name', 'steg_sequence', 'fingerprint_sequence', 'geo_pin'];
const CLIENT_EVENTS = {
  print_attempt: ['warning', 'Tentative d\'impression restreinte'], copy_attempt: ['warning', 'Tentative de copie restreinte'],
  download_attempt: ['warning', 'Téléchargement restreint'], screenshot_attempt: ['warning', 'Capture d\'écran détectée et journalisée'],
  devtools_open: ['warning', 'Outils développeur ouverts'],   download: ['info', 'Document téléchargé (autorisé)'], print: ['info', 'Document imprimé (autorisé)'], screenshot: ['info', 'Capture autorisée'],
};
// Événements purement informatifs : jamais journalisés ni signalés (changer de fenêtre n'est pas une infraction)
const IGNORED_EVENTS = new Set(['visibility_hidden']);
// Anti-doublon d'UN SEUL geste (ex. touche enfoncée puis relâchée, double envoi) : 1,2 s. Deux tentatives distinctes
// sont toujours enregistrées et signalées immédiatement.
const DEDUPE_MS = { print_attempt: 1200, copy_attempt: 1200, download_attempt: 1200, screenshot_attempt: 1200, devtools_open: 2000 };
const REQUEST_TYPES = ['access', 'download', 'print', 'screenshot'];
const REQUEST_LABELS = { access: 'accès', download: 'téléchargement', print: 'impression', screenshot: 'capture d\'écran' };

function findLink(token) {
  const row = db.prepare("SELECT id FROM entities WHERE entity='ProtectedLink' AND json_extract(data,'$.access_token') = ?").get(String(token));
  return row ? getEntity('ProtectedLink', row.id) : null;
}
// Vérifie l'état d'un lien ; lève une erreur 404/410 exploitable par le client.
function assertLinkUsable(link, { forView = false } = {}) {
  if (!link) throw new HttpError(404, 'Ce lien n\'existe pas ou a été supprimé.', 'not_found', { status: 'not_found' });
  if (link.is_revoked) throw new HttpError(410, link.revocation_message || 'Ce lien a été révoqué par son propriétaire.', 'revoked', { status: 'revoked' });
  if (link.expires_at && new Date(link.expires_at) < new Date()) throw new HttpError(410, 'La période de validité est dépassée.', 'expired', { status: 'expired' });
  const max = Number(link.config?.max_views) || 0;
  if (forView && max > 0 && (link.view_count || 0) >= max) throw new HttpError(410, 'Nombre maximum de consultations atteint.', 'limit_reached', { status: 'limit_reached' });
}
const publicConfig = (cfg = {}) => Object.fromEntries(Object.entries(cfg).filter(([k]) => !HIDDEN_CFG.includes(k)));
const needsEmail = (link) => link.config?.require_email !== false && !!link.config?.recipient_email;
const needsCode = (link) => link.code_required !== false;

function viewerFromToken(link, vt) {
  const p = verifyToken(vt, 'viewer');
  if (!p || p.lid !== link.id) throw new HttpError(401, 'Session de lecture expirée. Rechargez la page.', 'session_expired');
  return p;
}
function createAccessRequest(link, { email, name, message, type }) {
  const key = `areq:${link.id}:${lc(email)}:${type}`;
  const limit = rateLimit(key, 5, 3600_000);
  if (!limit.ok) throw new HttpError(429, 'Demande déjà transmise récemment. Patientez avant de réessayer.', 'rate_limited');
  const owner = link.config?.owner_user_id || link.created_by_id || null;
  const req = insertEntity('AccessRequest', {
    link_id: link.id, owner_id: owner, authorized_approver_ids: link.authorized_approver_ids || [],
    requester_email: lc(email) || 'non renseigné', requester_name: String(name || 'Lecteur').slice(0, 160),
    message: String(message || '').slice(0, 1000), request_type: type, status: 'pending',
  }, null);
  createAlert(link, {
    type: 'access_request', severity: 'info',
    title: type === 'access' ? 'Nouvelle demande d\'accès' : `Demande d'autorisation : ${REQUEST_LABELS[type]}`,
    message: `${name || 'Lecteur'} (${email || '?'})${message ? ` — ${String(message).slice(0, 300)}` : ''}`,
  });
  return req;
}

// Vérifie un code (portée access|action). Retourne l'enregistrement consommé ou null.
function consumeCode(link, plain, { email, scope, actionType }) {
  const h = codeHash(link.id, plain);
  return tx(() => {
    const now = new Date();
    for (const c of selectEntities('AccessCode', { link_id: link.id })) {
      if ((c.scope || 'access') !== scope) continue;
      if (scope === 'action' && c.action_type !== actionType) continue;
      if (c.status !== 'active') continue;
      if (c.expires_at && new Date(c.expires_at) < now) { updateEntity('AccessCode', c.id, { status: 'expired' }); continue; }
      if ((c.used_count || 0) >= (c.max_uses || 1)) continue;
      if (c.recipient_email && c.recipient_email !== 'non renseigné' && email && lc(c.recipient_email) !== lc(email)) continue;
      if (!safeEqual(c.code_hash, h)) continue;
      const used = (c.used_count || 0) + 1;
      return updateEntity('AccessCode', c.id, { used_count: used, last_used_at: nowIso(), status: used >= c.max_uses ? 'consumed' : 'active' });
    }
    return null;
  });
}

export function registerPublicRoutes(r) {
  // Informations minimales pour afficher la bonne étape (aucun secret)
  r.get('/api/public/links/:token', (ctx) => {
    if (!rateLimit(`pl:${ctx.ip}`, 120, 60_000).ok) throw new HttpError(429, 'Trop de requêtes.', 'rate_limited');
    const link = findLink(ctx.params.token);
    assertLinkUsable(link, { forView: true });
    return {
      link_id: link.id, requires_email: needsEmail(link), requires_code: needsCode(link),
      config: publicConfig(link.config),
      file: { display_name: link.config?.display_name || 'Document', original_name: link.config?.original_name || link.config?.display_name || 'Document', file_type: link.config?.file_type || '' },
    };
  });

  // Personne non reconnue : on SIGNALE la tentative au propriétaire (alerte), mais on ne crée AUCUNE demande d'accès.
  // Une demande n'existe que si la personne la formule elle-même (voir /request).
  function reportUnknownVisitor(link, { email, name, ip, geo, reason }) {
    const key = `unk:${link.id}:${lc(email) || ip}`;
    const alert = shouldAlert(key, 10 * 60_000)
      ? { type: 'unauthorized_attempt', severity: 'warning', title: 'Tentative d\'accès par une personne non reconnue', message: `${name ? `${name} — ` : ''}${email || 'e-mail non renseigné'} — ${reason}${geoLabel(geo) ? ` · ${geoLabel(geo)}` : ''}` }
      : null;
    recordEvent({ link, event_type: 'unauthorized_attempt', blocked: true, geo, alert });
  }

  // Étape e-mail : le destinataire attendu est comparé côté serveur
  r.post('/api/public/links/:token/identify', (ctx) => {
    const link = findLink(ctx.params.token); assertLinkUsable(link, { forView: true });
    const email = lc(ctx.body.email); const name = [ctx.body.first_name, ctx.body.last_name].filter(Boolean).join(' ').trim();
    if (!EMAIL_RE.test(email)) throw badRequest('Adresse e-mail invalide.');
    if (needsEmail(link) && lc(link.config.recipient_email) !== email) {
      reportUnknownVisitor(link, { email, name, ip: ctx.ip, geo: resolveGeo(ctx.req, ctx.body.geo || {}), reason: 'adresse e-mail différente du destinataire prévu' });
      return { next: 'request' }; // le lecteur peut ensuite choisir de demander l'accès
    }
    return { next: needsCode(link) ? 'code' : 'view' };
  });

  // Demande d'accès (ou d'autorisation d'action) saisie par le lecteur
  r.post('/api/public/links/:token/request', (ctx) => {
    const link = findLink(ctx.params.token); assertLinkUsable(link);
    const type = REQUEST_TYPES.includes(ctx.body.type) ? ctx.body.type : 'access';
    if (type !== 'access') {
      viewerFromToken(link, ctx.body.viewer_token);
      if (link.config?.allow_request === false) throw new HttpError(403, 'Les demandes d\'autorisation sont désactivées par le propriétaire.', 'requests_disabled');
    }
    const email = lc(ctx.body.email);
    if (type === 'access' && !EMAIL_RE.test(email)) throw badRequest('Adresse e-mail invalide.');
    const name = [ctx.body.first_name, ctx.body.last_name].filter(Boolean).join(' ').trim() || String(ctx.body.name || 'Lecteur');
    const message = type === 'access' ? ctx.body.message : `DEMANDE : ${REQUEST_LABELS[type]} — ${ctx.body.message || 'sans motif'}`;
    createAccessRequest(link, { email, name, type, message });
    return { ok: true };
  });

  // Déverrouillage : e-mail + code vérifiés, compteur de vues, journal, géoverrouillage
  r.post('/api/public/links/:token/unlock', (ctx) => {
    const token = ctx.params.token;
    let link = findLink(token); assertLinkUsable(link, { forView: true });
    const b = ctx.body; const email = lc(b.email);
    const name = [b.first_name, b.last_name].filter(Boolean).join(' ').trim();
    const geo = resolveGeo(ctx.req, b.geo || {});
    const device_fp = b.device_fp && typeof b.device_fp === 'object' ? JSON.parse(JSON.stringify(b.device_fp).slice(0, 4000)) : null;

    if (needsEmail(link)) {
      if (!EMAIL_RE.test(email)) throw badRequest('Adresse e-mail requise.');
      if (lc(link.config.recipient_email) !== email) {
        reportUnknownVisitor(link, { email, name, ip: ctx.ip, geo, reason: 'adresse e-mail non autorisée' });
        throw new HttpError(403, 'Adresse e-mail non autorisée pour ce lien.', 'email_mismatch');
      }
    }
    if (needsCode(link)) {
      const rl = rateLimit(`code:${link.id}:${ctx.ip}`, 6, 15 * 60_000);
      if (!rl.ok) throw new HttpError(429, `Trop d'essais. Réessayez dans ${Math.ceil(rl.retryAfter / 60)} min.`, 'rate_limited');
      const rec = String(b.code || '').trim() ? consumeCode(link, b.code, { email, scope: 'access' }) : null;
      if (!rec) {
        const alert = shouldAlert(`code:${link.id}:${email || ctx.ip}`, 5 * 60_000)
          ? { type: 'code_invalid', severity: 'warning', title: 'Code d\'accès incorrect saisi', message: `${name || 'Lecteur'}${email ? ` (${email})` : ''} a saisi un code incorrect — ce n'est pas une demande d'accès${geoLabel(geo) ? ` · ${geoLabel(geo)}` : ''}` }
          : null;
        recordEvent({ link, event_type: 'code_invalid', blocked: true, geo, device_fp, alert });
        throw new HttpError(401, 'Le code saisi est incorrect, expiré ou déjà utilisé.', 'invalid_code');
      }
    }
    // Verrouillage géographique : le pays de la première consultation est épinglé
    if (link.config?.geo_lock) {
      const pin = link.config.geo_pin;
      const here = (geo.country_code || geo.country || '').toUpperCase();
      if (!pin && here) link = updateEntity('ProtectedLink', link.id, { config: { ...link.config, geo_pin: here } });
      else if (pin && here && pin !== here) {
        recordEvent({ link, event_type: 'geo_violation', blocked: true, geo, device_fp, alert: { type: 'geo_violation', severity: 'critical', title: 'Accès refusé — pays inattendu', message: `Consultation depuis ${here} alors que le lien est verrouillé sur ${pin}.` } });
        throw new HttpError(403, 'Ce document n\'est pas accessible depuis votre localisation.', 'geo_locked');
      }
    }
    // Incrément atomique du compteur de consultations
    const ok = tx(() => {
      const fresh = getEntity('ProtectedLink', link.id);
      const max = Number(fresh.config?.max_views) || 0;
      if (max > 0 && (fresh.view_count || 0) >= max) return false;
      link = updateEntity('ProtectedLink', fresh.id, { view_count: (fresh.view_count || 0) + 1 });
      return true;
    });
    if (!ok) throw new HttpError(410, 'Nombre maximum de consultations atteint.', 'limit_reached', { status: 'limit_reached' });

    const label = name || email || 'Lecteur anonyme';
    const dev = device_fp?.device || device_fp?.userAgent || '';
    recordEvent({
      link, event_type: 'view', geo, device_fp,
      alert: { type: 'view', severity: 'info', title: 'Document consulté', message: `${label}${name && email ? ` (${email})` : ''}${dev ? ` — ${dev}` : ''}${device_fp?.browser ? ` · ${device_fp.browser}` : ''}${geoLabel(geo) ? ` · ${geoLabel(geo)}` : ''}` },
    });
    const vt = signToken({ kind: 'viewer', lid: link.id, em: email, nm: name }, 6 * 3600);
    return {
      viewer_token: vt,
      file_url: `/api/public/links/${token}/file?vt=${encodeURIComponent(vt)}`,
      steg_sequence: link.config?.steg_sequence || '',
      expires_in: 6 * 3600,
    };
  });

  // Événements client (tentatives bloquées, actions autorisées) — horodatés et chaînés par le serveur
  r.post('/api/public/links/:token/event', (ctx) => {
    const link = findLink(ctx.params.token); assertLinkUsable(link);
    const v = viewerFromToken(link, ctx.body.viewer_token);
    if (!rateLimit(`ev:${v.lid}:${ctx.ip}`, 120, 60_000).ok) throw new HttpError(429, 'Trop d\'événements.', 'rate_limited');
    if (IGNORED_EVENTS.has(ctx.body.event_type)) return { ok: true, ignored: true };
    const def = CLIENT_EVENTS[ctx.body.event_type]; if (!def) throw badRequest('Type d\'événement inconnu.');
    const win = DEDUPE_MS[ctx.body.event_type];
    if (win && !shouldAlert(`ev:${link.id}:${v.em || ctx.ip}:${ctx.body.event_type}`, win)) return { ok: true, deduped: true };
    const geo = resolveGeo(ctx.req, ctx.body.geo || {});
    const who = `${v.nm || 'Lecteur anonyme'}${v.em ? ` (${v.em})` : ''}${geoLabel(geo) ? ` · ${geoLabel(geo)}` : ''}`;
    const blocked = ctx.body.event_type.endsWith('_attempt') || ctx.body.event_type === 'devtools_open';
    recordEvent({ link, event_type: ctx.body.event_type, blocked, geo, alert: { type: ctx.body.event_type, severity: def[0], title: def[1], message: who } });
    return { ok: true };
  });

  // Autorisation d'une action restreinte avec le code reçu après approbation
  r.post('/api/public/links/:token/authorize', (ctx) => {
    const link = findLink(ctx.params.token); assertLinkUsable(link);
    const v = viewerFromToken(link, ctx.body.viewer_token);
    const action = String(ctx.body.action || '');
    if (!['download', 'print', 'screenshot'].includes(action)) throw badRequest('Action inconnue.');
    const rl = rateLimit(`auth:${v.lid}:${ctx.ip}`, 6, 15 * 60_000);
    if (!rl.ok) throw new HttpError(429, 'Trop d\'essais. Réessayez plus tard.', 'rate_limited');
    const rec = consumeCode(link, ctx.body.code || '', { email: v.em, scope: 'action', actionType: action });
    if (!rec) throw new HttpError(401, 'Code invalide, expiré ou déjà utilisé pour cette action.', 'invalid_code');
    recordEvent({ link, event_type: `${action}_authorized`, geo: resolveGeo(ctx.req, ctx.body.geo || {}), alert: { type: `${action}_authorized`, severity: 'info', title: `Action autorisée : ${REQUEST_LABELS[action]}`, message: `${v.nm || ''} ${v.em ? `(${v.em})` : ''}`.trim() } });
    return { ok: true, action };
  });

  // Flux du fichier : uniquement avec une session de lecture valide
  r.get('/api/public/links/:token/file', (ctx, res) => {
    const link = findLink(ctx.params.token); assertLinkUsable(link);
    viewerFromToken(link, ctx.query.vt);
    const m = /^\/api\/files\/([a-f0-9]{24})$/.exec(link.config?.file_url || '');
    const up = m && getUpload(m[1]); if (!up) throw notFound('Fichier introuvable.');
    streamUpload(ctx.req, res, up, { inline: true, name: link.config?.original_name });
    return 'raw';
  });
}
