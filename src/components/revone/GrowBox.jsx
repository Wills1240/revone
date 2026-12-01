// Fenêtre qui s'ouvre puis s'agrandit : elle apparaît d'abord réduite à son en-tête (premier enfant), puis glisse
// verticalement jusqu'à la hauteur exacte de son contenu. Elle suit ensuite chaque changement de taille (données
// chargées, onglet changé) avec le même glissement, et se replie sur son en-tête à la fermeture.
import { useEffect, useLayoutEffect, useRef } from "react";

const GROW_DELAY = 150; // ms : temps d'apparition avant l'agrandissement
const reduced = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

export default function GrowBox({ open = true, as: Tag = "div", className = "", style, children, innerClassName = "", ...rest }) {
  const outer = useRef(null);
  const inner = useRef(null);
  const expanded = useRef(false);
  const headHeight = () => {
    const i = inner.current;
    const first = i?.firstElementChild;
    return Math.min(i?.offsetHeight || 0, first ? first.offsetHeight : 56);
  };

  useLayoutEffect(() => {
    const o = outer.current; const i = inner.current;
    if (!o || !i) return undefined;
    if (reduced()) { o.style.height = "auto"; return undefined; }
    o.style.height = `${headHeight()}px`;
    const t = window.setTimeout(() => { expanded.current = true; o.style.height = `${i.offsetHeight}px`; }, GROW_DELAY);
    const ro = typeof ResizeObserver !== "undefined"
      ? new ResizeObserver(() => { if (expanded.current && o.dataset.closing !== "1") o.style.height = `${i.offsetHeight}px`; })
      : null;
    ro?.observe(i);
    return () => { window.clearTimeout(t); ro?.disconnect(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Fermeture : repli sur l'en-tête (le parent garde la fenêtre montée le temps du repli)
  // Réouverte pendant son repli : elle reprend la taille de son contenu.
  useEffect(() => {
    const o = outer.current;
    if (!o || reduced()) return;
    if (open) {
      if (o.dataset.closing === "1") { delete o.dataset.closing; o.style.height = `${inner.current?.offsetHeight || 0}px`; }
      return;
    }
    o.dataset.closing = "1";
    o.style.height = `${headHeight()}px`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <Tag ref={outer} className={`rv-grow ${className}`} style={style} {...rest}>
      <div ref={inner} className={innerClassName}>{children}</div>
    </Tag>
  );
}
