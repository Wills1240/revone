// Transition de connexion, façon iOS : un voile dépoli s'installe à l'instant de la validation, l'icône REVONE se pose
// avec un ressort, le prénom s'affiche, une jauge se remplit pendant que la session et l'espace se préparent ; puis le
// voile s'élève et se dissout pour révéler le tableau de bord. L'hôte vit au niveau de l'application : il survit au
// changement de page, donc la navigation se fait en dessous, sans rechargement, sous le voile.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { RevoneSymbol } from "./Logo";
import { tr } from "@/i18n";

const EVENT = "revone:login-transition";
const MIN_MS = 1150;          // durée minimale de la mise en scène
const EASE = [0.32, 0.72, 0, 1]; // courbe iOS commune à tout le système

/**
 * Lance la transition à l'instant du clic. `run(update)` fait le vrai travail (connexion, lecture de la session, navigation) pendant
 * l'animation ; `update({ name })` renseigne le prénom dès qu'il est connu. Si `run` lève une erreur ou renvoie { cancel: true }
 * (double authentification à saisir), le voile se retire sans mise en scène et `onError` reçoit l'erreur.
 * kind : "login" ou "logout".
 */
export function playLoginTransition({ kind = "login", name, run, onError }) {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { kind, name, run, onError } }));
}

export default function LoginTransitionHost() {
  const [state, setState] = useState(null); // { name, phase: "in" | "out" }
  const busy = useRef(false);

  useEffect(() => {
    const onPlay = async (e) => {
      if (busy.current) return;
      busy.current = true;
      const { kind, name, run, onError } = e.detail || {};
      const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      setState({ name: name || "", kind: kind || "login", phase: "in" });
      const wait = new Promise((r) => window.setTimeout(r, reduce ? 200 : MIN_MS));
      let failed = null; let cancelled = false;
      try {
        const [res] = await Promise.all([Promise.resolve(run?.((patch) => setState((s) => (s ? { ...s, ...patch } : s)))), wait]);
        cancelled = !!res?.cancel;
      } catch (err) { failed = err; }
      if (failed || cancelled) {
        // Retrait immédiat : l'écran de connexion reprend la main (erreur ou saisie du code de double authentification)
        setState((s) => (s ? { ...s, phase: "cancel" } : s));
        window.setTimeout(() => { setState(null); busy.current = false; }, 260);
        if (failed) onError?.(failed);
        return;
      }
      setState((s) => (s ? { ...s, phase: "out" } : s));
      window.setTimeout(() => { setState(null); busy.current = false; }, reduce ? 120 : 650);
    };
    window.addEventListener(EVENT, onPlay);
    return () => window.removeEventListener(EVENT, onPlay);
  }, []);

  // Le défilement de la page est figé tant que le voile est là
  useEffect(() => {
    if (!state) return undefined;
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => { document.documentElement.style.overflow = prev; };
  }, [state]);

  return createPortal(
    <AnimatePresence>
      {state && (
        <motion.div
          key="login-veil"
          role="status" aria-live="polite" aria-label={state.kind === "logout" ? tr("Déconnexion en cours") : tr("Connexion en cours")}
          className="fixed inset-0 z-[10001] flex items-center justify-center"
          style={{ background: "color-mix(in srgb, var(--bg-base) 78%, transparent)", backdropFilter: "blur(28px) saturate(1.4)", WebkitBackdropFilter: "blur(28px) saturate(1.4)" }}
          initial={{ opacity: 0 }}
          animate={state.phase === "out" ? { opacity: 0, scale: 1.04 } : state.phase === "cancel" ? { opacity: 0, scale: 1 } : { opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: state.phase === "out" ? 0.6 : state.phase === "cancel" ? 0.22 : 0.32, ease: EASE }}
        >
          <div className="text-center px-6">
            {/* Icône d'application : carré aux angles continus, pose en ressort */}
            <motion.div
              initial={{ scale: 0.55, opacity: 0, y: 14 }}
              animate={state.phase === "out" ? { scale: 0.92, opacity: 0, y: -10 } : { scale: 1, opacity: 1, y: 0 }}
              transition={state.phase === "out" ? { duration: 0.45, ease: EASE } : { type: "spring", stiffness: 240, damping: 20, mass: 0.9, delay: 0.06 }}
              className="mx-auto flex items-center justify-center"
              style={{ width: 92, height: 92, borderRadius: 24, background: "var(--bg-elevated)", boxShadow: "0 18px 50px rgba(20,20,20,0.16), 0 2px 8px rgba(20,20,20,0.08)" }}
            >
              <motion.div initial={{ rotate: -45, scale: 0.7 }} animate={{ rotate: 0, scale: 1 }} transition={{ duration: 0.7, ease: EASE, delay: 0.14 }}>
                <RevoneSymbol size={48} />
              </motion.div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={state.phase === "out" ? { opacity: 0, y: -6 } : { opacity: 1, y: 0 }}
              transition={{ duration: state.phase === "out" ? 0.35 : 0.5, ease: EASE, delay: state.phase === "out" ? 0 : 0.28 }}
              className="mt-7"
            >
              <div className="font-display text-[20px] tracking-[0.01em]" style={{ color: "var(--text-primary)" }}>
                {state.kind === "logout" ? (state.name ? tr("À bientôt, {p0}", { p0: state.name }) : tr("À bientôt")) : (state.name ? tr("Bonjour, {p0}", { p0: state.name }) : tr("Bienvenue"))}
              </div>
              <div className="mt-1.5 font-body text-[13px]" style={{ color: "var(--text-muted)" }}>{state.kind === "logout" ? tr("Fermeture sécurisée de votre session") : tr("Ouverture de votre espace de contrôle")}</div>
            </motion.div>

            {/* Jauge fine façon iOS */}
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: state.phase === "out" ? 0 : 1 }} transition={{ duration: 0.3, delay: state.phase === "out" ? 0 : 0.4 }}
              className="mx-auto mt-7 overflow-hidden" style={{ width: 132, height: 4, borderRadius: 4, background: "var(--bg-surface)" }}
            >
              <motion.div
                initial={{ width: "0%" }} animate={{ width: "100%" }} transition={{ duration: MIN_MS / 1000 - 0.1, ease: [0.4, 0, 0.2, 1], delay: 0.15 }}
                style={{ height: "100%", borderRadius: 4, background: "var(--gold)" }}
              />
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
