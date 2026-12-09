import { LOCALE } from "@/i18n";
import { tr } from "@/i18n";
// Classification des alertes, identique à server/alertCategory.js.
//  - INCIDENT     : sécurité / fraude / tentative bloquée (capture, copie, impression sans code, mauvais code, inconnu, etc.)
//  - NOTIFICATION : vie du compte (demandes, validations de code, collaboration, activité de lecture)
export const INCIDENT_TYPES = new Set([
  "screenshot_attempt", "copy_attempt", "print_attempt", "download_attempt", "devtools_open",
  "code_invalid", "unauthorized_attempt", "geo_violation", "access_denied_email", "access_denied",
]);
export const NOTIFICATION_GROUPS = {
  request: ["access_request", "access_approved", "access_rejected"],
  collaboration: ["collaboration_invite", "collaboration_received", "collaboration_accepted", "collaborator_protection"],
  authorization: ["download_authorized", "print_authorized", "screenshot_authorized"],
  activity: ["view"],
};
export const GROUP_LABELS = { request: "Demandes", collaboration: "Collaboration", authorization: "Autorisations", activity: tr("Activité"), system: tr("Système") };

export function alertMeta(a) {
  const type = String(a?.type || "");
  if (INCIDENT_TYPES.has(type) || type.endsWith("_attempt") || a?.severity === "critical") return { category: "incident", group: "incident" };
  for (const [group, types] of Object.entries(NOTIFICATION_GROUPS)) if (types.includes(type)) return { category: "notification", group };
  return { category: "notification", group: "system" };
}
// Les anciennes alertes (sans champ « category ») sont classées à la volée
export const categoryOf = (a) => a?.category || alertMeta(a).category;
export const groupOf = (a) => a?.group || alertMeta(a).group;
export const isIncident = (a) => categoryOf(a) === "incident";
export const isNotification = (a) => categoryOf(a) === "notification";

// Destination au clic sur une notification
export function routeFor(a) {
  if (a?.target_url) return a.target_url;
  switch (groupOf(a)) {
    case "request": return "/requests";
    case "collaboration": return "/files";
    case "authorization": case "activity": return "/history";
    default: return null;
  }
}

export function timeAgo(date) {
  const s = Math.max(0, Math.floor((Date.now() - new Date(date).getTime()) / 1000));
  if (s < 60) return tr("à l'instant");
  if (s < 3600) return `il y a ${Math.floor(s / 60)} min`;
  if (s < 86400) return `il y a ${Math.floor(s / 3600)} h`;
  if (s < 604800) return `il y a ${Math.floor(s / 86400)} j`;
  return new Date(date).toLocaleDateString(LOCALE);
}
export const notifyChanged = () => window.dispatchEvent(new Event("revone:alerts-changed"));
