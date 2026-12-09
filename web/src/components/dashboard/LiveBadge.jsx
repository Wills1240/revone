import { motion, useReducedMotion } from "framer-motion";
import { LOCALE } from "@/i18n";
import { useRealtimeStatus } from "@/lib/realtime";
import { tr } from "@/i18n";

const STATES = {
  live: { label: tr("EN DIRECT"), color: "var(--emerald)", bg: "var(--emerald-bg)", hint: tr("Les données se mettent à jour à la seconde.") },
  connecting: { label: tr("CONNEXION"), color: "var(--amber)", bg: "var(--amber-bg)", hint: tr("Connexion au flux temps réel en cours.") },
  idle: { label: tr("CONNEXION"), color: "var(--amber)", bg: "var(--amber-bg)", hint: tr("Connexion au flux temps réel en cours.") },
  offline: { label: tr("HORS LIGNE"), color: "var(--crimson)", bg: "var(--crimson-bg)", hint: tr("Flux interrompu : actualisation de secours chaque minute.") },
};

// État du flux temps réel (SSE) : pastille discrète, la pulsation s'arrête si les animations sont réduites.
export default function LiveBadge({ updatedAt }) {
  const status = useRealtimeStatus();
  const reduced = useReducedMotion();
  const s = STATES[status] || STATES.connecting;
  const time = updatedAt ? new Date(updatedAt).toLocaleTimeString(LOCALE, { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : null;
  return (
    <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full" style={{ background: s.bg }}
      title={`${s.hint}${time ? tr(" Dernière mise à jour à {p0}.", { p0: time }) : ""}`}>
      <span className="relative inline-flex w-2 h-2" aria-hidden>
        {status === "live" && !reduced && (
          <motion.span className="absolute inset-0 rounded-full" style={{ background: s.color }}
            animate={{ scale: [1, 2.4], opacity: [0.55, 0] }} transition={{ duration: 1.8, repeat: Infinity, ease: "easeOut" }} />
        )}
        <span className="relative inline-flex w-2 h-2 rounded-full" style={{ background: s.color }} />
      </span>
      <span className="font-display text-[10px] uppercase tracking-[0.15em]" style={{ color: s.color }}>{s.label}</span>
      <span className="sr-only">{s.hint}{time ? tr(" Dernière mise à jour à {p0}.", { p0: time }) : ""}</span>
    </div>
  );
}
