// Vocabulaire des événements de traçabilité pour la salle de contrôle : libellé français, icône et tonalité.
import { Eye, Camera, Copy, Printer, Download, KeyRound, ShieldAlert, MapPinOff, Code2, Ban, Activity, Check } from "lucide-react";
import { LOCALE, LANG } from "@/i18n";
import { frenchCountry } from "@/lib/geoUtils";
import { tr } from "@/i18n";

const EVENTS = {
  view: { label: tr("Consultation"), icon: Eye, tone: "gold" },
  screenshot_attempt: { label: tr("Capture bloquée"), icon: Camera, tone: "crimson" },
  copy_attempt: { label: tr("Copie bloquée"), icon: Copy, tone: "crimson" },
  location_update: { label: tr("Position précisée"), icon: Eye, tone: "gold" },
  print_attempt: { label: tr("Impression bloquée"), icon: Printer, tone: "crimson" },
  download_attempt: { label: tr("Téléchargement bloqué"), icon: Download, tone: "crimson" },
  context_menu_attempt: { label: tr("Clic droit bloqué"), icon: ShieldAlert, tone: "crimson" },
  drag_attempt: { label: tr("Glisser-déposer bloqué"), icon: ShieldAlert, tone: "crimson" },
  access_denied: { label: tr("Ouverture refusée"), icon: ShieldAlert, tone: "crimson" },
  devtools_open: { label: tr("Outils de développement bloqués"), icon: Code2, tone: "crimson" },
  code_invalid: { label: tr("Code incorrect"), icon: KeyRound, tone: "crimson" },
  unauthorized_attempt: { label: tr("Accès non autorisé"), icon: ShieldAlert, tone: "crimson" },
  access_denied_email: { label: tr("Accès refusé (e-mail)"), icon: Ban, tone: "crimson" },
  geo_violation: { label: tr("Accès hors zone"), icon: MapPinOff, tone: "crimson" },
  download_authorized: { label: tr("Téléchargement autorisé"), icon: Download, tone: "emerald" },
  print_authorized: { label: tr("Impression autorisée"), icon: Printer, tone: "emerald" },
  screenshot_authorized: { label: tr("Capture autorisée"), icon: Camera, tone: "emerald" },
  download: { label: tr("Téléchargement autorisé"), icon: Download, tone: "emerald" },
  print: { label: tr("Impression autorisée"), icon: Printer, tone: "emerald" },
  screenshot: { label: tr("Capture autorisée"), icon: Check, tone: "emerald" },
  focus_lost: { label: tr("Perte de focus"), icon: Activity, tone: "muted" },
  visibility_hidden: { label: tr("Page masquée"), icon: Activity, tone: "muted" },
};

export const TONES = {
  gold: { fg: "var(--gold-dark)", bg: "var(--gold-subtle)", dot: "var(--gold)" },
  crimson: { fg: "var(--crimson)", bg: "var(--crimson-bg)", dot: "var(--crimson)" },
  emerald: { fg: "var(--emerald)", bg: "var(--emerald-bg)", dot: "var(--emerald)" },
  muted: { fg: "var(--text-muted)", bg: "var(--bg-hover)", dot: "var(--text-muted)" },
};

export function eventMeta(e) {
  const known = EVENTS[e?.event_type];
  const blocked = e?.action_blocked === true;
  if (known) return { ...known, tone: blocked ? "crimson" : known.tone, blocked };
  const raw = String(e?.event_type || tr("événement")).replace(/_/g, " ");
  return { label: raw.charAt(0).toUpperCase() + raw.slice(1), icon: blocked ? ShieldAlert : Activity, tone: blocked ? "crimson" : "muted", blocked };
}

// Pays en français : les codes ISO (géolocalisation en périphérie) sont traduits par le navigateur.
let regionNames = null;
try { regionNames = new Intl.DisplayNames([LANG], { type: "region" }); } catch { regionNames = null; }
export function countryName(e) {
  const c = e?.country || "";
  if (/^[A-Z]{2}$/.test(c) && regionNames) { try { return regionNames.of(c) || c; } catch { return c; } }
  if (c) return frenchCountry(c);
  const code = String(e?.country_code || "").toUpperCase();
  if (/^[A-Z]{2}$/.test(code) && regionNames) { try { return regionNames.of(code) || ""; } catch { return ""; } }
  return "";
}

// Niveaux du lieu, du plus fin au plus large : quartier, commune, ville, pays. Un nom identique n'est affiché qu'une fois
// (cités-États comme Singapour ou Monaco, commune qui porte le nom de la ville).
export function placeParts(e) {
  const seen = new Set();
  return [e?.neighborhood, e?.commune, e?.city, countryName(e)].filter((p) => {
    const k = String(p || "").trim().toLowerCase();
    if (!k || seen.has(k)) return false;
    seen.add(k); return true;
  });
}

export function placeLabel(e) {
  return placeParts(e).join(", ");
}

// Détail structuré du lieu pour les fenêtres de précision (niveau, valeur)
export function placeLevels(e) {
  const country = countryName(e);
  return [
    [tr("Pays"), country], [tr("Région"), e?.region || ""], [tr("Ville"), e?.city || ""], [tr("Commune"), e?.commune || ""],
    [tr("Quartier"), e?.neighborhood || ""], [tr("Rue"), e?.street || ""], [tr("Code postal"), e?.postcode || ""],
  ].filter(([, v]) => v);
}

// Lecteur : destinataire déclaré sur le lien protégé
export function readerOf(link) {
  const cfg = link?.config || {};
  const name = cfg.recipient_name || [cfg.recipient_first_name, cfg.recipient_last_name].filter(Boolean).join(" ");
  const email = cfg.recipient_email || "";
  const owner = link?.kind === "owner";
  const base = name || email || "";
  return { name: name || "", email, label: owner ? tr("{p0} (propriétaire)", { p0: base || "Vous" }) : base, document: cfg.display_name || "", owner };
}

// Position exploitable sur la carte (0, 0 correspond à une géolocalisation manquante, pas à un lieu réel)
export const hasGeo = (e) => typeof e?.lat === "number" && typeof e?.lng === "number" && Number.isFinite(e.lat) && Number.isFinite(e.lng) && !(e.lat === 0 && e.lng === 0);

// Clé de jour local (AAAA-MM-JJ)
export function dayKey(d) {
  const x = d instanceof Date ? d : new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
}

// Séries du graphique d'activité (partagées entre la légende et le tracé chargé à la demande)
export const CHART_SERIES = [
  { key: "views", name: "Consultations", color: "var(--gold)" },
  { key: "blocked", name: tr("Incidents bloqués"), color: "var(--crimson)" },
];

export const formatInt = (n) => Number(n || 0).toLocaleString(LOCALE);
export const plural = (n, one, many) => `${formatInt(n)} ${n > 1 ? many : one}`;
