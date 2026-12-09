import { Link } from "react-router-dom";
import { tr } from "@/i18n";

// Symbole officiel REVONE (tracé exact de public/favicon.svg) : trois losanges concentriques
const SYMBOL_PATH = "M500 105L895 500L500 895L105 500ZM500 214.32L785.68 500L500 785.68L214.32 500ZM500 323.64L676.36 500L500 676.36L323.64 500Z";

export function RevoneSymbol({ size = 22, color = "var(--gold)", className = "" }) {
  return (
    <svg width={size} height={size} viewBox="105 105 790 790" className={className} aria-hidden="true" focusable="false" style={{ flexShrink: 0 }}>
      <path fill={color} fillRule="evenodd" d={SYMBOL_PATH} />
    </svg>
  );
}

// Logo : symbole puis nom, alignés sur leur centre
export default function Logo({ size = 20, to = "/", className = "" }) {
  return (
    <Link
      to={to}
      aria-label={tr("REVONE")}
      className={`inline-flex items-center font-display select-none ${className}`}
      style={{ fontSize: size, letterSpacing: "0.02em", gap: Math.round(size * 0.45) }}
    >
      <RevoneSymbol size={Math.round(size * 1.15)} />
      <span style={{ color: "var(--text-primary)", lineHeight: 1 }}>{tr("REVONE")}</span>
    </Link>
  );
}
