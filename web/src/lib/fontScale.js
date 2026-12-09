// Taille de l'interface (Paramètres, onglet Apparence) : cinq tailles, de « petite » à « très grande ».
//
// La page entière est agrandie proportionnellement par la propriété CSS zoom posée sur <html> : texte, icônes,
// boutons, cartes et espacements suivent exactement le même facteur, partout dans le système. La compilation des
// styles (postcss.config.js) garde les unités d'écran exactes et adapte les points de rupture responsive à chaque
// taille. Le choix est mémorisé sur l'appareil.
import { useEffect, useState } from "react";
import { tr } from "@/i18n";

export const FONT_SCALES = [
  { key: "petite", label: tr("PETITE"), scale: 0.9, sample: 15 },
  { key: "normale", label: tr("NORMALE"), scale: 1, sample: 17 },
  { key: "moyenne", label: tr("MOYENNE"), scale: 1.08, sample: 19 },
  { key: "grande", label: tr("GRANDE"), scale: 1.16, sample: 21 },
  { key: "tres-grande", label: tr("TRÈS GRANDE"), scale: 1.26, sample: 24 },
];
export const DEFAULT_FONT_SCALE = "normale";
const STORAGE_KEY = "revone-font-size";
const EVENT = "revone:font-size";

const find = (key) => FONT_SCALES.find((s) => s.key === key) || FONT_SCALES.find((s) => s.key === DEFAULT_FONT_SCALE);

export function readFontScale() {
  try { return find(localStorage.getItem(STORAGE_KEY)).key; } catch { return DEFAULT_FONT_SCALE; }
}

let ratio = null;
export function applyFontScale(key) {
  const s = find(key);
  const root = document.documentElement;
  if (s.scale === 1) {
    root.style.removeProperty("zoom");
    root.style.removeProperty("--rv-zoom");
    delete root.dataset.zoom;
  } else {
    root.style.zoom = String(s.scale);
    root.style.setProperty("--rv-zoom", String(s.scale));
    root.dataset.zoom = s.key;
  }
  ratio = null;
}

// Rapport entre les coordonnées d'écran (getBoundingClientRect, position du pointeur) et les longueurs CSS d'un
// élément fixe : 1 sans zoom. Mesuré une fois par taille, il couvre les différences de calcul entre navigateurs.
// Les éléments placés au pixel près (listes déroulantes, icône volante) divisent leurs coordonnées par ce rapport.
export function zoomRatio() {
  if (ratio) return ratio;
  if (typeof document === "undefined" || !document.body) return 1;
  const probe = document.createElement("div");
  probe.style.cssText = "position:fixed;left:0;top:0;width:100px;height:1px;visibility:hidden;pointer-events:none";
  document.body.appendChild(probe);
  const w = probe.getBoundingClientRect().width;
  probe.remove();
  ratio = w > 0 ? w / 100 : 1;
  return ratio;
}

// Changement de taille : fondu enchaîné de toute la page (transition de vue) quand le navigateur la propose
export function setFontScale(key) {
  const s = find(key);
  try { localStorage.setItem(STORAGE_KEY, s.key); } catch { /* stockage indisponible : le choix vaut pour cette page */ }
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (!reduce && typeof document.startViewTransition === "function") document.startViewTransition(() => applyFontScale(s.key));
  else applyFontScale(s.key);
  window.dispatchEvent(new CustomEvent(EVENT, { detail: s.key }));
}

// Application au démarrage, et synchronisation entre les onglets ouverts
export function initFontScale() {
  applyFontScale(readFontScale());
  window.addEventListener("storage", (e) => {
    if (e.key !== STORAGE_KEY) return;
    applyFontScale(e.newValue);
    window.dispatchEvent(new CustomEvent(EVENT, { detail: find(e.newValue).key }));
  });
}

export function useFontScale() {
  const [key, setKey] = useState(readFontScale);
  useEffect(() => {
    const on = (e) => setKey(e.detail);
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  return [key, setFontScale];
}
