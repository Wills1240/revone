// Vocabulaire commun de l'espace équipe : statut d'une invitation et permissions accordées à un associé.
import { Ban, Check, CheckCircle2, Clock, Fingerprint, Hourglass, Shield, X, XCircle } from "lucide-react";
import { LOCALE } from "@/i18n";
import StatusChip from "./StatusChip";
import { tr } from "@/i18n";

export const INVITE_TTL_DAYS = 14; // une invitation non acceptée expire au bout de 14 jours (règle du serveur)
const DAY = 86400000;

export const PERMISSIONS = [
  { key: "can_protect", label: tr("Protéger et partager"), short: tr("Protéger"), icon: Shield, desc: tr("Crée des liens protégés pour le document.") },
  { key: "can_approve_requests", label: tr("Approuver les demandes"), short: tr("Approuver"), icon: CheckCircle2, desc: tr("Accepte ou rejette les demandes d'accès, de téléchargement et d'impression.") },
  { key: "can_view_combination", label: tr("Voir l'empreinte invisible"), short: tr("Empreinte"), icon: Fingerprint, desc: tr("Consulte l'empreinte invisible propre à chaque destinataire.") },
];

export const collabName = (c) => [c?.collaborator_first_name, c?.collaborator_last_name].filter(Boolean).join(" ").trim() || c?.collaborator_email || tr("Associé");

const ORDER = { accepted: 0, pending: 1, expired: 2, rejected: 3, revoked: 4 };

export function invitationState(c) {
  if (c?.status === "accepted") return { key: "accepted", label: tr("ACTIF"), tone: "emerald", icon: CheckCircle2 };
  if (c?.status === "rejected") return { key: "rejected", label: tr("REFUSÉE"), tone: "crimson", icon: XCircle };
  if (c?.status === "revoked") return { key: "revoked", label: tr("ACCÈS RETIRÉ"), tone: "muted", icon: Ban };
  const sent = Date.parse(c?.invited_at || c?.created_date || "");
  if (sent && Date.now() - sent > INVITE_TTL_DAYS * DAY) return { key: "expired", label: tr("EXPIRÉE"), tone: "amber", icon: Hourglass };
  return { key: "pending", label: tr("EN ATTENTE"), tone: "gold", icon: Clock };
}
export const byInvitationState = (a, b) => (ORDER[invitationState(a).key] ?? 9) - (ORDER[invitationState(b).key] ?? 9) || collabName(a).localeCompare(collabName(b), "fr");

// Phrase de contexte sous le statut (dates de l'invitation)
export function invitationDetail(c) {
  const d = (v) => (v ? new Date(v).toLocaleDateString(LOCALE, { day: "numeric", month: "long", year: "numeric" }) : "");
  const s = invitationState(c);
  const sent = c?.invited_at || c?.created_date;
  if (s.key === "accepted") return c.accepted_at ? tr("Associé depuis le {p0}", { p0: d(c.accepted_at) }) : tr("Invitation acceptée");
  if (s.key === "rejected") return c.accepted_at ? tr("Invitation refusée le {p0}", { p0: d(c.accepted_at) }) : tr("Invitation refusée");
  if (s.key === "revoked") return tr("Accès retiré par le propriétaire");
  if (s.key === "expired") return sent ? tr("Envoyée le {p0}, sans réponse depuis {p1} jours", { p0: d(sent), p1: INVITE_TTL_DAYS }) : tr("Invitation expirée");
  if (!sent) return tr("Invitation envoyée");
  const left = Math.max(1, Math.ceil((Date.parse(sent) + INVITE_TTL_DAYS * DAY - Date.now()) / DAY));
  return tr("Envoyée le {p0}, valable encore {p1} jour{p2}", { p0: d(sent), p1: left, p2: left > 1 ? "s" : "" });
}

export function InvitationChip({ collab }) {
  const s = invitationState(collab);
  return <StatusChip tone={s.tone} icon={s.icon}>{s.label}</StatusChip>;
}

// Les trois permissions, accordées ou non, toujours affichées dans le même ordre (lecture d'un coup d'œil)
export function PermissionList({ permissions, compact = false, className = "" }) {
  const perms = permissions || {};
  return (
    <ul className={`flex flex-wrap gap-1.5 ${className}`} aria-label={tr("Permissions")}>
      {PERMISSIONS.map((p) => {
        const on = !!perms[p.key];
        const Icon = on ? Check : X;
        return (
          <li key={p.key} title={`${p.label} : ${on ? tr("autorisé") : tr("non autorisé")}`}
            className="inline-flex items-center gap-1.5 px-2 py-1 font-body text-[12px] whitespace-nowrap"
            style={{ borderRadius: "var(--r-pill)", background: on ? "var(--emerald-bg)" : "var(--bg-surface)", color: on ? "var(--text-primary)" : "var(--text-muted)" }}>
            <Icon size={12} aria-hidden style={{ color: on ? "var(--emerald)" : "var(--text-muted)" }} />
            <span>{compact ? p.short : p.label}</span>
            <span className="sr-only">{on ? tr(" : autorisé") : tr(" : non autorisé")}</span>
          </li>
        );
      })}
    </ul>
  );
}
