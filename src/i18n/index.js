// Traduction de l'interface : le texte français sert de clé (« t("Mes documents") »). Une phrase absente d'un
// dictionnaire s'affiche en français, jamais de clé brute ni d'écran vide. La langue est lue avant le premier
// affichage ; en changer recharge la page avec un fondu (aucun texte ne reste dans l'ancienne langue).
export const LANGUAGES = [
  { code: "fr", label: "Français", flag: "FR", locale: "fr-FR", dir: "ltr" },
  { code: "en", label: "English", flag: "GB", locale: "en-GB", dir: "ltr" },
  { code: "es", label: "Español", flag: "ES", locale: "es-ES", dir: "ltr" },
  { code: "de", label: "Deutsch", flag: "DE", locale: "de-DE", dir: "ltr" },
  { code: "ar", label: "العربية", flag: "SA", locale: "ar-u-nu-latn-ca-gregory", dir: "rtl" },
  { code: "zh", label: "中文", flag: "CN", locale: "zh-CN", dir: "ltr" },
];

const KEY = "revone_lang";

function detect() {
  try {
    const saved = localStorage.getItem(KEY);
    if (LANGUAGES.some((l) => l.code === saved)) return saved;
  } catch { /* stockage indisponible : français */ }
  return "fr";
}

export const LANG = detect();
const current = LANGUAGES.find((l) => l.code === LANG);
export const LOCALE = current.locale;
export const DIR = current.dir;
export const isRtl = DIR === "rtl";

let dictionary = {};

// À attendre avant d'importer l'application : les textes évalués au chargement des modules sont déjà traduits.
export async function loadLocale() {
  if (LANG !== "fr") {
    try { dictionary = (await import(`./locales/${LANG}.json`)).default; } catch { dictionary = {}; }
  }
  document.documentElement.lang = LANG;
  document.documentElement.dir = DIR;
}

export function t(text, vars) {
  if (typeof text !== "string") return text;
  let out = LANG === "fr" ? text : dictionary[text] ?? text;
  if (vars) out = out.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
  return out;
}

// Pluriel : « un » pour 1 (et 0 en français), « autre » sinon. Les langues sans pluriel grammatical gardent « autre ».
export function plural(n, one, other, vars = {}) {
  const useOne = LANG === "fr" ? n < 2 : LANG === "zh" ? false : n === 1;
  return t(useOne ? one : other, { n, ...vars });
}

export function setLanguage(code) {
  if (code === LANG || !LANGUAGES.some((l) => l.code === code)) return;
  try { localStorage.setItem(KEY, code); } catch { /* idem */ }
  const veil = document.createElement("div");
  veil.className = "rv-lang-veil";
  document.body.appendChild(veil);
  requestAnimationFrame(() => veil.classList.add("is-on"));
  window.setTimeout(() => window.location.reload(), 260);
}

// Alias court utilisé par le balisage automatique des textes (évite toute collision avec une variable « t » locale)
export const tr = t;
