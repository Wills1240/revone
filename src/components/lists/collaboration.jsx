// Vocabulaire commun de l'espace équipe : statut d'une invitation et permissions accordées à un associé.
import { Ban, Check, CheckCircle2, Clock, Fingerprint, Hourglass, Shield, X, XCircle } from "lucide-react";
import StatusChip, { toneBorder } from "./StatusChip";

export const INVITE_TTL_DAYS = 14; // une invitation non acceptée expire au bout de 14 jours (règle du serveur)
const DAY = 86400000;

export const PERMISSIONS = [
  { key: "can_protect", label: "Protéger et partager", short: "Protéger", icon: Shield, desc: "Crée des liens protégés pour le document." },
  { key: "can_approve_requests", label: "Approuver les demandes", short: "Approuver", icon: CheckCircle2, desc: "Accepte ou rejette les demandes d'accès, de téléchargement et d'impression." },
  { key: "can_view_combination", label: "Voir l'empreinte invisible", short: "Empreinte", icon: Fingerprint, desc: "Consulte l'empreinte invisible propre à chaque destinataire." },
];

export const collabName = (c) => [c?.collaborator_first_name, c?.collaborator_last_name].filter(Boolean).join(" ").trim() || c?.collaborator_email || "Associé";

const ORDER = { accepted: 0, pending: 1, expired: 2, rejected: 3, revoked: 4 };

export function invitationState(c) {
  if (c?.status === "accepted") return { key: "accepted", label: "ACTIF", tone: "emerald", icon: CheckCircle2 };
  if (c?.status === "rejected") return { key: "rejected", label: "REFUSÉE", tone: "crimson", icon: XCircle };
  if (c?.status === "revoked") return { key: "revoked", label: "ACCÈS RETIRÉ", tone: "muted", icon: Ban };
  const sent = Date.parse(c?.invited_at || c?.created_date || "");
  if (sent && Date.now() - sent > INVITE_TTL_DAYS * DAY) return { key: "expired", label: "EXPIRÉE", tone: "amber", icon: Hourglass };
  return { key: "pending", label: "EN ATTENTE", tone: "gold", icon: Clock };
}
export const byInvitationState = (a, b) => (ORDER[invitationState(a).key] ?? 9) - (ORDER[invitationState(b).key] ?? 9) || collabName(a).localeCompare(collabName(b), "fr");

// Phrase de contexte sous le statut (dates de l'invitation)
export function invitationDetail(c) {
  const d = (v) => (v ? new Date(v).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : "");
  const s = invitationState(c);
  const sent = c?.invited_at || c?.created_date;
  if (s.key === "accepted") return c.accepted_at ? `Associé depuis le ${d(c.accepted_at)}` : "Invitation acceptée";
  if (s.key === "rejected") return c.accepted_at ? `Invitation refusée le ${d(c.accepted_at)}` : "Invitation refusée";
  if (s.key === "revoked") return "Accès retiré par le propriétaire";
  if (s.key === "expired") return sent ? `Envoyée le ${d(sent)}, sans réponse depuis ${INVITE_TTL_DAYS} jours` : "Invitation expirée";
  if (!sent) return "Invitation envoyée";
  const left = Math.max(1, Math.ceil((Date.parse(sent) + INVITE_TTL_DAYS * DAY - Date.now()) / DAY));
  return `Envoyée le ${d(sent)}, valable encore ${left} jour${left > 1 ? "s" : ""}`;
}

export function InvitationChip({ collab }) {
  const s = invitationState(collab);
  return <StatusChip tone={s.tone} icon={s.icon}>{s.label}</StatusChip>;
}

// Les trois permissions, accordées ou non, toujours affichées dans le même ordre (lecture d'un coup d'œil)
export function PermissionList({ permissions, compact = false, className = "" }) {
  const perms = permissions || {};
  return (
    <ul className={`flex flex-wrap gap-1.5 ${className}`} aria-label="Permissions">
      {PERMISSIONS.map((p) => {
        const on = !!perms[p.key];
        const Icon = on ? Check : X;
        return (
          <li key={p.key} title={`${p.label} : ${on ? "autorisé" : "non autorisé"}`}
            className="inline-flex items-center gap-1.5 px-2 py-1 font-body text-[12px] whitespace-nowrap"
            style={{ borderRadius: 3, background: on ? "var(--emerald-bg)" : "var(--bg-input)", border: `1px solid ${on ? toneBorder("emerald") : "var(--rv-border)"}`, color: on ? "var(--text-primary)" : "var(--text-muted)" }}>
            <Icon size={12} aria-hidden style={{ color: on ? "var(--emerald)" : "var(--text-muted)" }} />
            <span>{compact ? p.short : p.label}</span>
            <span className="sr-only">{on ? " : autorisé" : " : non autorisé"}</span>
          </li>
        );
      })}
    </ul>
  );
}
