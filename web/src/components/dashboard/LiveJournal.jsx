import { forwardRef, useId } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, User, MapPin, FileText } from "lucide-react";
import { EASE_IOS } from "@/lib/motion";
import { relativeTime, formatDateTime } from "@/lib/format";
import { eventMeta, placeLabel, readerOf, TONES } from "./eventMeta";
import { tr } from "@/i18n";

const GLIDE = { duration: 0.55, ease: EASE_IOS };

// Référence transmise à l'élément de liste : AnimatePresence (mode « popLayout ») mesure l'élément qui sort.
const JournalItem = forwardRef(function JournalItem({ event, link, fresh, now }, ref) {
  const meta = eventMeta(event);
  const tone = TONES[meta.tone] || TONES.muted;
  const Icon = meta.icon;
  const reader = readerOf(link);
  const place = placeLabel(event);
  return (
    <motion.li
      ref={ref}
      layout="position"
      initial={{ opacity: 0, x: -18 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, transition: { duration: 0.2 } }}
      transition={GLIDE}
      className="relative"
      style={{ borderTop: "1px solid var(--separator)" }}
    >
      {fresh && (
        // Bref éclat or sur l'élément qui vient d'arriver
        <motion.span aria-hidden className="pointer-events-none absolute inset-0 rounded-rv-md"
          style={{ background: "var(--gold-glow)", boxShadow: "inset 2px 0 0 var(--gold)" }}
          initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ duration: 1.6, delay: 0.5, ease: "easeOut" }} />
      )}
      <div className="relative flex items-start gap-3 py-2.5 px-1">
        <span aria-hidden className="mt-0.5 inline-flex items-center justify-center w-7 h-7 rounded-full flex-shrink-0" style={{ background: tone.bg, color: tone.fg }}>
          <Icon size={13} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-3">
            <span className="font-display text-[11px] uppercase tracking-[0.1em] truncate" style={{ color: meta.tone === "crimson" ? "var(--crimson)" : "var(--text-primary)" }}>
              {meta.label}
            </span>
            <time dateTime={event.created_date} title={formatDateTime(event.created_date, { dateStyle: "medium", timeStyle: "medium" })}
              className="ms-auto flex-shrink-0 font-body text-[11px]" style={{ color: "var(--text-muted)" }}>
              {relativeTime(event.created_date, now)}
            </time>
          </div>
          <div className="mt-0.5 flex items-center gap-x-3 gap-y-0.5 flex-wrap font-body text-[12px] min-w-0" style={{ color: "var(--text-secondary)" }}>
            <span className="inline-flex items-center gap-1 min-w-0 max-w-full">
              <User size={11} aria-hidden className="flex-shrink-0" style={{ color: "var(--gold-dark)" }} />
              <span className="truncate" style={{ color: reader.label ? "var(--text-primary)" : "var(--text-muted)" }}>{reader.label || tr("Lecteur non identifié")}</span>
            </span>
            {place && (
              <span className="inline-flex items-center gap-1 min-w-0 max-w-full">
                <MapPin size={11} aria-hidden className="flex-shrink-0" />
                <span className="truncate">{place}</span>
              </span>
            )}
            {reader.document && (
              <span className="inline-flex items-center gap-1 min-w-0 max-w-full" style={{ color: "var(--text-muted)" }}>
                <FileText size={11} aria-hidden className="flex-shrink-0" />
                <span className="truncate">{reader.document}</span>
              </span>
            )}
          </div>
        </div>
      </div>
    </motion.li>
  );
});

// Journal en direct : un nouvel événement s'insère en haut, les autres glissent à leur place.
export default function LiveJournal({ events, linksById, freshIds, now, className = "" }) {
  const uid = useId().replace(/:/g, "");
  return (
    <section className={`rv-card p-4 md:p-6 flex flex-col min-w-0 ${className}`} aria-labelledby={`rvd-journal-${uid}`}>
      <div className="flex items-center justify-between gap-3 mb-2">
        <h2 id={`rvd-journal-${uid}`} className="label-tech">{tr("JOURNAL EN DIRECT")}</h2>
        <Link to="/history" className="inline-flex items-center gap-1.5 font-display text-[10px] uppercase tracking-[0.15em] rv-press" style={{ color: "var(--gold-dark)" }}>{tr("HISTORIQUE")}{" "}<ArrowRight size={12} aria-hidden />
        </Link>
      </div>
      <ul className="relative" aria-label={tr("Douze derniers événements, du plus récent au plus ancien")}>
        <AnimatePresence initial={false} mode="popLayout">
          {events.map((e) => (
            <JournalItem key={e.id} event={e} link={linksById.get(e.link_id)} fresh={freshIds.has(e.id)} now={now} />
          ))}
        </AnimatePresence>
      </ul>
    </section>
  );
}
