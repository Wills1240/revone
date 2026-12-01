import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useInView, useReducedMotion } from "framer-motion";
import { Ban, Eye, Link2, Lock, Pause, Play, ScanEye } from "lucide-react";
import { EASE_IOS } from "@/lib/motion";
import { BrandSymbol } from "./BrandMark";

// Démonstration simulée du lecteur sécurisé : document fictif avec filigrane nominatif, tentative de capture
// qui fait apparaître l'écran « CONTENU MASQUÉ », journal dont les lignes arrivent une à une.
// Toutes les données sont fictives. Les mouvements sont des fondus ou des glissements horizontaux.

const READER = "AMINATA KONÉ";
const READER_MAIL = "a.kone@cabinet-exemple.ci";
const WATERMARK = `${READER}  ${READER_MAIL}  01/12/2026 14:32`;

const LOG = [
  { icon: Eye, label: "CONSULTATION", time: "14:32:07", detail: "Abidjan, Côte d'Ivoire", meta: "Chrome, Windows 11", tone: "ok", hash: "3f9a2c" },
  { icon: ScanEye, label: "CAPTURE BLOQUÉE", time: "14:33:41", detail: "Raccourci Win + Maj + S détecté", meta: "Propriétaire alerté", tone: "alert", hash: "b71e04" },
  { icon: Ban, label: "ACCÈS REFUSÉ", time: "14:36:18", detail: "Lagos, Nigeria", meta: "Hors de la zone autorisée", tone: "alert", hash: "0c58d9" },
];

// Chronologie d'une boucle, en millisecondes
const TIMELINE = [
  [900, { lines: 1 }],
  [2700, { keys: true }],
  [3500, { cover: true, lines: 2 }],
  [6300, { cover: false, keys: false }],
  [7600, { lines: 3 }],
  [11800, "reset"],
];
const INITIAL = { lines: 0, keys: false, cover: false };
const FINAL = { lines: 3, keys: false, cover: false };

const toneColor = (tone) => (tone === "ok" ? "var(--emerald)" : "var(--crimson)");
const toneBg = (tone) => (tone === "ok" ? "var(--emerald-bg)" : "var(--crimson-bg)");

