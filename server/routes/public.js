// Lecteur sécurisé (public) : toute la logique de contrôle d'accès est ici, côté serveur.
// Le navigateur ne reçoit jamais : l'URL du fichier avant déverrouillage, les codes, ni l'identité du destinataire.
//
// Session de lecture : créée au déverrouillage, enregistrée en base, liée à l'appareil (empreinte du navigateur) et
// à l'adresse IP, de courte durée (renouvelée tant que la page est ouverte, dans une limite absolue) et révocable par
// le propriétaire. Le fichier est servi via un cookie HttpOnly limité au chemin du lien : aucun jeton dans les URL.
import {
  getEntity, updateEntity, selectEntities, insertEntity, nowIso, tx, findLinkByToken, userById, findEntity,
  createViewerSession, getViewerSession, touchViewerSession, getUpload,
} from '../db/index.js';
import { HttpError, badRequest, notFound, parseCookies, serializeCookie, appendCookie } from '../http.js';
import { signToken, verifyToken, safeEqual, sha256, newId } from '../security.js';
import { rateLimit, limited } from '../limits.js';
import { recordEvent, resolveGeo, createAlert, shouldAlert, geoLabel } from '../events.js';
import { enrichGeo } from '../geocode.js';
import { codeHash } from './links.js';
import { streamUpload } from './files.js';
import { config } from '../config.js';
import { sendMail, firstViewMail } from '../mailer.js';
import { notifyAccessRequest } from '../mail/notify.js';
import { log } from '../logger.js';

const lc = (s) => String(s || '').trim().toLowerCase();
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const HIDDEN_CFG = ['file_url', 'owner_user_id', 'collaborator_user_id', 'collaborator_name', 'recipient_email', 'recipient_name', 'recipient_first_name', 'recipient_last_name', 'steg_sequence', 'fingerprint_sequence', 'geo_pin'];
const CLIENT_EVENTS = {
  print_attempt: ['warning', 'Tentative d\'impression restreinte'], copy_attempt: ['warning', 'Tentative de copie restreinte'],
  download_attempt: ['warning', 'Téléchargement restreint'], screenshot_attempt: ['warning', 'Capture d\'écran détectée et journalisée'],
  devtools_open: ['warning', 'Outils développeur ouverts'], context_menu_attempt: ['warning', 'Clic droit bloqué'], drag_attempt: ['warning', 'Glisser-déposer bloqué'], download: ['info', 'Document téléchargé (autorisé)'], print: ['info', 'Document imprimé (autorisé)'], screenshot: ['info', 'Capture autorisée'],
};
// Événements purement informatifs : jamais journalisés ni signalés (changer de fenêtre n'est pas une infraction)
const IGNORED_EVENTS = new Set(['visibility_hidden']);
// Anti-doublon d'UN SEUL geste (touche enfoncée puis relâchée, double envoi) : 1,2 s.
const DEDUPE_MS = { print_attempt: 1200, copy_attempt: 1200, download_attempt: 1200, screenshot_attempt: 1200, devtools_open: 2000, context_menu_attempt: 10_000, drag_attempt: 10_000 };
const REQUEST_TYPES = ['access', 'download', 'print', 'screenshot'];
const REQUEST_LABELS = { access: 'accès', download: 'téléchargement', print: 'impression', screenshot: 'capture d\'écran' };
const VIEWER_COOKIE = 'rv_viewer';
const DENIED_MESSAGE = 'Accès refusé : l\'adresse e-mail ou le code ne correspond pas, ou le code a expiré.';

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
const uaHash = (req) => sha256(`ua:${String(req.headers['user-agent'] || '').slice(0, 512)}`);
const cookiePath = (token) => `/api/public/links/${encodeURIComponent(token)}`;

function loadLink(ctx, opts) {
  const link = findLinkByToken(ctx.params.token);
  assertLinkUsable(link, opts);
  return link;
}

