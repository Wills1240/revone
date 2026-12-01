// Identification de l'appareil et du navigateur du lecteur (déclaratif : sert au journal, jamais à une décision d'accès).

export function getEnrichedDeviceInfo(ua) {
  // Marque + Modèle + OS
  let brand = "Inconnu";
  let model = "";
  let os = "";
  let deviceType = "desktop"; // desktop | mobile | tablet

  // --- iOS : iPhone, iPad ---
  if (/iPhone/.test(ua)) {
    brand = "Apple"; model = "iPhone";
    const osMatch = ua.match(/OS (\d+_\d+(?:_\d+)?)/);
    os = osMatch ? `iOS ${osMatch[1].replace(/_/g, ".")}` : "iOS";
    deviceType = "mobile";
  } else if (/iPad/.test(ua)) {
    brand = "Apple"; model = "iPad";
    const osMatch = ua.match(/OS (\d+_\d+(?:_\d+)?)/);
    os = osMatch ? `iPadOS ${osMatch[1].replace(/_/g, ".")}` : "iPadOS";
    deviceType = "tablet";
  }
  // --- Android : extraire marque + modèle depuis le UA ---
  else if (/Android/.test(ua)) {
    const androidMatch = ua.match(/Android ([^;]+);\s*([^)]+)/);
    os = androidMatch ? `Android ${androidMatch[1].trim()}` : "Android";
    if (androidMatch) {
      const rawModel = androidMatch[2].trim();
      // Identifier la marque courante
      const brands = [
        { pattern: /samsung/i, name: "Samsung" },
        { pattern: /huawei/i, name: "Huawei" },
        { pattern: /xiaomi|redmi|poco/i, name: "Xiaomi" },
        { pattern: /oppo/i, name: "OPPO" },
        { pattern: /vivo/i, name: "Vivo" },
        { pattern: /realme/i, name: "Realme" },
        { pattern: /oneplus/i, name: "OnePlus" },
        { pattern: /motorola|moto /i, name: "Motorola" },
        { pattern: /nokia/i, name: "Nokia" },
        { pattern: /lg/i, name: "LG" },
        { pattern: /sony/i, name: "Sony" },
        { pattern: /htc/i, name: "HTC" },
        { pattern: /zte/i, name: "ZTE" },
        { pattern: /alcatel/i, name: "Alcatel" },
        { pattern: /wiko/i, name: "Wiko" },
        { pattern: /infinix/i, name: "Infinix" },
        { pattern: /tecno/i, name: "Tecno" },
        { pattern: /itel/i, name: "Itel" },
      ];
      const found = brands.find((b) => b.pattern.test(rawModel));
      brand = found ? found.name : "Android";
      model = rawModel;
    }
    const isTablet = /tablet|tab/i.test(ua) || (!/mobile/i.test(ua) && /android/i.test(ua));
    deviceType = isTablet ? "tablet" : "mobile";
  }
  // --- Windows PC ---
  else if (/Windows/.test(ua)) {
    const ntMatch = ua.match(/Windows NT ([\d.]+)/);
    const ntMap = { "10.0": "11/10", "6.3": "8.1", "6.2": "8", "6.1": "7", "6.0": "Vista", "5.1": "XP" };
    os = ntMatch ? `Windows ${ntMap[ntMatch[1]] || ntMatch[1]}` : "Windows";
    // Détecter marques PC courantes
    const pcBrands = [
      { pattern: /dell/i, name: "Dell" },
      { pattern: /hp|hewlett/i, name: "HP" },
      { pattern: /lenovo|thinkpad/i, name: "Lenovo" },
      { pattern: /asus/i, name: "ASUS" },
      { pattern: /acer/i, name: "Acer" },
      { pattern: /msi/i, name: "MSI" },
      { pattern: /toshiba/i, name: "Toshiba" },
      { pattern: /sony vaio/i, name: "Sony VAIO" },
      { pattern: /surface/i, name: "Microsoft Surface" },
    ];
    const pcFound = pcBrands.find((b) => b.pattern.test(ua));
    brand = pcFound ? pcFound.name : "PC Windows";
    deviceType = "desktop";
  }
  // --- macOS ---
  else if (/Mac OS X/.test(ua)) {
    brand = "Apple";
    const macMatch = ua.match(/Mac OS X ([\d_]+)/);
    os = macMatch ? `macOS ${macMatch[1].replace(/_/g, ".")}` : "macOS";
    // Distinguer MacBook, iMac depuis le UA (impossible nativement, on met Mac)
    model = /MacBook/i.test(ua) ? "MacBook" : /iMac/i.test(ua) ? "iMac" : "Mac";
    deviceType = "desktop";
  }
  // --- Linux ---
  else if (/Linux/.test(ua)) {
    brand = "Linux";
    os = /Ubuntu/i.test(ua) ? "Ubuntu Linux" : /Fedora/i.test(ua) ? "Fedora Linux" : /Debian/i.test(ua) ? "Debian Linux" : "Linux";
    deviceType = "desktop";
  }
  // --- ChromeOS ---
  else if (/CrOS/.test(ua)) {
    brand = "Chromebook"; os = "ChromeOS"; deviceType = "desktop";
  }

  const label = model ? `${brand} ${model} — ${os}` : `${brand} — ${os}`;
  return { brand, model, os, deviceType, label };
}

export function getBrowserInfo(ua) {
  if (/Edg\//.test(ua)) return `Edge ${(ua.match(/Edg\/([\d.]+)/) || [])[1] || ""}`;
  if (/OPR\//.test(ua)) return `Opera ${(ua.match(/OPR\/([\d.]+)/) || [])[1] || ""}`;
  if (/Chrome\//.test(ua) && !/Chromium/.test(ua)) return `Chrome ${(ua.match(/Chrome\/([\d.]+)/) || [])[1] || ""}`;
  if (/Firefox\//.test(ua)) return `Firefox ${(ua.match(/Firefox\/([\d.]+)/) || [])[1] || ""}`;
  if (/Safari\//.test(ua) && !/Chrome/.test(ua)) return `Safari ${(ua.match(/Version\/([\d.]+)/) || [])[1] || ""}`;
  if (/Chromium\//.test(ua)) return `Chromium ${(ua.match(/Chromium\/([\d.]+)/) || [])[1] || ""}`;
  return "Navigateur inconnu";
}

// Empreinte d'appareil transmise au serveur (champs filtrés et bornés côté serveur)
export function deviceFingerprint() {
  const ua = navigator.userAgent || "";
  const d = getEnrichedDeviceInfo(ua);
  let timezone = "";
  try { timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch { /* non disponible */ }
  return {
    userAgent: ua, device: d.label, brand: d.brand, model: d.model, os: d.os, deviceType: d.deviceType, browser: getBrowserInfo(ua),
    screen: typeof screen !== "undefined" ? `${screen.width}x${screen.height}` : "", language: navigator.language || "", timezone,
  };
}
