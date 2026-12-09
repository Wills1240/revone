// @ts-check
// Géocodage inverse côté serveur : à partir des coordonnées GPS du lecteur (reçues après son consentement), retrouve
// le pays, la région, la ville, la commune, le quartier et la rue. Le résultat vient du serveur, jamais du navigateur :
// un client ne peut pas forger le nom du lieu. Fournisseur : OpenStreetMap Nominatim (https://nominatim.org), appelé au
// plus une fois par seconde (politique d'usage), avec un cache pour que deux ouvertures du même endroit n'attendent pas.
import { config } from './config.js';
import { log as logger } from './logger.js';

/** @typedef {{ country: string|null, country_code: string|null, region: string|null, city: string|null, commune: string|null,
 *   neighborhood: string|null, street: string|null, postcode: string|null, address: string|null }} Place */

const TTL_MS = 24 * 3600_000;
const MAX_CACHE = 2000;
const MIN_GAP_MS = 1100; // une requête par seconde au plus
const TIMEOUT_MS = 4500;

/** @type {Map<string, { at: number, place: Place | null }>} */
const cache = new Map();
/** @type {Map<string, Promise<Place | null>>} */
const inflight = new Map();
let lastCall = 0;
let chain = Promise.resolve();

/** @param {string|undefined|null} v @param {number} [max] */
const clean = (v, max = 160) => { const s = String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max); return s || null; };
/** @param {number} lat @param {number} lng */
const keyOf = (lat, lng) => `${lat.toFixed(4)},${lng.toFixed(4)}`; // maille d'environ 11 m

/**
 * Conversion d'une réponse Nominatim en lieu structuré.
 * @param {Record<string, any>} j
 * @returns {Place | null}
 */
export function placeFromNominatim(j) {
  const a = j && typeof j === 'object' ? j.address : null;
  if (!a || typeof a !== 'object') return null;
  const city = clean(a.city || a.town || a.village || a.municipality || a.county);
  // Commune : subdivision administrative immédiatement sous la ville (arrondissement, district, commune)
  const commune = clean(a.city_district || a.borough || a.district || (a.municipality && a.municipality !== city ? a.municipality : null) || (a.county && a.county !== city ? a.county : null));
  // Quartier : le plus fin des niveaux d'habitat nommés
  const neighborhood = clean(a.neighbourhood || a.quarter || a.suburb || a.hamlet || a.residential);
  const street = clean([a.house_number, a.road || a.pedestrian || a.footway || a.path].filter(Boolean).join(' '));
  const place = {
    country: clean(a.country, 80), country_code: clean(String(a.country_code || '').toUpperCase(), 3),
    region: clean(a.state || a.state_district || a.region), city,
    commune: commune && commune !== city ? commune : null,
    neighborhood: neighborhood && neighborhood !== city && neighborhood !== commune ? neighborhood : null,
    street, postcode: clean(a.postcode, 20), address: clean(j.display_name, 300),
  };
  return place.country || place.city || place.neighborhood ? place : null;
}

/** @param {number} lat @param {number} lng @returns {Promise<Place | null>} */
async function fetchPlace(lat, lng) {
  const base = config.geocoder.url;
  if (!base) return null;
  const url = `${base.replace(/\/$/, '')}/reverse?format=jsonv2&addressdetails=1&zoom=18&accept-language=fr&lat=${lat}&lon=${lng}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { 'User-Agent': config.geocoder.userAgent, Accept: 'application/json' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return placeFromNominatim(await res.json());
  } finally { clearTimeout(timer); }
}

/**
 * Lieu précis d'une position GPS (null si indisponible). Mis en cache ; les appels sont espacés d'une seconde.
 * @param {number} lat @param {number} lng
 * @returns {Promise<Place | null>}
 */
export function reverseGeocode(lat, lng) {
  if (!config.geocoder.url || !Number.isFinite(lat) || !Number.isFinite(lng)) return Promise.resolve(null);
  const key = keyOf(lat, lng);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS && hit.place) return Promise.resolve(hit.place);
  const running = inflight.get(key);
  if (running) return running;
  const job = (chain = chain.then(async () => {
    const wait = lastCall + MIN_GAP_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastCall = Date.now();
    try {
      const place = await fetchPlace(lat, lng);
      if (place) {
        if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value);
        cache.set(key, { at: Date.now(), place });
      }
      return place;
    } catch (err) {
      logger.warn('geocode.failed', { error: /** @type {Error} */ (err)?.message });
      return null;
    }
  }).finally(() => { inflight.delete(key); }));
  inflight.set(key, job);
  return job;
}

/**
 * Complète une localisation GPS avec le lieu précis. Attend au plus `waitMs` ; si le lieu arrive plus tard, `late`
 * le livre (pour l'ajouter au journal sans retarder l'ouverture).
 * @param {Record<string, any>} geo
 * @param {number} [waitMs]
 * @returns {Promise<{ geo: Record<string, any>, late: Promise<Record<string, any> | null> | null }>}
 */
export async function enrichGeo(geo, waitMs = 1500) {
  if (geo?.geo_source !== 'gps' || typeof geo.lat !== 'number' || typeof geo.lng !== 'number' || !config.geocoder.url) return { geo, late: null };
  const merge = (/** @type {Place} */ p) => ({ ...geo, ...Object.fromEntries(Object.entries(p).filter(([, v]) => v)) });
  const pending = reverseGeocode(geo.lat, geo.lng);
  const quick = await Promise.race([pending, new Promise((r) => setTimeout(r, waitMs, undefined))]);
  if (quick) return { geo: merge(quick), late: null };
  return { geo, late: pending.then((p) => (p ? merge(p) : null)) };
}
