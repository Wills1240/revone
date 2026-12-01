import { useId } from "react";
import { useReducedMotion } from "framer-motion";

// Illustration décorative du réseau de diffusion (accueil, connexion, inscription).
// Couleurs issues des variables du thème : lisible en clair comme en sombre. Animations coupées si l'utilisateur
// limite les mouvements (les animations SVG intégrées ne suivent pas la règle CSS globale).
const NODES = [
  { cx: 130, cy: 160, color: "var(--emerald)", delay: 0.5 },
  { cx: 470, cy: 150, color: "var(--emerald)", delay: 0.7 },
  { cx: 140, cy: 440, color: "var(--amber)", delay: 0.9 },
  { cx: 470, cy: 440, color: "var(--crimson)", delay: 1.1 },
  { cx: 300, cy: 100, color: "var(--emerald)", delay: 1.3 },
  { cx: 90, cy: 300, color: "var(--emerald)", delay: 1.5 },
  { cx: 510, cy: 300, color: "var(--amber)", delay: 1.7 },
  { cx: 300, cy: 510, color: "var(--emerald)", delay: 1.9 },
];

export default function NetworkTreeSVG({ className }) {
  const reduce = useReducedMotion();
  const glowId = `rv-glow-${useId().replace(/:/g, "")}`;
  return (
    <svg viewBox="0 0 600 600" className={className} xmlns="http://www.w3.org/2000/svg" style={{ width: "100%", height: "100%" }} aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id={glowId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" style={{ stopColor: "var(--gold)", stopOpacity: 0.4 }} />
          <stop offset="100%" style={{ stopColor: "var(--gold)", stopOpacity: 0 }} />
        </radialGradient>
      </defs>
      {Array.from({ length: 12 }).map((_, y) =>
        Array.from({ length: 12 }).map((_, x) => (
          <circle key={`${x}-${y}`} cx={50 + x * 45} cy={50 + y * 45} r={1} style={{ fill: "var(--text-primary)", fillOpacity: 0.1 }} />
        ))
      )}
      <circle cx="300" cy="300" r="80" fill={`url(#${glowId})`}>
        {!reduce && <animate attributeName="r" values="60;90;60" dur="3s" repeatCount="indefinite" />}
      </circle>
      {[
        [300, 300, 130, 160], [300, 300, 470, 150], [300, 300, 140, 440], [300, 300, 470, 440],
        [300, 300, 300, 100], [300, 300, 90, 300], [300, 300, 510, 300], [300, 300, 300, 510],
      ].map(([x1, y1, x2, y2], i) => (
        <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} strokeWidth="1"
          strokeDasharray={reduce ? undefined : "400"} strokeDashoffset={reduce ? undefined : "400"}
          style={{ stroke: "var(--gold)", strokeOpacity: 0.55, animation: reduce ? "none" : `rvTreeDash 1.4s ${i * 0.25}s ease forwards` }} />
      ))}
      <polygon points="300,265 330,282 330,318 300,335 270,318 270,282" strokeWidth="1.5" style={{ fill: "var(--gold)", stroke: "var(--gold-dim)" }}>
        {!reduce && <animate attributeName="opacity" values="1;0.7;1" dur="2s" repeatCount="indefinite" />}
      </polygon>
      {NODES.map((n, i) => (
        <g key={i} style={reduce ? undefined : { opacity: 0, animation: `fadeIn 0.4s ${n.delay}s ease forwards` }}>
          <circle cx={n.cx} cy={n.cy} r="10" style={{ fill: n.color, fillOpacity: 0.25 }} />
          <circle cx={n.cx} cy={n.cy} r="5" style={{ fill: n.color }} />
        </g>
      ))}
      <style>{"@keyframes rvTreeDash { to { stroke-dashoffset: 0; } }"}</style>
    </svg>
  );
}
