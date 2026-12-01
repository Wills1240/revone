import { Mail, UserPlus, ShieldCheck, Eye, Bell, CheckCheck, XCircle } from "lucide-react";
import { groupOf, GROUP_LABELS, timeAgo } from "@/lib/alertTypes";

const ICONS = { request: Mail, collaboration: UserPlus, authorization: ShieldCheck, activity: Eye, system: Bell };

export function iconFor(a) {
  if (a.type === "access_rejected") return XCircle;
  if (a.type === "access_approved") return CheckCheck;
  return ICONS[groupOf(a)] || Bell;
}

// Ligne de notification : même langage visuel que le reste de la plateforme (or / encre / filets fins)
export default function NotificationItem({ a, onClick, compact = false, right = null }) {
  const Icon = iconFor(a);
  const unread = !a.is_read;
  return (
    <div onClick={onClick} role="button" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && onClick?.()}
      className="group flex items-start gap-3 cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
      style={{ padding: compact ? "12px 16px" : "16px 20px", borderBottom: "1px solid var(--rv-border)", borderLeft: `3px solid ${unread ? "var(--gold)" : "transparent"}` }}>
      <span className="flex items-center justify-center flex-shrink-0"
        style={{ width: 34, height: 34, borderRadius: 17, background: unread ? "var(--gold-subtle)" : "var(--bg-base)", border: "1px solid var(--rv-border)", color: unread ? "var(--gold-dark)" : "var(--text-muted)" }}>
        <Icon size={15} />
      </span>
      <div className="flex-1 min-w-0" style={{ opacity: unread ? 1 : 0.7 }}>
        <div className="flex items-center gap-2">
          <span className="font-display text-[12px] truncate" style={{ color: "var(--text-primary)" }}>{a.title}</span>
          {unread && <span style={{ width: 6, height: 6, borderRadius: 3, background: "var(--gold)", flexShrink: 0 }} />}
        </div>
        {a.message && <p className={`font-body text-[12px] mt-0.5 ${compact ? "line-clamp-2" : ""}`} style={{ color: "var(--text-secondary)" }}>{a.message}</p>}
        <div className="mt-1 flex items-center gap-2">
          <span className="label-tech" style={{ color: "var(--text-muted)", fontSize: 9 }}>{GROUP_LABELS[groupOf(a)] || "Système"}</span>
          <span className="label-tech" style={{ color: "var(--text-muted)", fontSize: 9 }}>· {timeAgo(a.created_date)}</span>
        </div>
      </div>
      {right}
    </div>
  );
}
