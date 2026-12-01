// Fenêtre modale REVONE, unique pour tout le système.
//
// - Rendue dans un portail (document.body) : le fond couvre toujours tout l'écran, quel que soit l'endroit de la page
//   d'où elle est ouverte (un parent transformé ou flouté ne la décale plus).
// - Ancrée en haut de l'écran : elle apparaît réduite à son en-tête puis s'agrandit en glissant vers le bas jusqu'à la
//   taille exacte de son contenu (GrowBox), sans jamais se déplacer ; elle suit ensuite chaque changement de taille.
// - Fermeture (Échap, fond, bouton, ou open=false) : repli sur l'en-tête puis fondu, la fenêtre reste montée le temps
//   de l'animation. busy=true empêche toute fermeture (envoi en cours).
// - Accessibilité : rôle dialog, titre relié, focus piégé dans la fenêtre puis rendu à l'élément d'origine.
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import GrowBox from "./GrowBox";

const CLOSE_MS = 450;
const SIZES = { sm: "max-w-sm", md: "max-w-md", lg: "max-w-xl", xl: "max-w-3xl" };
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
let openCount = 0;

export default function Modal({ open, onClose, title, eyebrow, description, size = "md", busy = false, footer, children, tone = "default", initialFocus, closeOnBackdrop = true }) {
  const [mounted, setMounted] = useState(open);
  const uid = useId().replace(/:/g, "");
  const titleId = `rv-modal-${uid}-title`;
  const descId = description ? `rv-modal-${uid}-desc` : undefined;
  const panelRef = useRef(null);
  const busyRef = useRef(busy);
  busyRef.current = busy;

  useEffect(() => {
    if (open) { setMounted(true); return undefined; }
    const t = window.setTimeout(() => setMounted(false), CLOSE_MS);
    return () => window.clearTimeout(t);
  }, [open]);

  const requestClose = useCallback(() => { if (!busyRef.current) onClose?.(); }, [onClose]);

  // Défilement de la page bloqué, focus placé dans la fenêtre puis rendu à la fermeture
  useEffect(() => {
    if (!open) return undefined;
    const previous = document.activeElement;
    openCount += 1;
    document.body.style.overflow = "hidden";
    const t = window.setTimeout(() => {
      const root = panelRef.current;
      const target = (initialFocus && root?.querySelector(initialFocus)) || root?.querySelector("[data-autofocus]") || root?.querySelector("input:not([type=hidden]), textarea, select") || root?.querySelector(FOCUSABLE);
      target?.focus({ preventScroll: true });
    }, 180);
    return () => {
      window.clearTimeout(t);
      openCount = Math.max(0, openCount - 1);
      if (!openCount) document.body.style.overflow = "";
      if (previous && document.contains(previous)) previous.focus?.({ preventScroll: true });
    };
  }, [open, initialFocus]);

  // Échap et piège à focus (Tab reste dans la fenêtre)
  const onKeyDown = (e) => {
    if (e.key === "Escape") { e.stopPropagation(); requestClose(); return; }
    if (e.key !== "Tab") return;
    const items = [...(panelRef.current?.querySelectorAll(FOCUSABLE) || [])].filter((el) => el.offsetParent !== null);
    if (!items.length) return;
    const first = items[0]; const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };

  if (!mounted) return null;
  const accent = tone === "danger" ? "var(--crimson)" : "var(--gold-dark)";
  return createPortal(
    <div className={`rv-modal rv-modal--top fixed inset-0 z-[10000] flex justify-center px-4 ${open ? "is-open" : "is-closing"}`} onKeyDown={onKeyDown}
      onMouseDown={(e) => { if (closeOnBackdrop && e.target === e.currentTarget) requestClose(); }}>
      <div className="rv-modal__backdrop" aria-hidden />
      <div ref={panelRef} className={`relative w-full ${SIZES[size] || SIZES.md}`}>
        <GrowBox open={open} role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={descId}
          className="rv-modal__card w-full" style={{ border: `1px solid ${tone === "danger" ? "var(--crimson)" : "var(--border-strong)"}` }}>
          <header className="flex items-start justify-between gap-4 px-6 pt-5 pb-4" style={{ borderBottom: "1px solid var(--border-subtle)" }}>
            <div className="min-w-0">
              {eyebrow && <div className="label-tech" style={{ color: accent }}>{eyebrow}</div>}
              <h2 id={titleId} className="font-display text-[16px] mt-1" style={{ color: "var(--text-primary)", letterSpacing: "0.04em" }}>{title}</h2>
              {description && <p id={descId} className="font-body text-[13px] mt-1.5" style={{ color: "var(--text-secondary)" }}>{description}</p>}
            </div>
            <button type="button" onClick={requestClose} disabled={busy} className="rv-iconbtn flex-shrink-0 -mr-1" aria-label="Fermer la fenêtre"><X size={18} /></button>
          </header>
          <div className="rv-modal__body px-6 py-5">{children}</div>
          {footer && <footer className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 px-6 pb-5 pt-1">{footer}</footer>}
        </GrowBox>
      </div>
    </div>,
    document.body,
  );
}
