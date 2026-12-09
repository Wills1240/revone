import { useEffect, useRef } from "react";

export default function NetworkTreeSVG({ className }) {
  const ref = useRef(null);
  // Les animations ne tournent que lorsque le graphe est visible : le défilement reste fluide
  useEffect(() => {
    const svg = ref.current;
    if (!svg?.pauseAnimations) return undefined;
    const io = new IntersectionObserver(([e]) => (e.isIntersecting ? svg.unpauseAnimations() : svg.pauseAnimations()));
    io.observe(svg);
    return () => io.disconnect();
  }, []);
  return (
    <svg ref={ref} viewBox="0 0 600 600" className={className} xmlns="http://www.w3.org/2000/svg" style={{ width: "100%", height: "100%" }}>
      <defs>
        <radialGradient id="goldGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="rgba(201,168,76,0.4)" />
          <stop offset="100%" stopColor="rgba(201,168,76,0)" />
        </radialGradient>
      </defs>
      {Array.from({ length: 12 }).map((_, y) =>
        Array.from({ length: 12 }).map((_, x) => (
          <circle key={`${x}-${y}`} cx={50 + x * 45} cy={50 + y * 45} r={1} fill="rgba(26,26,26,0.08)" />
        ))
      )}
      <circle cx="300" cy="300" r="80" fill="url(#goldGlow)">
        <animate attributeName="r" values="60;90;60" dur="3s" repeatCount="indefinite" />
      </circle>
      {[
        [300, 300, 130, 160], [300, 300, 470, 150], [300, 300, 140, 440], [300, 300, 470, 440],
        [300, 300, 300, 100], [300, 300, 90, 300], [300, 300, 510, 300], [300, 300, 300, 510],
      ].map(([x1, y1, x2, y2], i) => (
        <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgba(201,168,76,0.5)" strokeWidth="1" strokeDasharray="400" strokeDashoffset="400"
          style={{ animation: `dash 1.4s ${i * 0.25}s ease forwards` }} />
      ))}
      <polygon points="300,265 330,282 330,318 300,335 270,318 270,282" fill="#C9A84C" stroke="#A8892A" strokeWidth="1.5">
        <animate attributeName="opacity" values="1;0.7;1" dur="2s" repeatCount="indefinite" />
      </polygon>
      {[
        { cx: 130, cy: 160, color: "#1E7A41", delay: 0.5 },
        { cx: 470, cy: 150, color: "#1E7A41", delay: 0.7 },
        { cx: 140, cy: 440, color: "#C07A00", delay: 0.9 },
        { cx: 470, cy: 440, color: "#C0392B", delay: 1.1 },
        { cx: 300, cy: 100, color: "#1E7A41", delay: 1.3 },
        { cx: 90, cy: 300, color: "#1E7A41", delay: 1.5 },
        { cx: 510, cy: 300, color: "#C07A00", delay: 1.7 },
        { cx: 300, cy: 510, color: "#1E7A41", delay: 1.9 },
      ].map((n, i) => (
        <g key={i} style={{ opacity: 0, animation: `fadeIn 0.4s ${n.delay}s ease forwards` }}>
          <circle cx={n.cx} cy={n.cy} r="10" fill={n.color} opacity="0.25" />
          <circle cx={n.cx} cy={n.cy} r="5" fill={n.color} />
        </g>
      ))}
      <style>{`@keyframes dash { to { stroke-dashoffset: 0; } }`}</style>
    </svg>
  );
}