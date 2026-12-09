import { Link } from "react-router-dom";
import { useCountUp } from "./hooks";
import { formatInt } from "./eventMeta";

// Indicateur chiffré : la valeur monte en comptage court ; les lecteurs d'écran reçoivent directement la valeur finale.
export default function KpiTile({ icon: Icon, label, value, sub, tone = "gold", to }) {
  const shown = useCountUp(value);
  const accent = tone === "crimson" ? "var(--crimson)" : tone === "emerald" ? "var(--emerald)" : "var(--gold)";
  const subColor = tone === "crimson" ? "var(--crimson)" : "var(--text-secondary)";
  const body = (
    <>
      {/* Repère de teinte : barre arrondie dessinée dans la carte (aucune bordure) */}
      <span aria-hidden className="absolute start-0 top-4 bottom-4 w-[3px] rounded-r-full" style={{ background: accent }} />
      <div className="flex items-center gap-2 label-tech mb-3">
        {Icon && <Icon size={13} aria-hidden style={{ color: tone === "crimson" ? "var(--crimson)" : "var(--gold-dark)" }} />}
        <span>{label}</span>
      </div>
      <div className="font-display text-[26px] md:text-[38px] leading-none" style={{ color: "var(--text-primary)" }}>
        <span aria-hidden>{formatInt(shown)}</span>
        <span className="sr-only">{formatInt(value)}</span>
      </div>
      {sub && <div className="mt-2 font-body text-[12px] truncate" style={{ color: subColor }}>{sub}</div>}
    </>
  );
  if (to) {
    return (
      <Link to={to} className="rv-card rv-card-press relative block p-4 md:p-5" aria-label={`${label} : ${formatInt(value)}${sub ? `, ${sub}` : ""}`}>
        {body}
      </Link>
    );
  }
  return <div className="rv-card relative p-4 md:p-5">{body}</div>;
}
