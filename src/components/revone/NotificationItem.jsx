import { Mail, UserPlus, ShieldCheck, Eye, Bell, CheckCheck, XCircle } from "lucide-react";
import { groupOf, GROUP_LABELS, timeAgo } from "@/lib/alertTypes";

const ICONS = { request: Mail, collaboration: UserPlus, authorization: ShieldCheck, activity: Eye, system: Bell };

export function iconFor(a) {
  if (a.type === "access_rejected") return XCircle;
  if (a.type === "access_approved") return CheckCheck;
  return ICONS[groupOf(a)] || Bell;
}

// Ligne de notification : même langage visuel que le reste de la plateforme (or, encre, filets fins).
// La zone principale est un vrai bouton (clavier, lecteur d'écran) ; les actions annexes (« right ») restent à côté,
// jamais imbriquées dans ce bouton.
export default function NotificationItem({ a, onClick, compact = false, right = null }) {
  const Icon = iconFor(a);
  const unread = !a.is_read;
  return (
    <div data-glide-item className="group flex items-stretch transition-colors hover:bg-[var(--bg-hover)]" style={{ borderBottom: "1px solid var(--border-subtle)" }}>
      <button type="button" onClick={onClick}
        className="flex-1 min-w-0 flex items-start gap-3 text-left focus-visible:[outline-offset:-2px]"
        style={{ padding: compact ? "12px 14px" : "16px 20px" }}>
        <span className="flex items-center justify-center flex-shrink-0" aria-hidden
          style={{ width: 34, height: 34, borderRadius: 17, background: unread ? "var(--gold-subtle)" : "var(--bg-base)", border: `1px solid ${unread ? "var(--border-strong)" : "var(--rv-border)"}`, color: unread ? "var(--gold-dark)" : "var(--text-muted)" }}>
          <Icon size={15} />
        </span>
        <span className="rv-glide-shift flex-1 min-w-0">
          <span className="flex items-center gap-2">
            <span className="font-display text-[12px] truncate" style={{ color: unread ? "var(--text-primary)" : "var(--text-secondary)" }}>{a.title}</span>
            {unread && <span aria-hidden style={{ width: 7, height: 7, borderRadius: 4, background: "var(--gold)", flexShrink: 0 }} />}
            {unread && <span className="sr-only">(non lue)</span>}
          </span>
          {a.message && <span className={`block font-body text-[12px] mt-0.5 break-words ${compact ? "line-clamp-2" : ""}`} style={{ color: "var(--text-secondary)" }}>{a.message}</span>}
          <span className="mt-1 flex items-center gap-2">
            <span className="label-tech" style={{ fontSize: 9 }}>{GROUP_LABELS[groupOf(a)] || "Système"}</span>
            <span className="label-tech" style={{ fontSize: 9 }}>{timeAgo(a.created_date)}</span>
          </span>
        </span>
      </button>
      {right && <div className="flex items-center flex-shrink-0 pr-2 md:pr-3">{right}</div>}
    </div>
  );
}
