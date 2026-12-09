// Localisation du lecteur, UNIQUEMENT après son consentement :
// 1) position GPS en haute précision : le navigateur affine sa mesure quelques secondes, on garde la meilleure ;
//    le serveur en déduit le pays, la ville, la commune, le quartier et la rue (le navigateur n'envoie que les coordonnées) ;
// 2) à défaut, estimation par adresse IP (approximative).
const GOOD_ENOUGH_M = 25;  // précision à partir de laquelle on s'arrête
const REFINE_MS = 3500;    // durée maximale d'affinage

async function fromIp() {
  try {
    const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 3500);
    const g = await (await fetch("https://ipapi.co/json/", { signal: ctrl.signal })).json(); clearTimeout(t);
    return { source: "ip", ip_address: g.ip, lat: g.latitude, lng: g.longitude, country: g.country_name, country_code: g.country_code, city: g.city, region: g.region };
  } catch { return {}; }
}

// Meilleure mesure GPS obtenue en quelques secondes (watchPosition), sans jamais attendre plus que REFINE_MS
function bestPosition() {
  return new Promise((resolve, reject) => {
    let best = null; let settled = false; let id = null;
    const done = (pos, err) => {
      if (settled) return; settled = true;
      if (id !== null) navigator.geolocation.clearWatch(id);
      clearTimeout(timer);
      if (pos) resolve(pos); else reject(err);
    };
    const timer = setTimeout(() => done(best, new Error("timeout")), REFINE_MS);
    id = navigator.geolocation.watchPosition(
      (pos) => {
        if (!best || pos.coords.accuracy < best.coords.accuracy) best = pos;
        if (pos.coords.accuracy <= GOOD_ENOUGH_M) done(best);
      },
      (err) => { if (best) done(best); else done(null, err); },
      { enableHighAccuracy: true, timeout: REFINE_MS, maximumAge: 0 },
    );
  });
}

export async function locateViewer(gps = true) {
  if (!gps || !("geolocation" in navigator)) return fromIp();
  try {
    let pos;
    try { pos = await bestPosition(); }
    catch { pos = await new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: false, timeout: 6000, maximumAge: 60000 })); }
    const { latitude: lat, longitude: lng, accuracy } = pos.coords;
    return { source: "gps", lat, lng, accuracy };
  } catch { return fromIp(); } // refus du lecteur ou position indisponible
}
