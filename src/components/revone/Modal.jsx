// Fenêtre modale REVONE, unique pour tout le système (grammaire des fenêtres d'Assurcare).
//
// Ouverture, en un seul geste continu :
//  1. le fond se voile en fondu ;
//  2. la fenêtre se pose : elle descend d'un peu au-dessus de sa place et s'y installe avec un très léger rebond ;
//  3. l'icône de l'élément cliqué (bouton, carte, repère) se détache et glisse jusqu'à l'ancre de l'en-tête ;
//  4. une fois l'icône posée, la fenêtre, restée compacte, s'agrandit en glissant jusqu'à la taille de son contenu,
//     qui apparaît en fondu. Elle suit ensuite chaque changement de taille avec le même glissement.
// Fermeture (Échap, fond, bouton, ou open=false) : petit envol rapide vers le haut, et l'icône repart se poser à sa
// place d'origine. busy=true empêche toute fermeture (envoi en cours).
//
// - Rendue dans un portail (document.body) : le fond couvre toujours tout l'écran.
// - icon : icône de l'ancre (composant lucide). À défaut, l'ancre reprend l'icône de l'élément cliqué ; sans l'une ni
//   l'autre, l'en-tête n'a pas d'ancre et rien ne vole.
// - Accessibilité : rôle dialog, titre relié, focus piégé dans la fenêtre puis rendu à l'élément d'origine.
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import GrowBox from "./GrowBox";
import { FLIGHT_MS, peekOrigin, forgetOrigin, originIcon, anchorIcon, flyToAnchor, flyBack } from "./originFlight";
import { tr } from "@/i18n";

export const MODAL_CLOSE_MS = 240;
const PEEK = 104;      // hauteur visible sous l'en-tête pendant la phase compacte (indicateur de chargement)
const QUICK_GROW = 70; // ouverture sans icône volante : la fenêtre s'agrandit dès qu'elle commence à se poser
const SIZES = { sm: "max-w-sm", md: "max-w-md", lg: "max-w-xl", xl: "max-w-3xl", "2xl": "max-w-5xl" };
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
let openCount = 0;

export default function Modal({
  open, onClose, title, eyebrow, description, icon: Icon, size = "md", busy = false, footer, children,
  tone = "default", initialFocus, closeOnBackdrop = true, z = 10000, label,
}) {
  const [mounted, setMounted] = useState(open);
  const uid = useId().replace(/:/g, "");
  const titleId = `rv-modal-${uid}-title`;
  const descId = description ? `rv-modal-${uid}-desc` : undefined;
  const panelRef = useRef(null);
  const anchorRef = useRef(null);
  const busyRef = useRef(busy);
  busyRef.current = busy;
  const flight = tone === "danger" ? "crimson" : "gold";

  // Élément cliqué pour ouvrir la fenêtre : relu à chaque ouverture, conservé pendant la fermeture pour le vol retour
  const origin = useMemo(() => (open ? peekOrigin() : null), [open]);
  const originRef = useRef(null);
  if (open) originRef.current = origin;
  const shown = open ? origin : originRef.current;
  const shownSvg = shown ? originIcon(shown) : null;
  const hasAnchor = !!(Icon || shownSvg);
  const flies = !!(origin && hasAnchor);
  const [landedFor, setLandedFor] = useState(null);
  const pending = flies && open && landedFor !== origin;
  const flewRef = useRef(false);

  useEffect(() => {
    if (open) { setMounted(true); return undefined; }
    const t = window.setTimeout(() => setMounted(false), MODAL_CLOSE_MS);
    return () => window.clearTimeout(t);
  }, [open]);

  // L'ancre reprend l'icône de l'élément cliqué quand la fenêtre n'a pas d'icône propre
  useLayoutEffect(() => {
    const a = anchorRef.current;
    if (!a || Icon || !shownSvg) return;
    a.replaceChildren(anchorIcon(shownSvg));
  }, [mounted, Icon, shownSvg]);

  // Vol aller : de l'élément cliqué jusqu'à l'ancre, pendant que la fenêtre se pose
  useEffect(() => {
    if (!open || !mounted || !origin) return undefined;
    forgetOrigin(origin);
    const anchor = anchorRef.current;
    if (!anchor) return undefined;
    let alive = true;
    flewRef.current = true;
    const cancel = flyToAnchor(origin, anchor, { tone: flight, onLand: () => { if (alive) setLandedFor(origin); } });
    return () => { alive = false; cancel(); };
  }, [open, mounted, origin, flight]);

  // Vol retour : l'icône repart de l'ancre et reprend sa place sur l'élément d'origine
  useEffect(() => {
    if (open || !flewRef.current) return;
    flewRef.current = false;
    flyBack(originRef.current, anchorRef.current, { tone: flight });
  }, [open, flight]);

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
  const danger = tone === "danger";
  const accent = danger ? "var(--crimson)" : "var(--gold-dark)";
  const hasHeader = !!(title || eyebrow || onClose);
  return createPortal(
    <div className={`rv-modal rv-modal--top fixed inset-0 flex justify-center px-4 ${open ? "is-open" : "is-closing"}`} style={{ zIndex: z }} onKeyDown={onKeyDown}
      onMouseDown={(e) => { if (closeOnBackdrop && e.target === e.currentTarget) requestClose(); }}>
      <div className="rv-modal__backdrop" aria-hidden />
      <div ref={panelRef} className={`relative w-full ${SIZES[size] || SIZES.md}`}>
        <GrowBox open={open} role="dialog" aria-modal="true" aria-labelledby={title ? titleId : undefined} aria-label={title ? undefined : label} aria-describedby={descId}
          growDelay={flies ? FLIGHT_MS + 30 : QUICK_GROW} peek={hasHeader ? PEEK : 0} collapseOnClose={false}
          className="rv-modal__card relative w-full">
          {hasHeader && (
            <header className="flex items-start justify-between gap-4 px-6 pt-5 pb-4" style={{ borderBottom: "1px solid var(--separator)" }}>
              <div className="flex items-start gap-3 min-w-0">
                {hasAnchor && (
                  <span ref={anchorRef} aria-hidden data-pending={pending ? "" : undefined}
                    className={`rv-modal__anchor ${danger ? "rv-modal__anchor--danger" : ""}`}>
                    {Icon ? <Icon size={17} /> : null}
                  </span>
                )}
                <div className="min-w-0">
                  {eyebrow && <div className="label-tech" style={{ color: accent }}>{eyebrow}</div>}
                  {title && <h2 id={titleId} className={`font-display text-[16px] ${eyebrow ? "mt-1" : ""}`} style={{ color: "var(--text-primary)", letterSpacing: "0.04em" }}>{title}</h2>}
                  {description && <p id={descId} className="font-body text-[13px] mt-1.5" style={{ color: "var(--text-secondary)" }}>{description}</p>}
                </div>
              </div>
              {onClose && <button type="button" onClick={requestClose} disabled={busy} className="rv-iconbtn flex-shrink-0 -me-1" aria-label={tr("Fermer la fenêtre")}><X size={18} /></button>}
            </header>
          )}
          <div className="rv-modal__body px-6 py-5">{children}</div>
          {footer && <footer className="rv-modal__footer flex flex-col-reverse sm:flex-row sm:justify-end gap-2 px-6 pb-5 pt-1">{footer}</footer>}
          {hasHeader && <span className="rv-modal__loader" aria-hidden />}
        </GrowBox>
      </div>
    </div>,
    document.body,
  );
}
