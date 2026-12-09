import { useEffect, useLayoutEffect, useRef } from "react";
import { SlideSwitch } from "@/components/revone/SlideTabs";

// Contenu d'une étape avec le mouvement des onglets : l'ancienne étape s'efface en glissant à l'opposé, la nouvelle
// arrive du côté vers lequel on avance, et la hauteur suit avec la même courbe iOS (les boutons ne sautent pas).
const EASE = "cubic-bezier(0.32, 0.72, 0, 1)";

export default function StepSlide({ step, total, render, className = "" }) {
  const box = useRef(null);
  const height = useRef(0);
  const moving = useRef(null);
  const previous = useRef(step);

  // Hauteur au repos, tenue à jour (critères du mot de passe, messages) pour partir de la bonne valeur
  useEffect(() => {
    const el = box.current;
    const ro = new ResizeObserver(() => { if (!moving.current) height.current = el.offsetHeight; });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useLayoutEffect(() => {
    const el = box.current;
    if (previous.current === step) return;
    previous.current = step;
    const from = moving.current ? el.getBoundingClientRect().height : height.current;
    moving.current?.cancel();
    const to = el.offsetHeight;
    height.current = to;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches || !from) return;
    el.style.overflow = "clip";
    const animation = el.animate([{ height: `${from}px` }, { height: `${to}px` }], { duration: 560, easing: EASE });
    moving.current = animation;
    animation.onfinish = () => { moving.current = null; el.style.overflow = ""; height.current = el.offsetHeight; };
  }, [step]);

  // Marge intérieure compensée : les ombres et le contour de saisie ne sont pas rognés pendant le glissement
  return (
    <div ref={box} className={`-mx-2 ${className}`}>
      <SlideSwitch enterDelay={150} value={step} order={Array.from({ length: total }, (_, i) => i + 1)} render={(n) => <div className="px-2 py-1">{render(n)}</div>} />
    </div>
  );
}
