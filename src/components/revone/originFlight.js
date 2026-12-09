// Élément d'origine d'une fenêtre et « icône volante » (grammaire des fenêtres d'Assurcare).
//
// À l'ouverture, l'icône de l'élément qui vient d'être cliqué (bouton, carte, repère de carte) se détache et glisse
// jusqu'à l'ancre de l'en-tête de la fenêtre, pendant que celle-ci se pose. À la fermeture, elle repart de l'ancre et
// reprend exactement sa place d'origine.
//
// La cible est relue à chaque image : la fenêtre étant encore en train de se poser pendant le vol, viser une position
// mesurée une seule fois au départ ferait atterrir l'icône à côté de l'ancre.

import { zoomRatio } from "@/lib/fontScale";

export const FLIGHT_MS = 550;
const RETURN_MS = 500;
const FRESH_MS = 1500;
const ORIGIN_SELECTOR = 'button, a[href], [role="button"], [role="menuitem"], [role="option"], [role="tab"], [data-modal-origin]';

// cubic-bezier(.65, 0, .35, 1), la courbe des vols d'Assurcare
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - ((-2 * t + 2) ** 3) / 2);

export const reducedMotion = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

let last = null; // { el, at, x, y } : dernier élément activé au pointeur ou au clavier

function remember(el, x, y) { last = { el, at: performance.now(), x, y }; }

if (typeof document !== "undefined") {
  document.addEventListener("pointerdown", (e) => {
    const el = e.target instanceof Element ? e.target.closest(ORIGIN_SELECTOR) : null;
    if (el) remember(el, e.clientX, e.clientY);
  }, true);
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const active = document.activeElement;
    const el = active instanceof Element ? active.closest(ORIGIN_SELECTOR) : null;
    if (el) remember(el, null, null);
  }, true);
}

const onScreen = (r) => r.width > 0 && r.height > 0 && r.bottom > 0 && r.right > 0 && r.top < window.innerHeight && r.left < window.innerWidth;

// Élément qui vient de déclencher l'ouverture, s'il est encore affiché. Lecture sans effet de bord : le même objet est
// rendu tant qu'il est récent, ce qui garde un rendu pur.
export function peekOrigin() {
  if (!last || reducedMotion()) return null;
  if (performance.now() - last.at > FRESH_MS || !last.el.isConnected) return null;
  if (!onScreen(last.el.getBoundingClientRect())) return null;
  return last;
}

// L'origine a servi : un second déclenchement ne la réutilise pas.
export function forgetOrigin(origin) { if (last === origin) last = null; }

export const originIcon = (origin) => origin?.el.querySelector("svg") || null;

const tile = (cx, cy, size) => ({ left: cx - size / 2, top: cy - size / 2, width: size, height: size });
const radiusOf = (el, fallback) => { const r = parseFloat(getComputedStyle(el).borderTopLeftRadius); return Number.isFinite(r) ? r : fallback; };

// Point de départ (et d'arrivée du retour) : un petit élément (bouton-icône, repère) s'envole en entier ; d'un grand
// élément (carte, bouton avec libellé), seule l'icône se détache.
function originShape(origin) {
  const el = origin.el;
  const z = zoomRatio();
  const r = el.getBoundingClientRect();
  if (r.width <= 64 * z && r.height <= 64 * z) return { rect: r, radius: Math.min(radiusOf(el, 10), Math.min(r.width, r.height) / 2 / z), svg: null };
  const svg = el.querySelector("svg");
  const s = svg?.getBoundingClientRect();
  if (s && s.width > 0) return { rect: tile(s.left + s.width / 2, s.top + s.height / 2, Math.max(30 * z, s.width + 14 * z)), radius: 9, svg };
  if (origin.x != null) return { rect: tile(origin.x, origin.y, 30 * z), radius: 15, svg: null };
  return { rect: tile(r.left + r.width / 2, r.top + r.height / 2, 30 * z), radius: 15, svg: null };
}

