import { useEffect, useState } from "react";
import { useRealtimeStatus } from "@/lib/realtime";

const formatUtc = (d) => d.toISOString().substring(11, 19);

const STATUS = {
  live: { label: "EN SURVEILLANCE · TEMPS RÉEL", color: "var(--emerald)", pulse: true },
  connecting: { label: "CONNEXION AU FLUX…", color: "var(--amber)", pulse: true },
  offline: { label: "RECONNEXION EN COURS", color: "var(--crimson)", pulse: false },
  idle: { label: "EN SURVEILLANCE", color: "var(--emerald)", pulse: true },
};

// Barre d'état sous l'en-tête, alignée sur la zone de contenu.
export default function StatusBar({ eventsToday = 0, incidents = 0 }) {
  const [time, setTime] = useState(() => formatUtc(new Date()));
  const live = STATUS[useRealtimeStatus()] || STATUS.idle;

  useEffect(() => {
    const i = setInterval(() => setTime(formatUtc(new Date())), 1000);
    return () => clearInterval(i);
  }, []);

  return (
    <div className="rv-statusbar mt-1.5 flex items-center px-5 gap-5"
      style={{ height: 28, fontFamily: "var(--font-display)", fontSize: 10, letterSpacing: "0.1em", color: "var(--text-muted)", textTransform: "uppercase" }}>
      <span className="flex items-center gap-2" role="status" aria-live="polite">
        <span className={live.pulse ? "animate-dot-pulse" : ""} style={{ width: 7, height: 7, borderRadius: 4, background: live.color, display: "inline-block" }} aria-hidden />
        {live.label}
      </span>
      <span style={{ color: "var(--rv-border)" }} aria-hidden>|</span>
      <span>{eventsToday} ÉVÉNEMENT{eventsToday > 1 ? "S" : ""} AUJOURD'HUI</span>
      <span style={{ color: "var(--rv-border)" }} aria-hidden>|</span>
      <span style={{ color: incidents > 0 ? "var(--crimson)" : "inherit" }}>
        {incidents} INCIDENT{incidents > 1 ? "S" : ""} NON LU{incidents > 1 ? "S" : ""}
      </span>
      <button type="button" onClick={() => window.dispatchEvent(new CustomEvent("revone:open-palette"))} className="ml-auto hidden lg:inline-flex items-center gap-2 hover:opacity-80" style={{ color: "var(--text-muted)" }}>
        <kbd className="rv-kbd">CTRL K</kbd> COMMANDES
      </button>
      <span className="ml-auto lg:ml-0 tabular-nums">{time} UTC</span>
    </div>
  );
}
