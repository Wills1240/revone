import { useId } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { relativeTime } from "@/lib/format";
import { formatInt } from "./eventMeta";
import { tr } from "@/i18n";

const SEVERITY = {
  critical: { color: "var(--crimson)", label: tr("Critique") },
  warning: { color: "var(--amber)", label: tr("Avertissement") },
  info: { color: "var(--gold)", label: tr("Information") },
};

// Bandeau des incidents de sécurité non lus (les plus récents) ; une seule ligne apaisée quand il n'y a rien à traiter.
export default function IncidentsPanel({ incidents, total, now, className = "" }) {
  const uid = useId().replace(/:/g, "");
  const titleId = `rvd-inc-${uid}`;

  if (!incidents.length) {
    return (
      <section className={`rv-card px-4 py-3 md:px-6 flex items-center gap-3 flex-wrap ${className}`} aria-labelledby={titleId}>
        <span aria-hidden className="inline-flex items-center justify-center w-8 h-8 rounded-full flex-shrink-0" style={{ background: "var(--emerald-bg)" }}>
          <ShieldCheck size={16} style={{ color: "var(--emerald)" }} />
        </span>
        <h2 id={titleId} className="label-tech">{tr("INCIDENTS À TRAITER")}</h2>
        <p className="font-body text-[13px] flex-1 min-w-[200px]" style={{ color: "var(--text-secondary)" }}>{tr("Aucun incident en attente : toutes les tentatives bloquées ont été examinées.")}</p>
        <Link to="/alerts" className="inline-flex items-center gap-1.5 font-display text-[10px] uppercase tracking-[0.15em] rv-press" style={{ color: "var(--gold-dark)" }}>{tr("HISTORIQUE DES INCIDENTS")}{" "}<ArrowRight size={12} aria-hidden />
        </Link>
      </section>
    );
  }

  const more = Math.max(0, total - incidents.length);
  return (
    <section className={`rv-card p-4 md:p-5 ${className}`} aria-labelledby={titleId}>
      <div className="flex items-center gap-3 flex-wrap mb-3">
        <h2 id={titleId} className="label-tech" style={{ color: "var(--crimson)" }}>{tr("INCIDENTS À TRAITER")}</h2>
        <span className="font-display text-[10px] tracking-[0.1em] px-2 py-0.5 rounded-full" style={{ background: "var(--crimson-bg)", color: "var(--crimson)" }}>
          {formatInt(total)}{" "}{tr("NON LU")}{total > 1 ? tr("S") : ""}
        </span>
        <Link to="/alerts" className="ms-auto inline-flex items-center gap-1.5 font-display text-[10px] uppercase tracking-[0.15em] rv-press" style={{ color: "var(--gold-dark)" }}>
          {more ? tr("TOUT VOIR (+{p0})", { p0: formatInt(more) }) : tr("TOUT VOIR")} <ArrowRight size={12} aria-hidden />
        </Link>
      </div>
      <ul className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
        {incidents.map((a) => {
          const sev = SEVERITY[a.severity] || SEVERITY.info;
          return (
            <li key={a.id} className="p-3 min-w-0" style={{ background: "var(--bg-surface)", boxShadow: `inset 3px 0 0 ${sev.color}`, borderRadius: "var(--r-md)" }}>
              <div className="flex items-baseline gap-2">
                <span className="font-body text-[13px] flex-1 min-w-0 truncate" style={{ color: "var(--text-primary)" }}>{a.title}</span>
                <time dateTime={a.created_date} className="font-body text-[11px] flex-shrink-0" style={{ color: "var(--text-muted)" }}>{relativeTime(a.created_date, now)}</time>
              </div>
              {a.message && <p className="mt-0.5 font-body text-[12px] truncate" title={a.message} style={{ color: "var(--text-secondary)" }}>{a.message}</p>}
              <span className="sr-only">{tr("Gravité :")}{" "}{sev.label}.</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
