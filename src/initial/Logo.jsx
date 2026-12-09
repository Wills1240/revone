import { Link } from "react-router-dom";
import { RevoneSymbol } from "@/components/revone/Logo";
import { tr } from "@/i18n";

export default function Logo({ size = 20, to = "/", className = "" }) {
  return (
    <Link
      to={to}
      className={`inline-flex items-baseline font-display select-none ${className}`}
      style={{ fontSize: size, letterSpacing: "0.02em" }}
    >
      <span style={{ color: "var(--text-primary)" }}>{tr("REVONE")}</span>
      <RevoneSymbol size={Math.round(size * 0.7)} className="ms-1 self-center" />
    </Link>
  );
}