import { Link } from "react-router-dom";

export default function Logo({ size = 20, to = "/", className = "" }) {
  return (
    <Link
      to={to}
      className={`inline-flex items-baseline font-display select-none ${className}`}
      style={{ fontSize: size, letterSpacing: "0.02em" }}
    >
      <span style={{ color: "var(--text-primary)" }}>REVONE</span>
      <span style={{ color: "var(--gold)" }}>◈</span>
    </Link>
  );
}