// @ts-check
// Journal de traçabilité chaîné (SHA-256), calculé CÔTÉ SERVEUR : horodatage et chaînage non falsifiables par le client.
//
// Version 2 de l'empreinte : elle couvre TOUS les champs probants de l'événement (type, horodatage, IP, localisation,
// appareil, session, consentement, blocage), sérialisés en JSON canonique. Modifier un seul de ces champs, ou supprimer
// un événement, rompt la chaîne. Les événements antérieurs (version 1) restent vérifiables avec leur formule d'origine.
import { insertEntity, tx, lastChainEvent, chainEvents } from './db/index.js';
import { sha256, canonicalJson } from './security.js';
import { clientIp, isPrivateIp } from './http.js';
import { alertMeta } from './alertCategory.js';
import { notifyIncident } from './mail/notify.js';
import { config } from './config.js';

export const HASH_VERSION = 3;
export const HASHED_FIELDS = /** @type {const} */ ([
  'link_id', 'file_id', 'event_type', 'chain_seq', 'prev_hash', 'server_timestamp', 'action_blocked',
  'ip_address', 'country', 'country_code', 'city', 'region', 'lat', 'lng', 'geo_source', 'geo_accuracy_m',
  'device_fp', 'session_token', 'consent_version',
]);

/** Version 3 : version 2 + le lieu précis (commune, quartier, rue, code postal, adresse) */
export const HASHED_FIELDS_V3 = /** @type {const} */ ([...HASHED_FIELDS, 'commune', 'neighborhood', 'street', 'postcode', 'address']);

/** Formule historique (version 1) @param {string} prev @param {number} seq @param {string} type @param {string} linkId @param {string} ts */
export function eventHashV1(prev, seq, type, linkId, ts) { return sha256([prev, seq, type, linkId, ts].join('|')); }

/** @param {Record<string, any>} ev */
export function eventHashV2(ev) {
  /** @type {Record<string, unknown>} */
  const picked = {};
  for (const f of HASHED_FIELDS) picked[f] = ev[f] === undefined ? null : ev[f];
  return sha256(`revone-event-v2|${canonicalJson(picked)}`);
}

/** @param {Record<string, any>} ev */
export function eventHashV3(ev) {
  /** @type {Record<string, unknown>} */
  const picked = {};
  for (const f of HASHED_FIELDS_V3) picked[f] = ev[f] === undefined ? null : ev[f];
  return sha256(`revone-event-v3|${canonicalJson(picked)}`);
}

/** @param {Record<string, any>} ev */
export function computeEventHash(ev) {
  if ((ev.hash_v || 1) >= 3) return eventHashV3(ev);
  return (ev.hash_v || 1) >= 2 ? eventHashV2(ev) : eventHashV1(ev.prev_hash, ev.chain_seq, ev.event_type, ev.link_id, ev.server_timestamp);
}

/**
 * Vérifie une chaîne complète (événements triés par chain_seq).
 * @param {Array<Record<string, any>>} events
 * @returns {{ ok: boolean, count: number, head: string | null, broken_at: number | null, reason: string | null }}
 */
export function verifyChain(events) {
  let prev = 'GENESIS';
  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    const fail = (/** @type {string} */ reason) => ({ ok: false, count: events.length, head: null, broken_at: e.chain_seq ?? i + 1, reason });
    if (e.chain_seq !== i + 1) return fail('Numérotation de la chaîne discontinue (événement manquant ou inséré).');
    if (e.prev_hash !== prev) return fail('Lien avec l\'événement précédent rompu.');
    if (computeEventHash(e) !== e.event_hash) return fail('Contenu de l\'événement modifié après son enregistrement.');
    prev = e.event_hash;
  }
  return { ok: true, count: events.length, head: events.length ? prev : null, broken_at: null, reason: null };
}
/** @param {string} linkId */
export const verifyLinkChain = (linkId) => verifyChain(chainEvents(linkId));

// Localisation, par ordre de fiabilité :
//   1. « gps »  : position du navigateur (avec consentement) puis ville retrouvée par géocodage inverse ;
//   2. « edge » : pays fourni par un CDN ou proxy de confiance (Cloudflare par exemple) ;
//   3. « ip »   : estimation par adresse IP, approximative (souvent la ville du fournisseur d'accès).
/** @param {unknown} v @param {number} lo @param {number} hi */
const num = (v, lo, hi) => { const n = Number(v); return v !== null && v !== '' && Number.isFinite(n) && n >= lo && n <= hi ? n : null; };
/** @param {unknown} v */
const str = (v, n = 80) => (v ? String(v).slice(0, n) : null);

/**
 * @param {import('node:http').IncomingMessage} req
 * @param {Record<string, any>} [hint]
 */
