// Balayage horizontal entre les onglets principaux (mobile) : un geste franc vers la gauche ouvre l'onglet suivant,
// vers la droite le précédent. Ignoré sur les champs de saisie, les zones qui défilent horizontalement (tableaux),
// les éléments marqués data-no-swipe et le bord gauche de l'écran (geste « retour » du système).
import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";

const IGNORED = new Set(["INPUT", "TEXTAREA", "SELECT", "VIDEO", "AUDIO", "IFRAME", "CANVAS"]);

function blocksSwipe(el) {
  for (let n = el; n && n !== document.body; n = n.parentElement) {
    if (IGNORED.has(n.tagName) || n.isContentEditable || n.hasAttribute?.("data-no-swipe")) return true;
    const s = window.getComputedStyle(n);
    if ((s.overflowX === "auto" || s.overflowX === "scroll") && n.scrollWidth > n.clientWidth + 2) return true;
  }
  return false;
}

export function useSwipeTabs(order) {
  const navigate = useNavigate();
  const location = useLocation();
  useEffect(() => {
    const mq = window.matchMedia?.("(max-width: 767px) and (pointer: coarse)");
    if (!mq?.matches) return undefined;
    let start = null;
    const onStart = (e) => {
      if (e.touches.length !== 1 || document.querySelector('[role="dialog"]')) { start = null; return; }
      const t = e.touches[0];
      if (t.clientX < 24 || blocksSwipe(e.target)) { start = null; return; }
      start = { x: t.clientX, y: t.clientY, at: Date.now() };
    };
    const onEnd = (e) => {
      if (!start) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - start.x; const dy = t.clientY - start.y; const dt = Date.now() - start.at;
      start = null;
      if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 2.2 || dt > 650) return;
      const i = order.indexOf(location.pathname);
      if (i < 0) return;
      const next = order[i + (dx < 0 ? 1 : -1)];
      if (next) navigate(next);
    };
    const onCancel = () => { start = null; };
    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchend", onEnd, { passive: true });
    window.addEventListener("touchcancel", onCancel, { passive: true });
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onCancel);
    };
  }, [order, location.pathname, navigate]);
}
