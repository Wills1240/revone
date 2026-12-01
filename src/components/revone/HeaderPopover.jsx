// Panneaux d'en-tête (notifications, compte) et liste à pastille glissante.
//
// HeaderPopover : le panneau apparaît sous l'en-tête, dans la même matière (fondu dans la zone mère), réduit à son
// propre en-tête, puis s'agrandit en glissant jusqu'à la taille de son contenu (GrowBox) ; il se replie à la fermeture. Fermeture au clic extérieur et à Échap, sans calque plein écran (un calque fixe serait
// enfermé dans l'en-tête, dont le flou crée un nouveau repère).
// GlideList : au survol ou au focus clavier, une pastille glisse vers l'élément visé (grammaire du site IFGBF) et
// revient sur l'élément actif ; l'élément visé se décale légèrement.
import { forwardRef, useEffect, useLayoutEffect, useRef, useState } from "react";
import GrowBox from "./GrowBox";

const CLOSE_MS = 450;

export function HeaderPopover({ open, onClose, anchorRef, id, role = "dialog", label, className = "", width, children }) {
  const key = useRef(`pop-${Math.random().toString(36).slice(2)}`).current;
  const [mounted, setMounted] = useState(open);
  useEffect(() => {
    if (open) { setMounted(true); return undefined; }
    const t = window.setTimeout(() => setMounted(false), CLOSE_MS);
    return () => window.clearTimeout(t);
  }, [open]);
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (e.target?.closest?.(`[data-popover="${key}"]`) || anchorRef?.current?.contains(e.target)) return;
      onClose();
    };
    const onKey = (e) => {
      if (e.key !== "Escape" || document.querySelector('[aria-modal="true"]')) return;
      onClose();
      anchorRef?.current?.focus();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown, { passive: true });
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose, anchorRef, key]);
  if (!mounted) return null;
  return (
    <GrowBox open={open} id={id} role={role} aria-label={label} data-popover={key} className={`rv-popover ${open ? "is-open" : "is-closing"} ${className}`} style={width ? { "--rv-popover-width": `${width}px` } : undefined}>
      {children}
    </GrowBox>
  );
}

// activeKey : change quand l'élément actif change (la pastille y revient quand le pointeur quitte la liste).
export const GlideList = forwardRef(function GlideList({ as: Tag = "div", className = "", children, activeKey, ...rest }, forwarded) {
  const ref = useRef(null);
  const setRef = (el) => { ref.current = el; if (typeof forwarded === "function") forwarded(el); else if (forwarded) forwarded.current = el; };
  const [box, setBox] = useState(null);
  const instant = useRef(true);

  const place = (el) => {
    setBox((prev) => {
      if (!el) return null;
      const next = { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight };
      if (prev && prev.x === next.x && prev.y === next.y && prev.w === next.w && prev.h === next.h) return prev;
      instant.current = !prev; // première apparition : placée sur place, sans voler depuis un coin
      return next;
    });
  };
  const itemOf = (target) => {
    const el = target?.closest?.("[data-glide-item]");
    return el && ref.current?.contains(el) ? el : null;
  };
  const backToActive = () => place(ref.current?.querySelector("[data-glide-item][data-glide-active]") || null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => { backToActive(); }, [activeKey]);

  return (
    <Tag ref={setRef} className={`rv-glide-list relative ${className}`} {...rest}
      onMouseOver={(e) => { const el = itemOf(e.target); if (el) place(el); }}
      onFocus={(e) => { const el = itemOf(e.target); if (el) place(el); }}
      onMouseLeave={backToActive}
      onBlur={(e) => { if (!ref.current?.contains(e.relatedTarget)) backToActive(); }}>
      <span aria-hidden className="rv-glide-pill" data-instant={instant.current || undefined}
        style={box ? { transform: `translate(${box.x}px, ${box.y}px)`, width: box.w, height: box.h, opacity: 1 } : undefined} />
      {children}
    </Tag>
  );
});
