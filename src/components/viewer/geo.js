// Localisation du lecteur, UNIQUEMENT après son consentement :
// 1) position GPS du navigateur puis ville par géocodage inverse ;
// 2) à défaut, estimation par adresse IP (approximative).
export async function locateViewer(gps = true) {
  const fromIp = async () => {
    try {
      const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 3500);
      const g = await (await fetch("https://ipapi.co/json/", { signal: ctrl.signal })).json(); clearTimeout(t);
      return { source: "ip", ip_address: g.ip, lat: g.latitude, lng: g.longitude, country: g.country_name, country_code: g.country_code, city: g.city, region: g.region };
    } catch { return {}; }
  };
  if (!gps || !("geolocation" in navigator)) return fromIp();
  try {
    const pos = await new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: false, timeout: 12000, maximumAge: 600000 }));
    const { latitude: lat, longitude: lng, accuracy } = pos.coords;
    const base = { source: "gps", lat, lng, accuracy };
    try {
      const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 5000);
      const r = await (await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=fr`, { signal: ctrl.signal })).json(); clearTimeout(t);
      const ip = await fromIp();
      return { ...base, ip_address: ip.ip_address, city: r.city || r.locality || r.principalSubdivision || "", region: r.principalSubdivision || "", country: r.countryName || ip.country, country_code: r.countryCode || ip.country_code };
    } catch {
      const ip = await fromIp();
      return { ...base, ip_address: ip.ip_address, country: ip.country, country_code: ip.country_code, city: "" };
    }
  } catch { return fromIp(); } // refus du lecteur ou position indisponible
}
