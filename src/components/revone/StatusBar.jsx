import { useEffect, useState } from "react";

function formatUtc(d) {
  return d.toISOString().substring(11, 19);
}

export default function StatusBar({ eventsToday = 0, incidents = 0 }) {
  const [time, setTime] = useState(() => formatUtc(new Date()));

  useEffect(() => {
    const i = setInterval(() => setTime(formatUtc(new Date())), 1000);
    return () => clearInterval(i);
  }, []);

  return (
    <div
      className="fixed left-0 right-0 z-40 flex items-center px-6 gap-6"
      style={{
        top: 56,
        height: 26,
        background: "var(--bg-surface)",
        borderBottom: "1px solid var(--rv-border)",
        fontFamily: "var(--font-display)",
        fontSize: 10,
        letterSpacing: "0.1em",
        color: "var(--text-muted)",
        textTransform: "uppercase",
      }}
    >
      <span className="flex items-center gap-2">
        <span className="animate-dot-pulse" style={{ width: 7, height: 7, borderRadius: 4, background: "var(--emerald)", display: "inline-block" }} />
        EN SURVEILLANCE
      </span>
      <span style={{ color: "var(--rv-border)" }}>|</span>
      <span>{eventsToday} ÉVÉNEMENTS AUJOURD'HUI</span>
      <span style={{ color: "var(--rv-border)" }}>|</span>
      <span style={{ color: incidents > 0 ? "var(--crimson)" : "inherit" }}>
        {incidents} INCIDENTS
      </span>
      <span className="ml-auto">{time} UTC</span>
    </div>
  );
}