// Journal de traçabilité chaîné (SHA-256) calculé CÔTÉ SERVEUR : horodatage et chaînage non falsifiables par le client.
import { db, insertEntity, tx } from './db.js';
import { sha256 } from './security.js';
import { clientIp, isPrivateIp } from './http.js';
import { alertMeta } from './alertCategory.js';

export function eventHash(prev, seq, type, linkId, ts) { return sha256([prev, seq, type, linkId, ts].join('|')); }

// Localisation, par ordre de fiabilité :
//   1. « gps »  : position du navigateur (autorisation de l'utilisateur) puis ville retrouvée par géocodage inverse ;
//   2. « edge » : pays fourni par un CDN/proxy de confiance (Cloudflare…) ;
//   3. « ip »   : estimation par adresse IP — approximative (souvent la ville du fournisseur d'accès, pas celle de la personne).
const num = (v, lo, hi) => { const n = Number(v); return Number.isFinite(n) && n >= lo && n <= hi ? n : null; };
const str = (v, n = 80) => (v ? String(v).slice(0, n) : null);
export function resolveGeo(req, hint = {}) {
  const ip = clientIp(req);
  const h = req.headers;
  const cc = h['cf-ipcountry'] || h['x-vercel-ip-country'] || h['x-country-code'];
  const edge = !!cc && cc !== 'XX';
  const lat = num(hint.lat, -90, 90), lng = num(hint.lng, -180, 180);
  let out;
  if (hint.source === 'gps' && lat !== null && lng !== null) {
    out = { country: str(hint.country), country_code: str(hint.country_code, 3), city: str(hint.city), region: str(hint.region), lat, lng, geo_source: 'gps', accuracy_m: num(hint.accuracy, 0, 1e6) };
  } else if (edge) {
    out = { country: str(cc, 3), country_code: str(cc, 3), city: str(h['cf-ipcity'] || hint.city), region: null, lat, lng, geo_source: 'edge', accuracy_m: null };
  } else {
    out = { country: str(hint.country), country_code: str(hint.country_code, 3), city: str(hint.city), region: str(hint.region), lat, lng, geo_source: hint.country ? 'ip' : 'none', accuracy_m: null };
  }
  out.ip_address = isPrivateIp(ip) && hint.ip_address ? str(hint.ip_address, 64) : ip;
  return out;
}
export const geoLabel = (g) => {
  const place = [g.city, g.country].filter(Boolean).join(', ');
  if (!place) return '';
  return g.geo_source === 'gps' ? `${place} (position GPS)` : `${place} (approximatif, via IP)`;
};

// Évite d'inonder le tableau de bord : une même alerte (clé identique) n'est créée qu'une fois par fenêtre.
const recentAlerts = new Map();
export function shouldAlert(key, windowMs = 60_000) {
  const now = Date.now(); const last = recentAlerts.get(key) || 0;
  if (now - last < windowMs) return false;
  recentAlerts.set(key, now); return true;
}
setInterval(() => { const n = Date.now(); for (const [k, v] of recentAlerts) if (n - v > 3600_000) recentAlerts.delete(k); }, 600_000).unref();

export function recordEvent({ link, event_type, blocked = false, geo = {}, device_fp = null, alert = null, session_token = null }) {
  const owner = link.config?.owner_user_id || link.created_by_id || null;
  return tx(() => {
    const last = db.prepare("SELECT data FROM entities WHERE entity='TrackingEvent' AND json_extract(data,'$.link_id') = ? ORDER BY json_extract(data,'$.chain_seq') DESC LIMIT 1").get(link.id);
    const lastData = last ? JSON.parse(last.data) : null;
    const prev = lastData?.event_hash || 'GENESIS';
    const seq = (lastData?.chain_seq || 0) + 1;
    const ts = new Date().toISOString();
    const ev = insertEntity('TrackingEvent', {
      link_id: link.id, file_id: link.file_id, owner_id: owner, authorized_viewer_ids: link.authorized_viewer_ids || [],
      event_type, session_token, device_fp, ip_address: geo.ip_address || null, country: geo.country || null, city: geo.city || null,
      region: geo.region || null, country_code: geo.country_code || null, lat: geo.lat ?? null, lng: geo.lng ?? null, geo_source: geo.geo_source || 'none', geo_accuracy_m: geo.accuracy_m ?? null,
      action_blocked: !!blocked, prev_hash: prev, event_hash: eventHash(prev, seq, event_type, link.id, ts), chain_seq: seq, server_timestamp: ts,
    }, null);
    if (alert) {
      insertEntity('Alert', {
        link_id: link.id, file_id: link.file_id, owner_id: owner, authorized_viewer_ids: link.authorized_viewer_ids || [],
        type: alert.type || event_type, severity: alert.severity || 'info', ...alertMeta(alert.type || event_type, alert.severity || 'info'), target_url: alert.target_url || null, title: alert.title || 'Événement de traçabilité',
        message: alert.message || '', is_read: false, ip_address: geo.ip_address || null, country: geo.country || null, city: geo.city || null, geo_source: geo.geo_source || 'none',
      }, null);
    }
    return ev;
  });
}
export function createAlert(link, { type, severity = 'info', title, message = '' }) {
  return insertEntity('Alert', {
    link_id: link.id, file_id: link.file_id, owner_id: link.config?.owner_user_id || link.created_by_id || null,
    authorized_viewer_ids: link.authorized_viewer_ids || [], type, severity, ...alertMeta(type, severity), title, message: String(message).slice(0, 1000), is_read: false,
  }, null);
}
