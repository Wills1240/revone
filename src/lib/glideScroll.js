import { useEffect, useState } from "react";

// Défilement glissant entre les sections du site public.
// Même courbe que les onglets (iOS : départ franc, très longue arrivée amortie) ; la durée suit la distance.
// L'utilisateur reprend la main à tout moment (molette, toucher, clavier). « Réduire les animations » : saut direct.

// Courbe de Bézier cubique (0, 0) (x1, y1) (x2, y2) (1, 1), résolue en x par Newton puis dichotomie
function bezier(x1, y1, x2, y2) {
  const ax = 3 * x1 - 3 * x2 + 1, bx = 3 * x2 - 6 * x1, cx = 3 * x1;
  const ay = 3 * y1 - 3 * y2 + 1, by = 3 * y2 - 6 * y1, cy = 3 * y1;
  const sx = (t) => ((ax * t + bx) * t + cx) * t;
  const sy = (t) => ((ay * t + by) * t + cy) * t;
  const dx = (t) => (3 * ax * t + 2 * bx) * t + cx;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 8; i++) {
      const err = sx(t) - x;
      if (Math.abs(err) < 1e-6) return sy(t);
      const d = dx(t);
      if (Math.abs(d) < 1e-6) break;
      t -= err / d;
    }
    let lo = 0, hi = 1; t = x;
    for (let i = 0; i < 30; i++) {
      const v = sx(t);
      if (Math.abs(v - x) < 1e-6) break;
      if (v < x) lo = t; else hi = t;
      t = (lo + hi) / 2;
    }
    return sy(t);
  };
}
const EASE = bezier(0.32, 0.72, 0, 1);
export const GLIDE_CURVE = "cubic-bezier(0.32, 0.72, 0, 1)";

const reduced = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const jump = (top) => window.scrollTo({ top, left: window.scrollX, behavior: "instant" });

let current = null; // glissement en cours : { id, stop }
const listeners = new Set();
const emit = () => listeners.forEach((fn) => fn(current?.id ?? null));

export function glideTo(id, { updateHash = true } = {}) {
  const el = document.getElementById(id);
  if (!el) return false;
  current?.stop(false);

  // Destination exacte (marge de défilement, zoom de l'interface) : saut mesuré puis retour, sans rendu entre les deux
  const start = window.scrollY;
  el.scrollIntoView({ block: "start", behavior: "instant" });
  const end = window.scrollY;
  jump(start);

  const finish = () => {
    if (updateHash && window.location.hash !== "#" + id) history.replaceState(history.state, "", "#" + id);
    if (!el.hasAttribute("tabindex")) { el.setAttribute("tabindex", "-1"); el.setAttribute("data-glide-target", ""); }
    el.focus({ preventScroll: true });
  };

  const distance = Math.abs(end - start);
  if (reduced() || distance < 2) { jump(end); finish(); emit(); return true; }

  const duration = Math.round(Math.min(1250, Math.max(700, 520 + distance * 0.14)));
  const t0 = performance.now();
  let raf = 0;
  const interrupt = () => glide.stop(false);
  const onKey = (e) => { if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(e.key)) interrupt(); };
  const glide = {
    id,
    duration,
    stop(done) {
      cancelAnimationFrame(raf);
      window.removeEventListener("wheel", interrupt);
      window.removeEventListener("touchstart", interrupt);
      window.removeEventListener("keydown", onKey);
      if (current === glide) current = null;
      if (done) finish();
      emit();
    },
  };
  window.addEventListener("wheel", interrupt, { passive: true });
  window.addEventListener("touchstart", interrupt, { passive: true });
  window.addEventListener("keydown", onKey);

  const step = (now) => {
    const p = Math.min(1, (now - t0) / duration);
    jump(start + (end - start) * EASE(p));
    if (p < 1) raf = requestAnimationFrame(step);
    else glide.stop(true);
  };
  current = glide;
  emit();
  raf = requestAnimationFrame(step);
  return true;
}

// Retour en haut de page avec la même courbe
export function glideToTop() {
  current?.stop(false);
  const start = window.scrollY;
  if (reduced() || start < 2) { jump(0); return; }
  const duration = Math.round(Math.min(1100, Math.max(600, 480 + start * 0.1)));
  const t0 = performance.now();
  let raf = 0;
  const interrupt = () => glide.stop();
  const glide = {
    id: null, duration,
    stop() {
      cancelAnimationFrame(raf);
      window.removeEventListener("wheel", interrupt);
      window.removeEventListener("touchstart", interrupt);
      if (current === glide) current = null;
      emit();
    },
  };
  window.addEventListener("wheel", interrupt, { passive: true });
  window.addEventListener("touchstart", interrupt, { passive: true });
  const step = (now) => {
    const p = Math.min(1, Math.max(0, (now - t0) / duration));
    jump(start * (1 - EASE(p)));
    if (p < 1) raf = requestAnimationFrame(step);
    else glide.stop();
  };
  current = glide;
  emit();
  raf = requestAnimationFrame(step);
}

// Glissement en cours (cible et durée), pour synchroniser l'indicateur du menu
export const currentGlide = () => (current ? { id: current.id, duration: current.duration } : null);

// Intercepte les liens internes (#section) de la page pour les faire glisser au lieu de sauter
export function useGlideAnchors() {
  useEffect(() => {
    const onClick = (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target.closest?.('a[href^="#"]');
      if (!a || a.classList.contains("rv-skip-link")) return;
      const id = decodeURIComponent(a.getAttribute("href").slice(1));
      if (id && document.getElementById(id) && glideTo(id)) e.preventDefault();
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);
}

// Section courante pour le menu : la dernière dont le haut a franchi le tiers supérieur de l'écran.
// Pendant un glissement, la cible est annoncée tout de suite pour que l'indicateur glisse directement vers elle.
export function useActiveSection(ids) {
  const key = ids.join("|");
  const [active, setActive] = useState(null);

  useEffect(() => {
    const list = key.split("|");
    let raf = 0;
    const compute = () => {
      raf = 0;
      if (current) { setActive(list.includes(current.id) ? current.id : null); return; }
      const doc = document.documentElement;
      if (window.scrollY + window.innerHeight >= doc.scrollHeight - 4) {
        const last = [...list].reverse().find((id) => document.getElementById(id));
        setActive(last ?? null);
        return;
      }
      const line = window.innerHeight * 0.34;
      let found = null;
      for (const id of list) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= line) found = id;
      }
      setActive(found);
    };
    const schedule = () => { if (!raf) raf = requestAnimationFrame(compute); };
    listeners.add(schedule);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    schedule();
    return () => {
      listeners.delete(schedule);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      cancelAnimationFrame(raf);
    };
  }, [key]);

  return active;
}
