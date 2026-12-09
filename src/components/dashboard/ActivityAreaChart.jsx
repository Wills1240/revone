// Tracé recharts du graphique d'activité, chargé à la demande : le reste de la salle de contrôle s'affiche sans l'attendre.
import { useId } from "react";
import { tr } from "@/i18n";
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip } from "recharts";
import { useReducedMotion } from "framer-motion";
import { formatInt, CHART_SERIES as SERIES } from "./eventMeta";

function ChartTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  return (
    <div style={{ background: "var(--bg-elevated)", borderRadius: "var(--r-md)", boxShadow: "var(--shadow-float)", padding: "10px 12px", minWidth: 180 }}>
      <div className="label-tech mb-2" style={{ color: "var(--text-secondary)" }}>{row.full}</div>
      {SERIES.map((s) => (
        <div key={s.key} className="flex items-center gap-2 font-body text-[12px] py-0.5" style={{ color: "var(--text-secondary)" }}>
          <span aria-hidden style={{ width: 8, height: 8, borderRadius: 4, background: s.color, flexShrink: 0 }} />
          <span className="flex-1">{s.name}</span>
          <span className="font-display tabular-nums" style={{ color: "var(--text-primary)" }}>{formatInt(row[s.key])}</span>
        </div>
      ))}
    </div>
  );
}

const tick = { fill: "var(--text-muted)", fontSize: 10, fontFamily: "var(--font-display)", letterSpacing: "0.06em" };
const activeDot = (color) => ({ r: 5, fill: color, stroke: "var(--bg-card)", strokeWidth: 2 });
// Repère des jours avec incidents (second codage de la série carmin, en plus de la couleur) ; rien les jours à zéro
const blockedDot = (p) => (p.payload?.blocked > 0
  ? <circle key={p.key} cx={p.cx} cy={p.cy} r={3.5} fill="var(--crimson)" stroke="var(--bg-card)" strokeWidth={2} />
  : <g key={p.key} />);

// « muted » : aucune donnée sur la période, les séries restent discrètes pour ne pas simuler une activité.
export default function ActivityAreaChart({ days, muted = false }) {
  const reduced = useReducedMotion();
  const uid = useId().replace(/:/g, "");
  const motion = { isAnimationActive: !reduced && !muted, animationDuration: 700, animationEasing: "ease-out" };
  if (muted) {
    return (
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={days} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--rv-border)" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={tick} tickMargin={10} interval={0} padding={{ left: 14, right: 18 }} />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={tick} width={40} domain={[0, 4]} />
          <Area type="monotone" dataKey="views" stroke="var(--border-strong)" strokeWidth={1.5} fill="none" dot={false} activeDot={false} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    );
  }
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={days} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
        <defs>
          <linearGradient id={`rvd-gold-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--gold)" stopOpacity={0.26} />
            <stop offset="100%" stopColor="var(--gold)" stopOpacity={0.02} />
          </linearGradient>
          <linearGradient id={`rvd-crimson-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--crimson)" stopOpacity={0.16} />
            <stop offset="100%" stopColor="var(--crimson)" stopOpacity={0.01} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke="var(--rv-border)" />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tick={tick} tickMargin={10} interval={0} padding={{ left: 14, right: 18 }} />
        <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={tick} width={40} domain={[0, (max) => Math.max(4, max)]} />
        <Tooltip content={<ChartTooltip />} cursor={{ stroke: "var(--border-strong)", strokeWidth: 1 }} isAnimationActive={false} />
        <Area type="monotone" dataKey="views" name="Consultations" stroke="var(--gold)" strokeWidth={2} fill={`url(#rvd-gold-${uid})`}
          strokeLinecap="round" strokeLinejoin="round" dot={false} activeDot={activeDot("var(--gold)")} {...motion} />
        <Area type="monotone" dataKey="blocked" name={tr("Incidents bloqués")} stroke="var(--crimson)" strokeWidth={2} fill={`url(#rvd-crimson-${uid})`}
          strokeLinecap="round" strokeLinejoin="round" dot={blockedDot}
          activeDot={activeDot("var(--crimson)")} {...motion} />
      </AreaChart>
    </ResponsiveContainer>
  );
}