// Accès personnel du propriétaire : seul le propriétaire, connecté à son compte, peut l'ouvrir (le lien seul ne suffit pas)
const isOwnerAccess = (link) => link?.kind === 'owner';
function assertOwnerAccess(ctx, link) {
  if (!isOwnerAccess(link)) return;
  if (!ctx.user || ctx.user.id !== link.config?.owner_user_id) {
    throw new HttpError(403, 'Cet accès est personnel : il est réservé au propriétaire du document, connecté à son compte REVONE.', 'owner_only');
  }
}

// Lieu précis arrivé après l'enregistrement (géocodage plus lent que l'ouverture) : ajouté au journal, sans alerte
function lateFix(link, s, fix) {
  if (!fix?.late) return;
  fix.late.then((g) => { if (g) recordEvent({ link, event_type: 'location_update', geo: g, session_id: s.id, consent_version: s.consent_version, alert: null, notice: null }); }).catch(() => {});
}

// Accès refusé hors du formulaire (lien fermé, session détournée) : journalisé et signalé, une fois par minute et par origine
function reportRefusal(ctx, link, { event = 'access_denied', title, reason, ownerToo = false }) {
  if (!shouldAlert(`refus:${link.id}:${ctx.ip}:${title}`, 60_000)) return;
  const geo = resolveGeo(ctx.req, ctx.body?.geo);
  recordEvent({ link, event_type: event, blocked: true, geo, ownerToo, alert: { type: event, severity: 'warning', title, message: reason, device: String(ctx.req.headers['user-agent'] || '').slice(0, 200) } });
}
const CLOSED_LINK = { revoked: 'Ouverture d\'un lien révoqué', expired: 'Ouverture d\'un lien expiré', limit_reached: 'Ouverture au delà du nombre de consultations' };

// Sessions de lecture
function issueViewerSession(ctx, link, { email, name, device, consentVersion }) {
  const now = Date.now();
  const ttl = config.viewerSessionMinutes * 60_000;
  const s = createViewerSession({
    id: newId(), link_id: link.id, email: email || null, name: name || null, ip: ctx.ip, ua_hash: uaHash(ctx.req),
    device: device ? String(device).slice(0, 200) : null, consent_version: consentVersion || null,
    created_at: now, last_seen_at: now, expires_at: now + ttl,
  });
  return s;
}
function sessionToken(link, s) {
  return signToken({ kind: 'viewer', sid: s.id, lid: link.id }, Math.max(1, Math.floor((s.expires_at - Date.now()) / 1000)));
}
function setViewerCookie(ctx, token, link, maxAgeSec) {
  appendCookie(ctx.res, serializeCookie(VIEWER_COOKIE, token, { path: cookiePath(ctx.params.token), maxAge: maxAgeSec, sameSite: 'Strict' }));
}
// Résout la session à partir du jeton (corps ou en-tête) ou, pour la lecture du fichier uniquement, du cookie.
function viewerSession(ctx, link, { allowCookie = false } = {}) {
  let token = ctx.body?.viewer_token || ctx.req.headers['x-viewer-token'];
  if (!token && allowCookie) token = parseCookies(ctx.req.headers.cookie)[VIEWER_COOKIE];
  const expired = () => new HttpError(401, 'Session de lecture expirée. Rechargez la page pour vous identifier à nouveau.', 'session_expired');
  const p = verifyToken(token, 'viewer');
  if (!p || p.lid !== link.id || !p.sid) throw expired();
  const s = getViewerSession(p.sid);
  const now = Date.now();
  if (!s || s.link_id !== link.id || s.revoked_at || s.expires_at <= now) {
    if (s?.revoked_at) throw new HttpError(401, 'Votre session de lecture a été fermée par le propriétaire du document.', 'session_revoked');
    throw expired();
  }
  const who = `${s.name || 'Lecteur anonyme'}${s.email ? ` (${s.email})` : ''}`;
  if (s.ua_hash !== uaHash(ctx.req)) {
    reportRefusal(ctx, link, { event: 'unauthorized_attempt', title: 'Session de lecture utilisée sur un autre appareil', reason: `La session de ${who} a été présentée par un autre navigateur.` });
    throw new HttpError(401, 'Session de lecture liée à un autre appareil.', 'session_device_mismatch');
  }
  if (config.viewerBindIp && s.ip !== ctx.ip) {
    reportRefusal(ctx, link, { event: 'unauthorized_attempt', title: 'Session de lecture utilisée depuis un autre réseau', reason: `La session de ${who} a été présentée depuis une autre adresse.` });
    throw new HttpError(401, 'Session de lecture liée à un autre réseau. Rechargez la page pour vous identifier à nouveau.', 'session_network_mismatch');
  }
  if (now - s.last_seen_at > 60_000) touchViewerSession(s.id, { lastSeenAt: now });
  return s;
}

