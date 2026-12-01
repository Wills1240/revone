import { TONES } from "./StatusChip";

// Indicateur chiffré d'une page de liste (libellé, valeur, icône, teinte facultative).
export default function StatTile({ label, value, icon: Icon, tone, hint }) {
  const color = tone ? (TONES[tone] || TONES.muted).fg : "var(--text-primary)";
  return (
    <div className="rv-card p-4 md:p-5 min-w-0">
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="label-tech truncate">{label}</span>
        {Icon && <Icon size={16} aria-hidden style={{ color: tone ? color : "var(--text-secondary)", flexShrink: 0 }} />}
      </div>
      <div className="font-display text-[22px] md:text-[28px] leading-none" style={{ color }}>{value}</div>
      {hint && <div className="font-body text-[12px] mt-2" style={{ color: "var(--text-muted)" }}>{hint}</div>}
    </div>
  );
}
