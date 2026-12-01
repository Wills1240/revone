// Limitation de débit persistante (survit aux redémarrages) avec réponse 429 normalisée.
import { hitRateLimit, resetRateLimit } from './db/index.js';
import { tooMany } from './http.js';

export const rateLimit = (key, max, windowMs) => hitRateLimit(key, max, windowMs);
export const rateReset = (key) => resetRateLimit(key);

const minutes = (s) => Math.max(1, Math.ceil(s / 60));
export function limited(key, max, windowMs, message) {
  const r = hitRateLimit(key, max, windowMs);
  if (!r.ok) throw tooMany(r.retryAfter, message || `Trop de tentatives. Réessayez dans ${minutes(r.retryAfter)} min.`);
  return r;
}
