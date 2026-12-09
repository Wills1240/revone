import { motion, useReducedMotion } from "framer-motion";
import { useRealtimeStatus } from "@/lib/realtime";

const STATES = {
  live: { label: "EN DIRECT", color: "var(--emerald)", bg: "var(--emerald-bg)", hint: "Les données se mettent à jour à la seconde." },
  connecting: { label: "CONNEXION", color: "var(--amber)", bg: "var(--amber-bg)", hint: "Connexion au flux temps réel en cours." },
  idle: { label: "CONNEXION", color: "var(--amber)", bg: "var(--amber-bg)", hint: "Connexion au flux temps réel en cours." },
  offline: { label: "HORS LIGNE", color: "var(--crimson)", bg: "var(--crimson-bg)", hint: "Flux interrompu : actualisation de secours chaque minute." },
};

// État du flux temps réel (SSE) : pastille discrète, la pulsation s'arrête si les animations sont réduites.
export default function LiveBadge({ updatedAt }) {
  const status = useRealtimeStatus();
  const reduced = useReducedMotion();
  const s = STATES[status] || STATES.connecting;
  const time = updatedAt ? new Date(updatedAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : null;
  return (
    <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full" style={{ background: s.bg }}
      title={`${s.hint}${time ? ` Dernière mise à jour à ${time}.` : ""}`}>
      <span className="relative inline-flex w-2 h-2" aria-hidden>
        {status === "live" && !reduced && (
          <motion.span className="absolute inset-0 rounded-full" style={{ background: s.color }}
            animate={{ scale: [1, 2.4], opacity: [0.55, 0] }} transition={{ duration: 1.8, repeat: Infinity, ease: "easeOut" }} />
        )}
        <span className="relative inline-flex w-2 h-2 rounded-full" style={{ background: s.color }} />
      </span>
      <span className="font-display text-[10px] uppercase tracking-[0.15em]" style={{ color: s.color }}>{s.label}</span>
      <span className="sr-only">{s.hint}{time ? ` Dernière mise à jour à ${time}.` : ""}</span>
    </div>
  );
}
