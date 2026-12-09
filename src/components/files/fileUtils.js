// Outils partagés de la page « Fichiers tracés » : risques, empreinte invisible, réglages de protection,
// modèles et contrôle des tailles d'import.
import { formatBytes } from "@/lib/format";
import { tr } from "@/i18n";

export function riskColor(r) {
  if (r === "high") return "var(--crimson)";
  if (r === "medium") return "var(--amber)";
  return "var(--emerald)";
}

export function riskLabel(r) {
  if (r === "high") return tr("ÉLEVÉ");
  if (r === "medium") return "MOYEN";
  return "FAIBLE";
}

// Empreinte invisible : 12 caractères tirés au hasard, gravés de façon invisible sur chaque copie.
export function generateFingerprint() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789@#$%&*+=?";
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  const sequence = Array.from(bytes).map((b) => alphabet[b % alphabet.length]);
  return {
    sequence,
    map: sequence.map((char, index) => ({ index, char, pageSlot: index, anchor: `letter-${index + 1}` })),
  };
}

export function riskWarnings(cfg) {
  const risks = [];
  if (!cfg.block_download) risks.push(tr("Téléchargement autorisé : le fichier peut être conservé, transféré ou repartagé hors plateforme."));
  if (!cfg.block_copy) risks.push(tr("Copie autorisée : le contenu peut être extrait puis réutilisé dans d'autres documents."));
  if (!cfg.block_print) risks.push(tr("Impression autorisée : une copie papier ou PDF imprimé peut circuler sans contrôle technique."));
  if (!cfg.block_screenshot) risks.push(tr("Capture non bloquée : l'utilisateur peut produire des captures ou enregistrements plus facilement."));
  if (!cfg.block_devtools) risks.push(tr("Inspection autorisée : un utilisateur avancé peut analyser plus facilement le rendu technique du document."));
  if (!cfg.watermark) risks.push(tr("Watermark désactivé : l'identification visuelle du lecteur est moins dissuasive."));
  if (!cfg.require_email) risks.push(tr("Email non exigé : l'accès est moins rattaché à une identité vérifiable."));
  if (!cfg.code_required) risks.push(tr("Code d'accès désactivé : toute personne ayant le lien peut ouvrir le document."));
  return risks;
}

// Durée de vie du code : heures (1 à 24) puis jours
export const CODE_TTL_OPTIONS = [
  { label: tr("1 heure"), minutes: 60 },
  { label: tr("2 heures"), minutes: 120 },
  { label: tr("3 heures"), minutes: 180 },
  { label: tr("6 heures"), minutes: 360 },
  { label: tr("12 heures"), minutes: 720 },
  { label: tr("24 heures"), minutes: 1440 },
  { label: tr("2 jours"), minutes: 2880 },
  { label: tr("3 jours"), minutes: 4320 },
  { label: tr("7 jours"), minutes: 10080 },
  { label: tr("Sans expiration"), minutes: 0 },
];

export const EXPIRY_OPTIONS = [
  { value: "1", label: tr("1 jour") }, { value: "3", label: tr("3 jours") }, { value: "7", label: tr("7 jours") },
  { value: "14", label: tr("14 jours") }, { value: "30", label: tr("30 jours") }, { value: "90", label: tr("90 jours") },
  { value: "0", label: tr("Aucune expiration") },
];

export const MAX_VIEWS_OPTIONS = [
  { value: "0", label: tr("Illimité") }, { value: "1", label: tr("1 consultation") }, { value: "3", label: tr("3 consultations") },
  { value: "5", label: tr("5 consultations") }, { value: "10", label: tr("10 consultations") }, { value: "25", label: tr("25 consultations") },
];

// Une valeur venue d'un modèle peut sortir des choix proposés : elle est ajoutée à la liste pour rester lisible.
export function withValueOption(options, value, labelFor) {
  if (options.some((o) => o.value === value)) return options;
  return [...options, { value, label: labelFor(value) }];
}

export function formatMinutes(m) {
  const n = Number(m) || 0;
  if (!n) return tr("Sans expiration");
  if (n % 1440 === 0) return `${n / 1440} jour${n / 1440 > 1 ? "s" : ""}`;
  if (n % 60 === 0) return `${n / 60} heure${n / 60 > 1 ? "s" : ""}`;
  return `${n} minute${n > 1 ? "s" : ""}`;
}

export const DEFAULT_PROTECTION_CONFIG = {
  recipient_email: "", recipient_first_name: "", recipient_last_name: "",
  expires_in_days: 7,
  watermark: true, watermark_text: "CONFIDENTIEL REVONE",
  wm_config: { size: "medium", opacity: 0.5, rotation: -30, pattern: "tiled" },
  block_download: true, block_copy: true, block_print: true,
  block_screenshot: true, block_devtools: true,
  require_email: true, geo_lock: false, max_views: 0, stego_combination: true,
  code_required: true, code_ttl_minutes: 1440,
  allow_request: true, // Le lecteur peut faire une demande d'autorisation
};

// Réglages acceptés par un modèle de protection (le serveur assainit et ignore le reste)
export const TEMPLATE_BOOL_KEYS = [
  "block_download", "block_print", "block_copy", "block_screenshot", "block_devtools", "watermark", "geo_lock",
  "allow_request", "code_required", "require_email", "stego_combination",
];
export const TEMPLATE_NUMBER_KEYS = ["max_views", "expires_in_days", "code_ttl_minutes"];
export const TEMPLATE_KEYS = [...TEMPLATE_BOOL_KEYS, ...TEMPLATE_NUMBER_KEYS, "watermark_text"];
export const TEMPLATE_NAME_MAX = 80;
export const TEMPLATE_DESCRIPTION_MAX = 200;
export const TEMPLATE_LIMIT = 50;

