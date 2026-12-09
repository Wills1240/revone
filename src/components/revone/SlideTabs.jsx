// Onglets glissants et changement de contenu (grammaire de mouvement Hotelis, aux couleurs REVONE).
//
// TabBar    : un plateau, une pastille or qui glisse d'un onglet à l'autre avec la courbe iOS (560 ms).
// SlideSwitch : au changement, l'ancien contenu s'efface rapidement en glissant à l'opposé, puis le nouveau glisse
//               depuis le côté de son onglet. Mouvement purement horizontal, sans chevauchement visible.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
const IOS_EASE = "cubic-bezier(0.32, 0.72, 0, 1)"; // courbe iOS (Hotelis)

const LEAVE_MS = 200;
const reduced = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// Pastille mesurée sur l'élément actif ; elle n'est animée qu'après son premier placement (jamais depuis un coin).
function useGlidingPill(refs, value, deps) {
  const [pill, setPill] = useState(null);
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    const measure = () => {
      const el = refs.current[value];
      setPill(el ? { left: el.offsetLeft, top: el.offsetTop, width: el.offsetWidth, height: el.offsetHeight } : null);
    };
    measure();
    window.addEventListener("resize", measure);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    if (ro) Object.values(refs.current).forEach((el) => el && ro.observe(el));
    document.fonts?.ready?.then(measure).catch(() => {});
    const raf = requestAnimationFrame(() => setReady(true));
    return () => { window.removeEventListener("resize", measure); ro?.disconnect(); cancelAnimationFrame(raf); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, ...deps]);
  return { pill, ready };
}

function Pill({ pill, ready, className = "", style }) {
  if (!pill) return null;
  return (
    <span aria-hidden className={`rv-tab-pill absolute ${className}`}
      style={{ left: pill.left, top: pill.top, width: pill.width, height: pill.height, transition: ready ? `left 560ms ${IOS_EASE}, top 560ms ${IOS_EASE}, width 560ms ${IOS_EASE}, height 560ms ${IOS_EASE}` : "none", ...style }} />
  );
}

// Barre d'onglets à boutons (sections d'une page)
export function TabBar({ items, value, onChange, className = "", vertical = false, label }) {
  const refs = useRef({});
  const { pill, ready } = useGlidingPill(refs, value, [items.length, vertical]);
  return (
    <div role="tablist" aria-label={label} aria-orientation={vertical ? "vertical" : "horizontal"} className={`rv-tabbar relative ${vertical ? "flex flex-col" : "inline-flex flex-wrap max-w-full"} gap-1 p-1.5 ${className}`}>
      <Pill pill={pill} ready={ready} />
      {items.map((item) => {
        const Icon = item.icon;
        const active = item.value === value;
        return (
          <button key={item.value} ref={(el) => { refs.current[item.value] = el; }} role="tab" aria-selected={active} onClick={() => onChange(item.value)}
            className="rv-tab relative z-10 flex items-center gap-2.5 px-4 py-2.5 font-display text-[11px] uppercase tracking-[0.1em] whitespace-nowrap" data-active={active || undefined}>
            {Icon && <Icon size={14} aria-hidden />}
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

// Barre de navigation à liens (menu principal) : même plateau, même pastille glissante.
export function NavTabs({ items, activePath, className = "", renderBadge, compact = false }) {
  const refs = useRef({});
  const active = items.find((i) => i.to === activePath)?.to;
  const { pill, ready } = useGlidingPill(refs, active, [items.length, compact]);
  return (
    <div className={`rv-tabbar relative inline-flex items-center gap-0.5 p-1 ${className}`}>
      {active && <Pill pill={pill} ready={ready} />}
      {items.map((item) => {
        const Icon = item.icon;
        const isActive = item.to === active;
        return (
          <Link key={item.to} to={item.to} ref={(el) => { refs.current[item.to] = el; }} aria-current={isActive ? "page" : undefined} title={item.title || item.short}
            aria-label={compact ? item.title || item.short : undefined}
            className="rv-tab relative z-10 flex items-center gap-2 px-3 py-2 font-display text-[11px] uppercase tracking-[0.09em] whitespace-nowrap" data-active={isActive || undefined}>
            {Icon && <Icon size={15} aria-hidden className={compact ? "" : "xl:hidden"} />}
            {!compact && <span className="hidden xl:inline">{item.navLabel || item.short}</span>}
            {renderBadge?.(item, isActive)}
          </Link>
        );
      })}
    </div>
  );
}

// Changement de contenu sans chevauchement : le panneau qui part s'efface (220 ms), le nouveau arrive juste après.
export function SlideSwitch({ value, order, render, className = "", enterDelay }) {
  // Mise à jour pendant le rendu : le rendu qui affiche le nouvel onglet contient encore l'ancien.
  const [shown, setShown] = useState({ value, leaving: null, dir: 1 });
  if (shown.value !== value) {
    const a = order.indexOf(shown.value); const b = order.indexOf(value);
    setShown({ value, leaving: shown.value, dir: a < 0 || b < 0 || b > a ? 1 : -1 });
  }
  useEffect(() => {
    if (!shown.leaving) return undefined;
    const t = window.setTimeout(() => setShown((s) => ({ ...s, leaving: null })), LEAVE_MS);
    return () => window.clearTimeout(t);
  }, [shown.leaving, shown.value]);
  const keys = [shown.leaving, shown.value].filter((k) => k !== null);
  return (
    <div className={`relative overflow-x-clip ${className}`}>
      {keys.map((key) => (
        <SlidePanel key={key} leaving={key === shown.leaving} dir={shown.dir} animateIn={shown.leaving !== null} enterDelay={enterDelay}>
          {render(key)}
        </SlidePanel>
      ))}
    </div>
  );
}

export function SlidePanel({ leaving, dir, animateIn, children, className = "", enterDelay = 60 }) {
  const ref = useRef(null);
  const mountedWithMotion = useRef(animateIn);
  // Entrée : glisse depuis le côté de l'onglet, juste après le départ de l'ancien contenu.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !mountedWithMotion.current || reduced()) return;
    el.animate(
      [{ opacity: 0, transform: `translate3d(${dir * 56}px, 0, 0)` }, { opacity: 1, transform: "translate3d(0, 0, 0)" }],
      { duration: 520, delay: enterDelay, easing: IOS_EASE, fill: "backwards" },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Sortie : glisse à l'opposé et s'efface, rapidement.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !leaving || reduced()) return undefined;
    const leave = el.animate(
      [{ opacity: 1, transform: "translate3d(0, 0, 0)" }, { opacity: 0, transform: `translate3d(${dir * -36}px, 0, 0)` }],
      { duration: 160, easing: "cubic-bezier(0.4, 0, 0.8, 0.6)", fill: "forwards" },
    );
    return () => leave.cancel(); // un panneau qui revient avant la fin de sa sortie doit réapparaître
  }, [leaving, dir]);
  return (
    <div ref={ref} className={`${leaving ? "pointer-events-none absolute inset-x-0 top-0" : ""} ${className}`} aria-hidden={leaving || undefined} inert={leaving ? "" : undefined}>
      {children}
    </div>
  );
}
