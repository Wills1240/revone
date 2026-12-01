// Pastille d'état : texte coloré sur fond teinté (lisible en thème clair comme en thème sombre, contraste AA).
export const TONES = {
  gold: { fg: "var(--gold-dark)", bg: "var(--gold-subtle)", bd: "var(--border-strong)" },
  emerald: { fg: "var(--emerald)", bg: "var(--emerald-bg)" },
  crimson: { fg: "var(--crimson)", bg: "var(--crimson-bg)" },
  amber: { fg: "var(--amber)", bg: "var(--amber-bg)" },
  ice: { fg: "var(--ice)", bg: "var(--ice-bg)" },
  muted: { fg: "var(--text-secondary)", bg: "var(--bg-elevated)", bd: "var(--rv-border)" },
};

export const toneBorder = (tone) => {
  const t = TONES[tone] || TONES.muted;
  return t.bd || `color-mix(in srgb, ${t.fg} 38%, transparent)`;
};

export default function StatusChip({ tone = "muted", icon: Icon, children, className = "", title }) {
  const t = TONES[tone] || TONES.muted;
  return (
    <span title={title} className={`inline-flex items-center gap-1 font-display uppercase whitespace-nowrap ${className}`}
      style={{ fontSize: 10, letterSpacing: "0.1em", lineHeight: 1.1, padding: "4px 7px", borderRadius: 3, color: t.fg, background: t.bg, border: `1px solid ${toneBorder(tone)}` }}>
      {Icon && <Icon size={11} aria-hidden />}
      {children}
    </span>
  );
}