export function templateSettingsFrom(cfg) {
  const out = {};
  for (const k of TEMPLATE_BOOL_KEYS) out[k] = !!cfg[k];
  for (const k of TEMPLATE_NUMBER_KEYS) out[k] = Math.max(0, Math.floor(Number(cfg[k]) || 0));
  out.watermark_text = String(cfg.watermark_text || "");
  return out;
}

// Applique les réglages d'un modèle au formulaire ; le destinataire et la mise en forme du watermark sont conservés.
export function applyTemplateSettings(cfg, settings) {
  const next = { ...cfg };
  const s = settings && typeof settings === "object" ? settings : {};
  for (const k of TEMPLATE_BOOL_KEYS) if (k in s) next[k] = !!s[k];
  for (const k of TEMPLATE_NUMBER_KEYS) if (k in s) next[k] = Math.max(0, Math.floor(Number(s[k]) || 0));
  if ("watermark_text" in s) next.watermark_text = String(s.watermark_text || "");
  return next;
}

export function defaultTemplateSettings() {
  return templateSettingsFrom(DEFAULT_PROTECTION_CONFIG);
}

// Vrai si le formulaire porte encore exactement les réglages du modèle.
export function matchesTemplate(cfg, settings) {
  const current = templateSettingsFrom(cfg);
  const wanted = templateSettingsFrom(applyTemplateSettings(cfg, settings));
  return TEMPLATE_KEYS.every((k) => current[k] === wanted[k]);
}

/* Recherche */

// Normalisation pour une recherche insensible à la casse et aux accents
export const normalizeSearch = (s) => String(s || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

export function matchesFileSearch(row, query) {
  const q = normalizeSearch(query);
  if (!q) return true;
  const hay = normalizeSearch([row.display_name, row.original_name, row.file_type, ...(Array.isArray(row.tags) ? row.tags : [])].filter(Boolean).join(" "));
  return q.split(/\s+/).every((part) => hay.includes(part));
}

/* Import : limites et erreurs */

export function isAbortError(err) {
  return err?.name === "AbortError";
}

// Contrôle avant envoi : renvoie { title, message } si le fichier doit être refusé, sinon null.
export function checkUploadSize(file, limits) {
  if (!file) return null;
  if (!file.size) {
    return { title: tr("FICHIER VIDE"), message: tr("« {p0} » ne contient aucune donnée : il ne peut pas être importé.", { p0: file.name }) };
  }
  if (limits?.maxUploadBytes && file.size > limits.maxUploadBytes) {
    return {
      title: tr("FICHIER TROP VOLUMINEUX"),
      message: tr("« {p0} » pèse {p1}. La taille maximale par fichier est de {p2}.", { p0: file.name, p1: formatBytes(file.size), p2: formatBytes(limits.maxUploadBytes) }),
    };
  }
  if (limits?.quotaBytes > 0 && limits.remainingBytes != null && file.size > limits.remainingBytes) {
    return {
      title: tr("ESPACE DE STOCKAGE INSUFFISANT"),
      message: tr("« {p0} » pèse {p1} et il reste {p2} sur votre espace ({p3} au total). Supprimez des fichiers ou contactez votre administrateur.", { p0: file.name, p1: formatBytes(file.size), p2: formatBytes(limits.remainingBytes), p3: formatBytes(limits.quotaBytes) }),
    };
  }
  return null;
}

// Traduction des refus du serveur en message clair.
export function describeUploadError(err, limits) {
  const extra = err?.data?.error || {};
  if (err?.status === 0 || err?.code === "network") {
    return { title: tr("CONNEXION INTERROMPUE"), message: tr("La connexion au serveur a été perdue pendant l'envoi. Vérifiez votre connexion internet puis réessayez.") };
  }
  if (err?.status === 413 && err?.code === "quota_exceeded") {
    const used = extra.used_bytes ?? limits?.usedBytes;
    const quota = extra.quota_bytes ?? limits?.quotaBytes;
    return {
      title: tr("ESPACE DE STOCKAGE INSUFFISANT"),
      message: used != null && quota
        ? tr("Votre espace ne peut pas accueillir ce fichier : {p0} utilisés sur {p1}. Supprimez des fichiers ou contactez votre administrateur.", { p0: formatBytes(used), p1: formatBytes(quota) })
        : tr("Votre espace de stockage est insuffisant pour ce fichier. Supprimez des fichiers ou contactez votre administrateur."),
    };
  }
  if (err?.status === 413) {
    const max = extra.max_bytes ?? limits?.maxUploadBytes;
    return {
      title: tr("FICHIER TROP VOLUMINEUX"),
      message: max ? tr("Le serveur a refusé ce fichier : la taille maximale par fichier est de {p0}.", { p0: formatBytes(max) }) : tr("Le serveur a refusé ce fichier : il dépasse la taille maximale autorisée."),
    };
  }
  if (err?.status === 507 || err?.code === "storage_full") {
    return { title: tr("STOCKAGE SATURÉ"), message: tr("Le stockage du serveur est momentanément saturé. L'équipe technique a été prévenue ; réessayez plus tard.") };
  }
  return { title: tr("IMPORT IMPOSSIBLE"), message: err?.message || tr("Échec de l'import du fichier.") };
}