export default function HeroDemo() {
  const reduce = useReducedMotion();
  const rootRef = useRef(null);
  const inView = useInView(rootRef, { margin: "-10% 0px -10% 0px" });
  const [playing, setPlaying] = useState(true);
  const [pageVisible, setPageVisible] = useState(true);
  const [state, setState] = useState(INITIAL);
  const [cycle, setCycle] = useState(0);

  useEffect(() => {
    const onVis = () => setPageVisible(document.visibilityState !== "hidden");
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  const running = !reduce && playing && inView && pageVisible;

  useEffect(() => {
    if (!running) return undefined;
    setState(INITIAL);
    const timers = TIMELINE.map(([at, patch]) => window.setTimeout(() => {
      if (patch === "reset") { setState(INITIAL); setCycle((c) => c + 1); }
      else setState((s) => ({ ...s, ...patch }));
    }, at));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [running, cycle]);

  const view = reduce ? FINAL : state;

  return (
    <figure ref={rootRef} className="relative w-full max-w-[560px] mx-auto lg:mx-0 lg:ml-auto">
      <figcaption className="sr-only">
        Démonstration simulée du lecteur sécurisé REVONE : un document confidentiel s'affiche avec un filigrane au nom de sa lectrice.
        Une tentative de capture d'écran est détectée, le contenu est aussitôt masqué et le propriétaire alerté.
        Le journal enregistre une consultation à Abidjan, la capture bloquée, puis un accès refusé depuis Lagos.
      </figcaption>

      <div aria-hidden="true">
        <ReaderFrame view={view} />
        <JournalCard lines={view.lines} />
      </div>

      <div className="mt-3 flex items-center justify-between gap-3 px-1">
        <span className="font-display text-[10px] uppercase tracking-[0.14em]" style={{ color: "var(--text-muted)" }}>
          ◈ Démonstration, données fictives
        </span>
        {!reduce && (
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            aria-label={playing ? "Mettre la démonstration en pause" : "Reprendre la démonstration"}
            className="rv-press inline-flex items-center gap-1.5 px-2.5 py-1.5 font-display text-[10px] uppercase tracking-[0.12em]"
            style={{ color: "var(--text-secondary)", border: "1px solid var(--rv-border)", borderRadius: 999, background: "var(--bg-elevated)" }}
          >
            {playing ? <Pause size={12} aria-hidden /> : <Play size={12} aria-hidden />}
            {playing ? "Pause" : "Reprendre"}
          </button>
        )}
      </div>
    </figure>
  );
}

// ─── Fenêtre du lecteur ──────────────────────────────────────────────────────
function ReaderFrame({ view }) {
  return (
    <div className="relative overflow-hidden" style={{ background: "var(--bg-elevated)", border: "1px solid var(--rv-border)", borderRadius: 14, boxShadow: "var(--shadow-lg)" }}>
      <div className="flex items-center justify-between gap-3 px-3.5 sm:px-4 py-3" style={{ borderBottom: "1px solid var(--rv-border)" }}>
        <div className="flex items-center gap-2 min-w-0">
          <Lock size={13} style={{ color: "var(--gold-dark)" }} />
          <span className="font-display text-[10px] sm:text-[11px] uppercase tracking-[0.1em] truncate" style={{ color: "var(--text-primary)" }}>
            Protocole_Lagune.pdf
          </span>
        </div>
        <span className="inline-flex items-center gap-1.5 flex-shrink-0 px-2 py-1 font-display text-[9px] sm:text-[10px] uppercase tracking-[0.12em]"
          style={{ color: "var(--emerald)", background: "var(--emerald-bg)", borderRadius: 999 }}>
          <span className="w-1.5 h-1.5 rounded-full animate-dot-pulse" style={{ background: "var(--emerald)" }} />
          Protection active
        </span>
      </div>

      <div className="p-3 sm:p-4 pb-4 lg:pb-10" style={{ background: "var(--bg-surface)" }}>
        <div className="relative overflow-hidden h-[236px] sm:h-[290px]" style={{ background: "var(--viewer-paper)", borderRadius: 6, boxShadow: "var(--shadow-sm)" }}>
          <DocumentMock />
          <Watermark />
          <KeysChip visible={view.keys} />
          <CaptureCover visible={view.cover} />
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {["Filigrane nominatif", "Capture surveillée", "Impression restreinte"].map((t) => (
            <span key={t} className="px-2 py-1 font-display text-[9px] uppercase tracking-[0.1em]"
              style={{ color: "var(--text-secondary)", border: "1px solid var(--rv-border)", borderRadius: 3, background: "var(--bg-elevated)" }}>
              {t}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

// Maquette de document : papier blanc dans les deux thèmes (couleurs propres au document)
function DocumentMock() {
  const ink = "#1A1A1A";
  const soft = "#6B675F";
  const bar = "rgba(26,26,26,0.10)";
  return (
    <div className="absolute inset-0 p-4 sm:p-6 select-none">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="font-display text-[9px] uppercase tracking-[0.18em]" style={{ color: soft }}>Projet Lagune</div>
          <div className="mt-1 font-display text-[13px] sm:text-[15px] uppercase" style={{ color: ink, letterSpacing: "0.04em" }}>Protocole d'accord</div>
        </div>
        <span className="flex-shrink-0 px-1.5 py-0.5 font-display text-[8px] sm:text-[9px] uppercase tracking-[0.16em]"
          style={{ color: "#B03224", border: "1px solid #B03224", borderRadius: 2 }}>
          Confidentiel
        </span>
      </div>
      <div className="mt-4 space-y-2">
        {[96, 88, 92, 64].map((w, i) => <div key={i} className="h-[6px] rounded-full" style={{ width: `${w}%`, background: bar }} />)}
      </div>
      <div className="mt-4 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 font-body text-[10px] sm:text-[11px]" style={{ color: ink }}>
        <span style={{ color: soft }}>Valorisation retenue</span><span className="font-display">4,2 Md FCFA</span>
        <span style={{ color: soft }}>Participation cédée</span><span className="font-display">35 %</span>
        <span style={{ color: soft }}>Signature prévue</span><span className="font-display">15/01/2027</span>
      </div>
      <div className="mt-4 space-y-2">
        {[90, 94, 70].map((w, i) => <div key={i} className="h-[6px] rounded-full" style={{ width: `${w}%`, background: bar }} />)}
      </div>
      <div className="hidden sm:grid mt-5 grid-cols-2 gap-6">
        {["Pour le cédant", "Pour l'acquéreur"].map((t) => (
          <div key={t}>
            <div className="font-body text-[9px]" style={{ color: soft }}>{t}</div>
            <div className="mt-3 h-px" style={{ background: "rgba(26,26,26,0.25)" }} />
          </div>
        ))}
      </div>
    </div>
  );
}

// Filigrane nominatif en mosaïque, incliné comme dans le lecteur réel
function Watermark() {
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none">
      <div className="absolute flex flex-col justify-center gap-9 sm:gap-11" style={{ inset: "-40%", transform: "rotate(-26deg)" }}>
        {Array.from({ length: 9 }).map((_, i) => (
          <div key={i} className="whitespace-nowrap font-body font-bold text-[10px] sm:text-[11px]"
            style={{ color: "rgba(120,75,0,0.24)", letterSpacing: "0.18em", marginLeft: i % 2 ? -90 : 0 }}>
            {`${WATERMARK}     ${WATERMARK}     ${WATERMARK}`}
          </div>
        ))}
      </div>
    </div>
  );
}

// Raccourci de capture simulé
function KeysChip({ visible }) {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="keys"
          initial={{ opacity: 0, x: 18 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.5, ease: EASE_IOS }}
          className="absolute right-3 top-3 z-10 flex items-center gap-1 px-2 py-1.5"
          style={{ background: "rgba(20,20,20,0.86)", borderRadius: 6, boxShadow: "0 6px 18px rgba(0,0,0,0.25)" }}
        >
          {["Win", "Maj", "S"].map((k, i) => (
            <span key={k} className="flex items-center gap-1">
              {i > 0 && <span className="font-display text-[10px]" style={{ color: "#B9B5AD" }}>+</span>}
              <span className="px-1.5 py-0.5 font-display text-[10px]" style={{ color: "#EDEBE6", border: "1px solid rgba(237,235,230,0.35)", borderBottomWidth: 2, borderRadius: 3 }}>{k}</span>
            </span>
          ))}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// Écran noir « CONTENU MASQUÉ », reproduction de celui du lecteur
function CaptureCover({ visible }) {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="cover"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22, ease: EASE_IOS }}
          className="absolute inset-0 z-20 flex flex-col items-center justify-center text-center px-6"
          style={{ background: "#050505" }}
        >
          <BrandSymbol size={38} />
          <motion.div
            initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.5, ease: EASE_IOS, delay: 0.08 }}
            className="mt-4 font-display text-[12px] sm:text-[14px] uppercase" style={{ color: "#EDEBE6", letterSpacing: "0.28em" }}
          >
            Contenu masqué
          </motion.div>
          <div className="mt-3 h-px w-24" style={{ background: "linear-gradient(90deg, transparent, #C9A84C, transparent)" }} />
          <div className="mt-3 font-body text-[11px] sm:text-[12px]" style={{ color: "#B9B5AD" }}>Tentative de capture d'écran détectée</div>
          <div className="mt-2 font-display text-[9px] sm:text-[10px] uppercase tracking-[0.15em]" style={{ color: "#C9A84C" }}>Propriétaire notifié</div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ─── Journal ─────────────────────────────────────────────────────────────────
function JournalCard({ lines }) {
  return (
    <div className="relative z-10 mt-3 lg:-mt-7 lg:ml-14 lg:mr-0"
      style={{ background: "var(--bg-card)", border: "1px solid var(--rv-border)", borderRadius: 12, boxShadow: "var(--shadow-lg)" }}>
      <div className="flex items-center justify-between gap-3 px-3.5 sm:px-4 py-2.5" style={{ borderBottom: "1px solid var(--rv-border)" }}>
        <span className="font-display text-[10px] uppercase tracking-[0.14em]" style={{ color: "var(--text-secondary)" }}>Journal de consultation</span>
        <span className="inline-flex items-center gap-1 font-display text-[9px] uppercase tracking-[0.12em]" style={{ color: "var(--gold-dark)" }}>
          <Link2 size={11} /> Chaîné SHA-256
        </span>
      </div>
      <ol className="relative px-3.5 sm:px-4 min-h-[216px] sm:min-h-[222px]">
        <AnimatePresence initial={false}>
          {lines === 0 && (
            <motion.li key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.4 }}
              className="absolute inset-0 flex items-center justify-center font-display text-[10px] uppercase tracking-[0.14em]" style={{ color: "var(--text-muted)" }}>
              En attente d'événements
            </motion.li>
          )}
          {LOG.slice(0, lines).map((e) => <LogLine key={e.hash} entry={e} />)}
        </AnimatePresence>
      </ol>
    </div>
  );
}

function LogLine({ entry }) {
  const Icon = entry.icon;
  const color = toneColor(entry.tone);
  return (
    <motion.li
      initial={{ opacity: 0, x: 22 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, transition: { duration: 0.3 } }}
      transition={{ duration: 0.65, ease: EASE_IOS }}
      className="flex items-start gap-3 py-2.5"
      style={{ borderBottom: "1px dashed var(--rv-border)" }}
    >
      <span className="mt-0.5 inline-flex items-center justify-center flex-shrink-0 w-7 h-7" style={{ background: toneBg(entry.tone), color, borderRadius: 7 }}>
        <Icon size={14} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="font-display text-[10px] sm:text-[11px] uppercase tracking-[0.1em]" style={{ color }}>{entry.label}</span>
          <span className="font-display text-[10px]" style={{ color: "var(--text-muted)" }}>{entry.time}</span>
        </div>
        <div className="font-body text-[12px] sm:text-[13px] truncate" style={{ color: "var(--text-primary)" }}>{entry.detail}</div>
        <div className="flex items-center justify-between gap-2 font-body text-[11px]" style={{ color: "var(--text-muted)" }}>
          <span className="truncate">{entry.meta}</span>
          <span className="font-display text-[10px] flex-shrink-0">#{entry.hash}</span>
        </div>
      </div>
    </motion.li>
  );
}
