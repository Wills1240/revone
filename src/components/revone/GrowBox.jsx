// Fenêtre qui s'ouvre puis s'agrandit : elle apparaît d'abord compacte (son en-tête, premier enfant, plus « peek »
// pixels), puis glisse verticalement jusqu'à la hauteur exacte de son contenu. Elle suit ensuite chaque changement de
// taille (données chargées, onglet changé) avec le même glissement.
//
// - growDelay : temps passé à l'état compact avant l'agrandissement (les fenêtres attendent que l'icône volante se pose).
// - collapseOnClose : repli sur l'en-tête à la fermeture (panneaux, listes). Les fenêtres modales, elles, s'envolent
//   sans se replier (grammaire Assurcare).
// - data-grown : posé sur l'élément dès que le contenu est entièrement visible (immédiatement s'il tient dans l'état
//   compact) ; le CSS s'en sert pour révéler le contenu en fondu pendant l'agrandissement.
import { useEffect, useLayoutEffect, useRef } from "react";
import { reducedMotion } from "./originFlight";

export default function GrowBox({ open = true, as: Tag = "div", className = "", style, children, innerClassName = "", growDelay = 150, peek = 0, collapseOnClose = true, ...rest }) {
  const outer = useRef(null);
  const inner = useRef(null);
  const expanded = useRef(false);
  const compactHeight = () => {
    const i = inner.current;
    const first = i?.firstElementChild;
    return Math.min(i?.offsetHeight || 0, (first ? first.offsetHeight : 56) + peek);
  };

  useLayoutEffect(() => {
    const o = outer.current; const i = inner.current;
    if (!o || !i) return undefined;
    if (reducedMotion()) { o.style.height = "auto"; o.dataset.grown = ""; return undefined; }
    const compact = compactHeight();
    o.style.height = `${compact}px`;
    if (compact >= i.offsetHeight) o.dataset.grown = "";
    const t = window.setTimeout(() => {
      expanded.current = true;
      o.dataset.grown = "";
      o.style.height = `${i.offsetHeight}px`;
    }, growDelay);
    const ro = typeof ResizeObserver !== "undefined"
      ? new ResizeObserver(() => { if (expanded.current && o.dataset.closing !== "1") o.style.height = `${i.offsetHeight}px`; })
      : null;
    ro?.observe(i);
    return () => { window.clearTimeout(t); ro?.disconnect(); };
  }, []);

  // Fermeture : repli sur l'en-tête (le parent garde la fenêtre montée le temps du repli).
  // Réouverte pendant son repli : elle reprend la taille de son contenu.
  useEffect(() => {
    const o = outer.current;
    if (!o || reducedMotion() || !collapseOnClose) return;
    if (open) {
      if (o.dataset.closing === "1") { delete o.dataset.closing; o.style.height = `${inner.current?.offsetHeight || 0}px`; }
      return;
    }
    o.dataset.closing = "1";
    o.style.height = `${compactHeight()}px`;
  }, [open]);

  return (
    <Tag ref={outer} className={`rv-grow ${className}`} style={style} {...rest}>
      <div ref={inner} className={innerClassName}>{children}</div>
    </Tag>
  );
}