function createAccessRequest(link, { email, name, message, type, geo }) {
  const key = `areq:${link.id}:${lc(email)}:${type}`;
  if (!rateLimit(key, 5, 3600_000).ok) throw new HttpError(429, 'Demande déjà transmise récemment. Patientez avant de réessayer.', 'rate_limited');
  const owner = link.config?.owner_user_id || link.created_by_id || null;
  const req = insertEntity('AccessRequest', {
    link_id: link.id, owner_id: owner, authorized_approver_ids: link.authorized_approver_ids || [],
    requester_email: lc(email) || 'non renseigné', requester_name: String(name || 'Lecteur').slice(0, 160),
    message: String(message || '').slice(0, 1000), request_type: type, status: 'pending',
  }, null);
  notifyAccessRequest(link, { requester: req.requester_name, email: req.requester_email, kind: type === 'access' ? 'Accès au document' : REQUEST_LABELS[type], message: req.message, place: geoLabel(geo), geo });
  createAlert(link, {
    type: 'access_request', severity: 'info',
    title: type === 'access' ? 'Nouvelle demande d\'accès' : `Demande d'autorisation : ${REQUEST_LABELS[type]}`,
    message: `${name || 'Lecteur'} (${email || '?'})${message ? ` : ${String(message).slice(0, 300)}` : ''}`,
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

// Personne non reconnue : on SIGNALE la tentative au propriétaire (alerte), sans rien révéler au visiteur
// et sans créer de demande d'accès (une demande n'existe que si la personne la formule elle-même).
function reportUnknownVisitor(link, { email, name, ip, geo, reason }) {
  const key = `unk:${link.id}:${lc(email) || ip}`;
  const found = { type: 'unauthorized_attempt', severity: 'warning', title: 'Tentative d\'accès par une personne non reconnue', message: `${name ? `${name}, ` : ''}${email || 'e-mail non renseigné'} : ${reason}${geoLabel(geo) ? `, ${geoLabel(geo)}` : ''}` };
  const alert = shouldAlert(key, 10 * 60_000) ? found : null;
  const notice = shouldAlert(`mail:${key}`, 60_000) ? found : null;
  recordEvent({ link, event_type: 'unauthorized_attempt', blocked: true, geo, alert, notice });
}

// Empreinte d'appareil déclarée par le navigateur : liste blanche de champs, longueurs bornées.
const DEVICE_FIELDS = ['userAgent', 'device', 'brand', 'model', 'os', 'deviceType', 'browser', 'screen', 'language', 'timezone', 'platform'];
function safeDevice(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) return null;
  const out = {};
  for (const k of DEVICE_FIELDS) if (d[k] !== undefined && d[k] !== null && d[k] !== '') out[k] = String(d[k]).slice(0, k === 'userAgent' ? 400 : 120);
  return Object.keys(out).length ? out : null;
}

// E-mail de première consultation au propriétaire (si activé dans son profil)
async function notifyFirstView(link, { label, geo, device }) {
  try {
    const ownerId = link.config?.owner_user_id || link.created_by_id;
    const owner = ownerId && userById(ownerId);
    if (!owner) return;
    const profile = findEntity('Profile', { created_by_id: owner.id });
    if (profile && profile.notify_first_view === false) return;
    await sendMail({
      to: owner.email,
      ...firstViewMail({ fileName: link.config?.display_name || 'Document', viewer: label, place: geoLabel(geo), geo, device, at: nowIso(), url: `${config.appUrl}/history` }),
    });
  } catch (e) { log.warn('mail.first_view_failed', { link: link.id, error: e.message }); }
}

export function registerPublicRoutes(r) {
  // Informations minimales pour afficher la bonne étape (aucun secret)
  r.get('/api/public/links/:token', (ctx) => {
    limited(`pl:${ctx.ip}`, 120, 60_000, 'Trop de requêtes.');
    const link = findLinkByToken(ctx.params.token);
    try {
      assertLinkUsable(link, { forView: true });
      assertOwnerAccess(ctx, link);
    } catch (err) {
      if (link && CLOSED_LINK[err.code]) reportRefusal(ctx, link, { title: CLOSED_LINK[err.code], reason: 'Quelqu\'un a tenté d\'ouvrir ce document alors que le lien ne le permet plus.' });
      else if (link && err.code === 'owner_only') reportRefusal(ctx, link, { title: 'Ouverture de votre accès personnel par un tiers', reason: 'Quelqu\'un a tenté d\'utiliser votre lien personnel sans être connecté à votre compte.', ownerToo: true });
      throw err;
    }
    return {
      link_id: link.id, requires_email: needsEmail(link), requires_code: needsCode(link), owner_access: isOwnerAccess(link),
      consent_version: config.geoConsentVersion,
      config: publicConfig(link.config),
      file: { display_name: link.config?.display_name || 'Document', original_name: link.config?.original_name || link.config?.display_name || 'Document', file_type: link.config?.file_type || '' },
    };
  });

  // Étape « identité » : la réponse est IDENTIQUE que l'adresse soit attendue ou non (aucune fuite d'information).
  // Une adresse inattendue est signalée silencieusement au propriétaire ; le refus est prononcé au déverrouillage.
  r.post('/api/public/links/:token/identify', (ctx) => {
    limited(`idf:${ctx.ip}`, 30, 15 * 60_000);
    const link = loadLink(ctx, { forView: true });
    assertOwnerAccess(ctx, link);
    limited(`idfl:${link.id}`, 200, 3600_000);
    const email = lc(ctx.body.email); const name = [ctx.body.first_name, ctx.body.last_name].filter(Boolean).join(' ').trim().slice(0, 160);
    if (!EMAIL_RE.test(email) || email.length > 200) throw badRequest('Adresse e-mail invalide.');
    if (needsEmail(link) && lc(link.config.recipient_email) !== email) {
      reportUnknownVisitor(link, { email, name, ip: ctx.ip, geo: resolveGeo(ctx.req, ctx.body.geo), reason: 'adresse e-mail différente du destinataire prévu' });
    }
    return { next: needsCode(link) ? 'code' : 'view' };
  });

  // Demande d'accès (ou d'autorisation d'action) saisie par le lecteur
  r.post('/api/public/links/:token/request', (ctx) => {
    limited(`req:${ctx.ip}`, 20, 3600_000);
    const link = loadLink(ctx);
    assertOwnerAccess(ctx, link);
    const type = REQUEST_TYPES.includes(ctx.body.type) ? ctx.body.type : 'access';
    let email = lc(ctx.body.email);
    if (type !== 'access') {
      const s = viewerSession(ctx, link);
      if (link.config?.allow_request === false) throw new HttpError(403, 'Les demandes d\'autorisation sont désactivées par le propriétaire.', 'requests_disabled');
      email = s.email || email;
    }
    if (type === 'access' && (!EMAIL_RE.test(email) || email.length > 200)) throw badRequest('Adresse e-mail invalide.');
    const name = [ctx.body.first_name, ctx.body.last_name].filter(Boolean).join(' ').trim() || String(ctx.body.name || 'Lecteur');
    const message = type === 'access' ? ctx.body.message : `DEMANDE : ${REQUEST_LABELS[type]}. ${ctx.body.message || 'Sans motif.'}`;
    createAccessRequest(link, { email, name: name.slice(0, 160), type, message, geo: resolveGeo(ctx.req, ctx.body.geo) });
    return { ok: true };
  });

  // Déverrouillage : consentement, e-mail et code vérifiés, compteur de vues, journal, géoverrouillage, session de lecture
  r.post('/api/public/links/:token/unlock', async (ctx) => {
    limited(`unl:${ctx.ip}`, 40, 15 * 60_000);
    let link = loadLink(ctx, { forView: true });
    assertOwnerAccess(ctx, link);
    const ownerAccess = isOwnerAccess(link);
    const b = ctx.body;
    // Accès personnel : l'identité est celle du compte du propriétaire, jamais une saisie
    const email = ownerAccess ? lc(link.config?.recipient_email) : lc(b.email);
    const name = ownerAccess ? String(link.config?.recipient_name || '').slice(0, 160) : [b.first_name, b.last_name].filter(Boolean).join(' ').trim().slice(0, 160);
    if (b.consent_version !== config.geoConsentVersion) {
      throw new HttpError(428, 'Votre accord sur la journalisation de la consultation est requis pour ouvrir ce document.', 'consent_required', { consent_version: config.geoConsentVersion });
    }
    const placed = await enrichGeo(resolveGeo(ctx.req, b.geo), 1500);
    const geo = placed.geo;
    const device_fp = safeDevice(b.device_fp);
    const deny = () => new HttpError(401, DENIED_MESSAGE, 'access_denied');

    if (needsCode(link)) {
      const rl = rateLimit(`code:${link.id}:${ctx.ip}`, 6, 15 * 60_000);
      if (!rl.ok) {
        if (shouldAlert(`blocage:${link.id}:${ctx.ip}`, 15 * 60_000)) recordEvent({ link, event_type: 'code_invalid', blocked: true, geo, device_fp, alert: { type: 'code_invalid', severity: 'critical', title: 'Essais de code répétés, accès bloqué', message: `${name || 'Lecteur'}${email ? ` (${email})` : ''} insiste après plusieurs codes incorrects.` } });
        throw new HttpError(429, `Trop d'essais. Réessayez dans ${Math.ceil(rl.retryAfter / 60)} min.`, 'rate_limited', { retryAfter: rl.retryAfter });
      }
    }
    if (needsEmail(link) && (!EMAIL_RE.test(email) || lc(link.config.recipient_email) !== email)) {
      reportUnknownVisitor(link, { email, name, ip: ctx.ip, geo, reason: 'adresse e-mail non autorisée' });
      throw deny();
    }
    if (needsCode(link)) {
      const rec = String(b.code || '').trim() ? consumeCode(link, b.code, { email, scope: 'access' }) : null;
      if (!rec) {
        const notice = { type: 'code_invalid', severity: 'warning', title: 'Code d\'accès incorrect saisi', message: `${name || 'Lecteur'}${email ? ` (${email})` : ''} a saisi un code incorrect. Ce n'est pas une demande d'accès.${geoLabel(geo) ? ` ${geoLabel(geo)}` : ''}` };
        const alert = shouldAlert(`code:${link.id}:${email || ctx.ip}`, 5 * 60_000) ? notice : null;
        recordEvent({ link, event_type: 'code_invalid', blocked: true, geo, device_fp, alert, notice });
        throw deny();
      }
    }
    // Verrouillage géographique : le pays de la première consultation est épinglé
    if (link.config?.geo_lock) {
      const pin = link.config.geo_pin;
      const here = (geo.country_code || geo.country || '').toUpperCase();
      if (!pin && here) link = updateEntity('ProtectedLink', link.id, { config: { ...link.config, geo_pin: here } });
      else if (pin && here && pin !== here) {
        recordEvent({ link, event_type: 'geo_violation', blocked: true, geo, device_fp, alert: { type: 'geo_violation', severity: 'critical', title: 'Accès refusé : pays inattendu', message: `Consultation depuis ${here} alors que le lien est verrouillé sur ${pin}.` } });
        throw new HttpError(403, 'Ce document n\'est pas accessible depuis votre localisation.', 'geo_locked');
      }
    }
    // Incrément atomique du compteur de consultations
    let firstView = false;
    const ok = tx(() => {
      const fresh = getEntity('ProtectedLink', link.id);
      const max = Number(fresh.config?.max_views) || 0;
      if (max > 0 && (fresh.view_count || 0) >= max) return false;
      firstView = (fresh.view_count || 0) === 0;
      link = updateEntity('ProtectedLink', fresh.id, { view_count: (fresh.view_count || 0) + 1, last_viewed_at: nowIso() });
      return true;
    });
    if (!ok) throw new HttpError(410, 'Nombre maximum de consultations atteint.', 'limit_reached', { status: 'limit_reached' });

    const label = name || email || 'Lecteur anonyme';
    const dev = device_fp?.device || device_fp?.userAgent || '';
    const session = issueViewerSession(ctx, link, { email, name, device: dev, consentVersion: b.consent_version });
    recordEvent({
      link, event_type: 'view', geo, device_fp, session_id: session.id, consent_version: b.consent_version,
      alert: { type: 'view', severity: 'info', title: 'Document consulté', message: `${label}${name && email ? ` (${email})` : ''}${dev ? `, ${dev}` : ''}${device_fp?.browser ? `, ${device_fp.browser}` : ''}${geoLabel(geo) ? `, ${geoLabel(geo)}` : ''}` },
    });
    lateFix(link, session, placed);
    if (firstView && !isOwnerAccess(link)) notifyFirstView(link, { label: `${label}${name && email ? ` (${email})` : ''}`, geo, device: dev });
    const vt = sessionToken(link, session);
    const ttlSec = Math.floor((session.expires_at - Date.now()) / 1000);
    setViewerCookie(ctx, vt, link, ttlSec);
    return {
      viewer_token: vt,
      file_url: `${cookiePath(ctx.params.token)}/file`,
      steg_sequence: link.config?.steg_sequence || '',
      expires_in: ttlSec,
      refresh_in: Math.max(60, Math.floor(ttlSec / 2)),
    };
  });

  // Prolongation de la session tant que la page est ouverte (dans la limite absolue configurée)
  r.post('/api/public/links/:token/session/refresh', (ctx) => {
    const link = loadLink(ctx);
    const s = viewerSession(ctx, link);
    const now = Date.now();
    const hardLimit = s.created_at + config.viewerSessionMaxHours * 3600_000;
    if (now >= hardLimit - 60_000) throw new HttpError(401, 'Durée maximale de lecture atteinte. Rechargez la page pour vous identifier à nouveau.', 'session_expired');
    const expiresAt = Math.min(now + config.viewerSessionMinutes * 60_000, hardLimit);
    touchViewerSession(s.id, { lastSeenAt: now, expiresAt });
    const fresh = getViewerSession(s.id);
    const vt = sessionToken(link, fresh);
    const ttlSec = Math.floor((fresh.expires_at - now) / 1000);
    setViewerCookie(ctx, vt, link, ttlSec);
    return { viewer_token: vt, expires_in: ttlSec, refresh_in: Math.max(60, Math.floor(ttlSec / 2)) };
  });

  // Événements client (tentatives bloquées, actions autorisées) : horodatés et chaînés par le serveur
  r.post('/api/public/links/:token/event', async (ctx) => {
    const link = loadLink(ctx);
    const s = viewerSession(ctx, link);
    if (!rateLimit(`ev:${s.id}`, 120, 60_000).ok) throw new HttpError(429, 'Trop d\'événements.', 'rate_limited');
    if (IGNORED_EVENTS.has(ctx.body.event_type)) return { ok: true, ignored: true };
    // Position précisée après l'ouverture (la localisation n'a pas retardé l'accès) : chaînée au journal, sans alerte
    if (ctx.body.event_type === 'location_update') {
      if (!shouldAlert(`ev:${link.id}:${s.id}:location_update`, 30_000)) return { ok: true, deduped: true };
      const fix = await enrichGeo(resolveGeo(ctx.req, ctx.body.geo), 2500);
      recordEvent({ link, event_type: 'location_update', geo: fix.geo, session_id: s.id, consent_version: s.consent_version, alert: null, notice: null });
      lateFix(link, s, fix);
      return { ok: true };
    }
    const def = Object.prototype.hasOwnProperty.call(CLIENT_EVENTS, ctx.body.event_type) ? CLIENT_EVENTS[ctx.body.event_type] : null;
    if (!def) throw badRequest('Type d\'événement inconnu.');
    const win = DEDUPE_MS[ctx.body.event_type];
    if (win && !shouldAlert(`ev:${link.id}:${s.id}:${ctx.body.event_type}`, win)) return { ok: true, deduped: true };
    const fix = await enrichGeo(resolveGeo(ctx.req, ctx.body.geo), 1200);
    const geo = fix.geo;
    const who = `${s.name || 'Lecteur anonyme'}${s.email ? ` (${s.email})` : ''}${geoLabel(geo) ? `, ${geoLabel(geo)}` : ''}`;
    const blocked = ctx.body.event_type.endsWith('_attempt') || ctx.body.event_type === 'devtools_open';
    recordEvent({ link, event_type: ctx.body.event_type, blocked, geo, session_id: s.id, consent_version: s.consent_version, alert: { type: ctx.body.event_type, severity: def[0], title: def[1], message: who, device: s.device } });
    lateFix(link, s, fix);
    return { ok: true };
  });

  // Autorisation d'une action restreinte avec le code reçu après approbation
  r.post('/api/public/links/:token/authorize', (ctx) => {
    const link = loadLink(ctx);
    const s = viewerSession(ctx, link);
    const action = String(ctx.body.action || '');
    if (!['download', 'print', 'screenshot'].includes(action)) throw badRequest('Action inconnue.');
    const rl = rateLimit(`auth:${s.id}`, 6, 15 * 60_000);
    if (!rl.ok) throw new HttpError(429, 'Trop d\'essais. Réessayez plus tard.', 'rate_limited', { retryAfter: rl.retryAfter });
    const rec = consumeCode(link, ctx.body.code || '', { email: s.email, scope: 'action', actionType: action });
    if (!rec) {
      const geo = resolveGeo(ctx.req, ctx.body.geo);
      recordEvent({ link, event_type: 'code_invalid', blocked: true, geo, session_id: s.id, consent_version: s.consent_version, alert: { type: 'code_invalid', severity: 'warning', title: `Code d'autorisation incorrect : ${REQUEST_LABELS[action]}`, message: `${s.name || 'Lecteur anonyme'}${s.email ? ` (${s.email})` : ''}`, device: s.device } });
      throw new HttpError(401, 'Code invalide, expiré ou déjà utilisé pour cette action.', 'invalid_code');
    }
    recordEvent({ link, event_type: `${action}_authorized`, geo: resolveGeo(ctx.req, ctx.body.geo), session_id: s.id, consent_version: s.consent_version, alert: { type: `${action}_authorized`, severity: 'info', title: `Action autorisée : ${REQUEST_LABELS[action]}`, message: `${s.name || ''} ${s.email ? `(${s.email})` : ''}`.trim() } });
    return { ok: true, action };
  });

  // Flux du fichier : uniquement avec une session de lecture valide (cookie HttpOnly limité à ce lien)
  r.get('/api/public/links/:token/file', async (ctx, res) => {
    const link = loadLink(ctx);
    viewerSession(ctx, link, { allowCookie: true });
    const m = /^\/api\/files\/([a-f0-9]{24})$/.exec(link.config?.file_url || '');
    const up = m && getUpload(m[1]); if (!up) throw notFound('Fichier introuvable.');
    await streamUpload(ctx.req, res, up, { inline: true, name: link.config?.original_name });
    return 'raw';
  });
}