export function resolveGeo(req, hint = {}) {
  const h = hint && typeof hint === 'object' ? hint : {};
  const ip = clientIp(req);
  const headers = req.headers;
  // Pays fourni par un CDN : pris en compte uniquement derrière un proxy de confiance (sinon un client pourrait le forger)
  const cc = config.trustProxy ? headers['cf-ipcountry'] || headers['x-vercel-ip-country'] || headers['x-country-code'] : null;
  const edge = !!cc && cc !== 'XX';
  const lat = num(h.lat, -90, 90), lng = num(h.lng, -180, 180);
  /** @type {Record<string, any>} */
  let out;
  if (h.source === 'gps' && lat !== null && lng !== null) {
    out = { country: str(h.country), country_code: str(h.country_code, 3), city: str(h.city), region: str(h.region), lat, lng, geo_source: 'gps', accuracy_m: num(h.accuracy, 0, 1e6) };
  } else if (edge) {
    out = { country: str(cc, 3), country_code: str(cc, 3), city: str((config.trustProxy && headers['cf-ipcity']) || h.city), region: null, lat, lng, geo_source: 'edge', accuracy_m: null };
  } else {
    out = { country: str(h.country), country_code: str(h.country_code, 3), city: str(h.city), region: str(h.region), lat, lng, geo_source: h.country ? 'ip' : 'none', accuracy_m: null };
  }
  // L'IP déclarée par le navigateur n'est retenue que si la connexion vient d'un réseau privé (développement, proxy local)
  out.ip_address = isPrivateIp(ip) && h.ip_address ? str(h.ip_address, 64) : ip;
  return out;
}
/** @param {Record<string, any>} g */
export const geoLabel = (g) => {
  const parts = [g.neighborhood, g.commune, g.city, g.country].filter(Boolean);
  const place = parts.filter((p, i) => parts.findIndex((q) => String(q).toLowerCase() === String(p).toLowerCase()) === i).join(', ');
  if (!place) return '';
  const acc = typeof g.accuracy_m === 'number' && g.accuracy_m > 0 ? `, précision ${g.accuracy_m < 1000 ? Math.round(g.accuracy_m) + ' m' : (g.accuracy_m / 1000).toFixed(1) + ' km'}` : '';
  return g.geo_source === 'gps' ? `${place} (position GPS${acc})` : `${place} (approximatif, via IP)`;
};

// Évite d'inonder le tableau de bord : une même alerte (clé identique) n'est créée qu'une fois par fenêtre.
/** @type {Map<string, number>} */
const recentAlerts = new Map();
/** @param {string} key */
export function shouldAlert(key, windowMs = 60_000) {
  const now = Date.now(); const last = recentAlerts.get(key) || 0;
  if (now - last < windowMs) return false;
  recentAlerts.set(key, now); return true;
}
setInterval(() => { const n = Date.now(); for (const [k, v] of recentAlerts) if (n - v > 3600_000) recentAlerts.delete(k); }, 600_000).unref();

/** @param {Record<string, any>} link */
const ownerOf = (link) => link.config?.owner_user_id || link.created_by_id || null;

/**
 * @param {{ link: Record<string, any>, event_type: string, blocked?: boolean, geo?: Record<string, any>, device_fp?: unknown,
 *   alert?: Record<string, any> | null, notice?: Record<string, any> | null, ownerToo?: boolean, session_id?: string | null, consent_version?: string | null }} args
 */
export function recordEvent({ link, event_type, blocked = false, geo = {}, device_fp = null, alert = null, notice = alert, ownerToo = false, session_id = null, consent_version = null }) {
  const owner = ownerOf(link);
  const written = tx(() => {
    const last = lastChainEvent(link.id);
    const prev = last?.event_hash || 'GENESIS';
    const seq = (last?.chain_seq || 0) + 1;
    /** @type {Record<string, any>} */
    const ev = {
      link_id: link.id, file_id: link.file_id ?? null, owner_id: owner, authorized_viewer_ids: link.authorized_viewer_ids || [],
      event_type, session_token: session_id, device_fp: device_fp ?? null, ip_address: geo.ip_address || null,
      country: geo.country || null, city: geo.city || null, region: geo.region || null, country_code: geo.country_code || null,
      commune: geo.commune || null, neighborhood: geo.neighborhood || null, street: geo.street || null, postcode: geo.postcode || null, address: geo.address || null,
      lat: geo.lat ?? null, lng: geo.lng ?? null, geo_source: geo.geo_source || 'none', geo_accuracy_m: geo.accuracy_m ?? null,
      consent_version, action_blocked: !!blocked, prev_hash: prev, chain_seq: seq, server_timestamp: new Date().toISOString(), hash_v: HASH_VERSION,
    };
    ev.event_hash = eventHashV3(ev);
    const saved = insertEntity('TrackingEvent', ev, null);
    if (alert && (link?.kind !== 'owner' || ownerToo)) {
      insertEntity('Alert', {
        link_id: link.id, file_id: link.file_id, owner_id: owner, authorized_viewer_ids: link.authorized_viewer_ids || [],
        type: alert.type || event_type, severity: alert.severity || 'info', ...alertMeta(alert.type || event_type, alert.severity || 'info'),
        target_url: alert.target_url || null, title: alert.title || 'Événement de traçabilité', message: alert.message || '', is_read: false,
        ip_address: geo.ip_address || null, country: geo.country || null, city: geo.city || null, commune: geo.commune || null, neighborhood: geo.neighborhood || null, geo_source: geo.geo_source || 'none',
        event_id: saved?.id || null,
      }, null);
    }
    return saved;
  });
  // Chaque action non autorisée part par e-mail, même quand l'alerte du tableau de bord est regroupée
  if (notice && (link?.kind !== 'owner' || ownerToo) && alertMeta(notice.type || event_type, notice.severity || 'info').category === 'incident') {
    const device = notice.device || /** @type {any} */ (device_fp)?.device || /** @type {any} */ (device_fp)?.userAgent || '';
    notifyIncident(link, { title: notice.title, message: notice.message, place: geoLabel(geo), geo, device });
  }
  return written;
}

/**
 * @param {Record<string, any>} link
 * @param {{ type: string, severity?: string, title: string, message?: string }} a
 */
export function createAlert(link, { type, severity = 'info', title, message = '' }) {
  if (link?.kind !== 'owner' && alertMeta(type, severity).category === 'incident') notifyIncident(link, { title, message, place: '', geo: null, device: '' });
  return insertEntity('Alert', {
    link_id: link.id, file_id: link.file_id, owner_id: ownerOf(link),
    authorized_viewer_ids: link.authorized_viewer_ids || [], type, severity, ...alertMeta(type, severity), title, message: String(message).slice(0, 1000), is_read: false,
  }, null);
}