function iconCopy(svg, size) {
  const copy = svg.cloneNode(true);
  copy.setAttribute("width", String(size));
  copy.setAttribute("height", String(size));
  copy.removeAttribute("style");
  copy.removeAttribute("class");
  copy.setAttribute("aria-hidden", "true");
  return copy;
}
export const anchorIcon = (svg) => iconCopy(svg, 17);

function fly({ from, to, icon, tone, duration, radius, fadeOut, onLand }) {
  const clone = document.createElement("div");
  clone.className = `rv-flight rv-flight--${tone}`;
  clone.setAttribute("aria-hidden", "true");
  if (icon) clone.appendChild(iconCopy(icon, 17));
  document.body.appendChild(clone);
  const t0 = performance.now();
  const z = zoomRatio(); // coordonnées d'écran vers longueurs CSS
  let raf = 0;
  let done = false;

  const finish = (landed) => {
    if (done) return;
    done = true;
    cancelAnimationFrame(raf);
    onLand?.(landed);
    clone.style.transition = "opacity 0.18s ease";
    clone.style.opacity = "0";
    window.setTimeout(() => clone.remove(), 220);
  };
  const frame = (now) => {
    if (done) return;
    const p = Math.min(1, (now - t0) / duration);
    const k = ease(p);
    const target = to();
    if (!target) { finish(false); return; }
    const lerp = (a, b) => a + (b - a) * k;
    const pos = (a, b) => lerp(a, b) / z;
    clone.style.transform = `translate3d(${pos(from.left, target.left)}px, ${pos(from.top, target.top)}px, 0)`;
    clone.style.width = `${pos(from.width, target.width)}px`;
    clone.style.height = `${pos(from.height, target.height)}px`;
    clone.style.borderRadius = `${lerp(radius[0], radius[1])}px`;
    if (fadeOut) clone.style.opacity = p < 0.6 ? "1" : String(Math.max(0, 1 - (p - 0.6) / 0.4));
    if (p < 1) raf = requestAnimationFrame(frame);
    else finish(true);
  };
  frame(t0);
  raf = requestAnimationFrame(frame);
  return () => {
    if (done) return;
    done = true;
    cancelAnimationFrame(raf);
    clone.remove();
  };
}

// Aller : de l'élément d'origine vers l'ancre de la fenêtre. Rend une fonction d'annulation.
export function flyToAnchor(origin, anchor, { icon, tone = "gold", onLand } = {}) {
  const shape = originShape(origin);
  return fly({
    from: shape.rect,
    to: () => (anchor.isConnected ? anchor.getBoundingClientRect() : null),
    icon: icon || shape.svg || anchor.querySelector("svg"),
    tone,
    duration: FLIGHT_MS,
    radius: [shape.radius, radiusOf(anchor, 10)],
    fadeOut: false,
    onLand,
  });
}

// Retour : de l'ancre (position figée au moment de la fermeture) vers l'élément d'origine, s'il est encore affiché.
// L'icône d'origine est masquée pendant le vol pour ne jamais en voir deux, puis réapparaît quand le clone se pose.
export function flyBack(origin, anchor, { tone = "gold" } = {}) {
  if (!origin?.el.isConnected || !anchor?.isConnected || reducedMotion()) return;
  if (!onScreen(origin.el.getBoundingClientRect())) return;
  const from = anchor.getBoundingClientRect();
  const icon = anchor.querySelector("svg");
  const first = originShape(origin);
  const hidden = first.svg;
  if (hidden) { hidden.style.transition = "none"; hidden.style.opacity = "0"; }
  fly({
    from,
    to: () => (origin.el.isConnected ? originShape(origin).rect : null),
    icon,
    tone,
    duration: RETURN_MS,
    radius: [radiusOf(anchor, 10), first.radius],
    fadeOut: !hidden,
    onLand: () => {
      if (!hidden) return;
      hidden.style.transition = "opacity 0.18s ease";
      hidden.style.opacity = "";
      window.setTimeout(() => { hidden.style.transition = ""; }, 220);
    },
  });
}
