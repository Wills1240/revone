import { Suspense, lazy, useId, useMemo, useState } from "react";
import { LOCALE } from "@/i18n";
import { Table2, ChartArea } from "lucide-react";
import { dayKey, formatInt, plural, CHART_SERIES as SERIES } from "./eventMeta";
import { tr } from "@/i18n";

// recharts n'est téléchargé qu'au moment d'afficher le tracé
const ActivityAreaChart = lazy(() => import("./ActivityAreaChart"));

export const CHART_DAYS = 7;

// Sept jours calendaires (aujourd'hui compris) : consultations et incidents bloqués par jour.
// « todayKey » (AAAA-MM-JJ, heure locale) fixe le dernier jour de la série.
export function buildDailySeries(events, todayKey = dayKey(new Date())) {
  const days = [];
  const index = new Map();
  for (let i = CHART_DAYS - 1; i >= 0; i--) {
    const d = new Date(`${todayKey}T12:00:00`); d.setDate(d.getDate() - i);
    const row = {
      key: dayKey(d),
      label: d.toLocaleDateString(LOCALE, { weekday: "short", day: "numeric" }).replace(".", ""),
      full: d.toLocaleDateString(LOCALE, { weekday: "long", day: "numeric", month: "long" }),
      views: 0, blocked: 0,
    };
    index.set(row.key, row); days.push(row);
  }
  for (const e of events || []) {
    const row = index.get(dayKey(e.created_date));
    if (!row) continue;
    if (e.event_type === "view") row.views += 1;
    if (e.action_blocked === true) row.blocked += 1;
  }
  return days;
}

export function summarize(days, truncated) {
  const views = days.reduce((n, d) => n + d.views, 0);
  const blocked = days.reduce((n, d) => n + d.blocked, 0);
  if (!views && !blocked) return { views, blocked, text: tr("Aucune consultation ni tentative bloquée sur les 7 derniers jours.") };
  let text = tr("Sur les 7 derniers jours : {p0} et {p1}.", { p0: plural(views, tr("consultation"), tr("consultations")), p1: plural(blocked, tr("incident bloqué"), tr("incidents bloqués")) });
  const peak = days.reduce((best, d) => (d.views > (best?.views || 0) ? d : best), null);
  if (peak && peak.views > 0) text += tr(" Pic de consultations le {p0} ({p1}).", { p0: peak.full, p1: formatInt(peak.views) });
  if (truncated) text += tr(" Calcul établi sur les 5 000 événements les plus récents.");
  return { views, blocked, text };
}

// Graphique d'activité : deux aires (or : consultations, carmin : incidents bloqués), légende, synthèse et tableau.
export default function ActivityChart({ events, now, truncated, className = "" }) {
  const [asTable, setAsTable] = useState(false);
  const uid = useId().replace(/:/g, "");
  const today = dayKey(now);
  const days = useMemo(() => buildDailySeries(events, today), [events, today]);
  const summary = useMemo(() => summarize(days, truncated), [days, truncated]);
  const totals = { views: summary.views, blocked: summary.blocked };
  const empty = !summary.views && !summary.blocked;
  const captionId = `rvd-chart-caption-${uid}`;

  return (
    <section className={`rv-card p-4 md:p-6 flex flex-col min-w-0 ${className}`} aria-labelledby={`rvd-chart-title-${uid}`}>
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <h2 id={`rvd-chart-title-${uid}`} className="label-tech">{tr("ACTIVITÉ SUR 7 JOURS")}</h2>
          <p id={captionId} className="mt-2 font-body text-[13px] max-w-xl" style={{ color: "var(--text-secondary)" }}>{summary.text}</p>
        </div>
        <button type="button" onClick={() => setAsTable((v) => !v)} aria-pressed={asTable} className="btn-secondary inline-flex items-center gap-2 flex-shrink-0"
          style={{ padding: "7px 12px", fontSize: 11 }}>
          {asTable ? <ChartArea size={13} aria-hidden /> : <Table2 size={13} aria-hidden />}
          {asTable ? tr("GRAPHIQUE") : tr("TABLEAU")}
        </button>
      </div>

      <ul className="mt-4 flex items-center gap-5 flex-wrap" aria-label={tr("Légende")}>
        {SERIES.map((s) => (
          <li key={s.key} className="flex items-center gap-2 font-body text-[12px]" style={{ color: "var(--text-secondary)" }}>
            <svg width="20" height="10" viewBox="0 0 20 10" aria-hidden className="flex-shrink-0">
              <line x1="1" y1="5" x2="19" y2="5" stroke={s.color} strokeWidth="2" strokeLinecap="round" />
              {s.key === "blocked" && <circle cx="10" cy="5" r="3.5" fill={s.color} stroke="var(--bg-card)" strokeWidth="1.5" />}
            </svg>
            <span>{s.name}</span>
            <span className="font-display" style={{ color: "var(--text-primary)" }}>{formatInt(totals[s.key])}</span>
          </li>
        ))}
      </ul>

      <div className={asTable ? "mt-4" : "sr-only"}>
        <table className="w-full font-body text-[13px]" aria-describedby={captionId}>
          <caption className="sr-only">{tr("Consultations et incidents bloqués par jour, sur les 7 derniers jours")}</caption>
          <thead>
            <tr className="label-tech text-start">
              <th scope="col" className="py-2 pe-3 font-normal">{tr("Jour")}</th>
              <th scope="col" className="py-2 px-3 font-normal text-end">{tr("Consultations")}</th>
              <th scope="col" className="py-2 ps-3 font-normal text-end">{tr("Incidents bloqués")}</th>
            </tr>
          </thead>
          <tbody>
            {days.map((d) => (
              <tr key={d.key} style={{ borderTop: "1px solid var(--separator)" }}>
                <th scope="row" className="py-2 pe-3 font-body font-normal text-start" style={{ color: "var(--text-primary)", letterSpacing: 0 }}>{d.full.charAt(0).toUpperCase() + d.full.slice(1)}</th>
                <td className="py-2 px-3 text-end tabular-nums" style={{ color: "var(--text-primary)" }}>{formatInt(d.views)}</td>
                <td className="py-2 ps-3 text-end tabular-nums" style={{ color: d.blocked ? "var(--crimson)" : "var(--text-primary)" }}>{formatInt(d.blocked)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {!asTable && (
        <div className="relative mt-3 h-[220px] md:h-[250px]" aria-hidden>
          <Suspense fallback={<div className="rv-skeleton w-full h-full" />}>
            <ActivityAreaChart days={days} muted={empty} />
          </Suspense>
          {empty && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <span className="font-display text-[10px] uppercase tracking-[0.18em] px-3 py-1.5 rounded-full" style={{ color: "var(--text-muted)", background: "var(--bg-surface)" }}>{tr("AUCUNE ACTIVITÉ SUR LA PÉRIODE")}</span>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
