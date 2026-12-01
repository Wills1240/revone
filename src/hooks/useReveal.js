// Cascade d'apparition (grammaire Hotelis) : les cartes d'un contenu qui vient d'apparaître montent en place l'une
// après l'autre. Cartes extérieures uniquement (une carte dans une carte suit son parent), chacune une seule fois ;
// celles qui arrivent un instant plus tard (données en cours de chargement) rejoignent la même cascade.
import { useLayoutEffect } from "react";

export const IOS_EASE = "cubic-bezier(0.32, 0.72, 0, 1)";
const CARD = "[data-reveal], .rv-card";
const seen = new WeakSet();
const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

export function useReveal(ref, active = true, watchMs = 1000, baseDelay = 0) {
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root || !active || reducedMotion()) return undefined;
    let index = 0;
    const play = (el) => {
      if (seen.has(el) || el.closest("[data-no-reveal]")) return;
      seen.add(el);
      const delay = baseDelay + Math.min(index++, 14) * 45;
      el.animate(
        [
          { opacity: 0, transform: "translate3d(0, 22px, 0) scale(0.97)" },
          { opacity: 1, transform: "translate3d(0, 0, 0) scale(1)" },
        ],
        { duration: 700, delay, easing: IOS_EASE, fill: "backwards" },
      );
    };
    const isNested = (el) => { const outer = el.parentElement?.closest(CARD); return !!(outer && root.contains(outer)); };
    const sweep = (scope) => { scope.querySelectorAll(CARD).forEach((el) => { if (!isNested(el)) play(el); }); };
    sweep(root);
    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        m.addedNodes.forEach((node) => {
          if (!(node instanceof HTMLElement)) return;
          if (node.matches(CARD) && !isNested(node)) play(node); else sweep(node);
        });
      }
    });
    observer.observe(root, { childList: true, subtree: true });
    const stop = window.setTimeout(() => observer.disconnect(), watchMs);
    return () => { observer.disconnect(); window.clearTimeout(stop); };
  }, [active]);
}
