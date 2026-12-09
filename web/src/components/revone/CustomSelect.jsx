// Liste déroulante REVONE, fondue dans le design (remplace tout <select> natif).
//
// - Déclencheur dans la matière des champs, chevron qui pivote.
// - Panneau affiché dans un portail (jamais rogné par une carte ou une fenêtre), placé sous le champ ou au-dessus
//   s'il manque de place ; il apparaît réduit puis s'agrandit en glissant jusqu'à la taille des options (GrowBox).
// - Pastille glissante sur l'option survolée ou active au clavier (grammaire du site IFGBF), coche sur la valeur.
// - Recherche intégrée dans toutes les listes (searchable={false} pour la retirer), saisie rapide sinon.
// - Clavier : flèches, Début, Fin, Entrée, Espace, Échap (referme la liste sans fermer la fenêtre qui la contient).
// options : chaînes simples ou { value, label, description?, icon?, media?, meta?, keywords? }
//   media : visuel à gauche à la place de l'icône (drapeau, avatar) ; meta : texte discret aligné à droite (indicatif,
//   compteur) ; keywords : termes supplémentaires pris en compte par la recherche (code ISO, nom anglais).
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Check, Search } from "lucide-react";
import GrowBox from "./GrowBox";
import { zoomRatio } from "@/lib/fontScale";
import { GlideList } from "./HeaderPopover";
import { tr } from "@/i18n";

const CLOSE_MS = 300;
const PANEL_MAX = 320;
const norm = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export default function CustomSelect({ label, ariaLabel, value, onChange, options, placeholder = tr("Sélectionner"), id, className = "mb-4", disabled = false, searchable }) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [active, setActive] = useState(-1);
  const [query, setQuery] = useState("");
  const [pos, setPos] = useState(null);
  const buttonRef = useRef(null);
  const searchRef = useRef(null);
  const listRef = useRef(null);
  const typeahead = useRef({ text: "", at: 0 });
  const autoId = useId();
  const buttonId = id || `select-${autoId.replace(/:/g, "")}`;
  const labelId = `${buttonId}-label`;
  const listId = `${buttonId}-list`;
  const opts = useMemo(() => options.map((o) => (typeof o === "object" ? o : { value: o, label: tr(o) })), [options]);
  const withSearch = searchable ?? true; // recherche dans toutes les listes (searchable={false} pour la retirer)
  const shown = useMemo(() => {
    const q = norm(query.trim());
    return q ? opts.filter((o) => norm(`${o.label} ${o.description || ""} ${o.meta || ""} ${o.keywords || ""}`).includes(q)) : opts;
  }, [opts, query]);
  const current = opts.find((o) => o.value === value);

  // Montage le temps du repli
  useEffect(() => {
    if (open) { setMounted(true); return undefined; }
    const t = window.setTimeout(() => { setMounted(false); setQuery(""); }, CLOSE_MS);
    return () => window.clearTimeout(t);
  }, [open]);

  // Placement sous le champ (ou au-dessus s'il manque de place), suivi au défilement et au redimensionnement
  const place = useCallback(() => {
    const box = buttonRef.current?.getBoundingClientRect();
    if (!box) return;
    // Coordonnées d'écran ramenées en longueurs CSS (taille d'affichage agrandie par zoom)
    const z = zoomRatio();
    const r = { left: box.left / z, top: box.top / z, bottom: box.bottom / z, width: box.width / z };
    const vh = window.innerHeight / z;
    const below = vh - r.bottom - 12;
    const above = r.top - 12;
    const up = below < Math.min(PANEL_MAX, 220) && above > below;
    const width = Math.max(r.width, 220);
    const vw = document.documentElement.clientWidth / z;
    setPos({ left: Math.max(8, Math.min(r.left, vw - width - 8)), width, top: up ? undefined : r.bottom + 6, bottom: up ? vh - r.top + 6 : undefined, max: Math.min(PANEL_MAX, Math.max(140, up ? above : below)) });
  }, []);
  useLayoutEffect(() => {
    if (!open) return undefined;
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => { window.removeEventListener("resize", place); window.removeEventListener("scroll", place, true); };
  }, [open, place]);

  // Fermeture au clic extérieur
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (buttonRef.current?.contains(e.target) || document.getElementById(listId)?.closest(".rv-select-panel")?.contains(e.target)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown, { passive: true });
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("touchstart", onDown); };
  }, [open, listId]);

  // L'option active reste visible au clavier
  useEffect(() => {
    if (!open || active < 0) return;
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  function openList() {
    if (disabled) return;
    const i = opts.findIndex((o) => o.value === value);
    setActive(i >= 0 ? i : 0);
    setOpen(true);
    if (withSearch) window.setTimeout(() => searchRef.current?.focus({ preventScroll: true }), 60);
  }
  function close(refocus = true) {
    setOpen(false);
    if (refocus) buttonRef.current?.focus({ preventScroll: true });
  }
  function choose(i) {
    const opt = shown[i];
    close();
    if (opt && opt.value !== value) onChange(opt.value);
  }

  function onKeyDown(e) {
    if (disabled) return;
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) { e.preventDefault(); openList(); }
      return;
    }
    switch (e.key) {
      case "ArrowDown": e.preventDefault(); setActive((a) => Math.min(shown.length - 1, a + 1)); break;
      case "ArrowUp": e.preventDefault(); setActive((a) => Math.max(0, a - 1)); break;
      case "Home": if (!withSearch) { e.preventDefault(); setActive(0); } break;
      case "End": if (!withSearch) { e.preventDefault(); setActive(shown.length - 1); } break;
      case "Enter": e.preventDefault(); choose(active); break;
      case " ": if (!withSearch) { e.preventDefault(); choose(active); } break;
      case "Escape": e.preventDefault(); e.stopPropagation(); close(); break;
      case "Tab": close(false); break;
      default:
        // Saisie rapide : aller à l'option qui commence par les lettres tapées
        if (!withSearch && e.key.length === 1 && /\S/.test(e.key)) {
          const now = Date.now();
          typeahead.current = { text: (now - typeahead.current.at < 700 ? typeahead.current.text : "") + norm(e.key), at: now };
          const i = shown.findIndex((o) => norm(o.label).startsWith(typeahead.current.text));
          if (i >= 0) setActive(i);
        }
    }
  }
  useEffect(() => { if (open && withSearch && query) setActive(0); }, [query, open, withSearch]);

  const panel = mounted && pos && createPortal(
    <div className={`rv-select-panel ${open ? "is-open" : "is-closing"}`} style={{ left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom }}>
      <GrowBox open={open} className="rv-select-box">
        {withSearch ? (
          <div className="flex items-center gap-2 px-3 py-2.5" style={{ borderBottom: "1px solid var(--separator)" }}>
            <Search size={14} style={{ color: "var(--text-muted)" }} aria-hidden />
            <input ref={searchRef} value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={onKeyDown} placeholder={tr("Rechercher")}
              className="flex-1 min-w-0 bg-transparent outline-none font-body text-[13px] rv-select-search" style={{ color: "var(--text-primary)" }}
              role="combobox" aria-expanded="true" aria-controls={listId} aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined} aria-label={tr("Rechercher dans {p0}", { p0: label || tr("la liste") })} autoComplete="off" />
          </div>
        ) : <div aria-hidden style={{ height: 6 }} />}
        <GlideList ref={listRef} id={listId} role="listbox" aria-labelledby={label ? labelId : undefined} tabIndex={-1}
          className="p-1.5 overflow-y-auto overscroll-contain" style={{ maxHeight: pos.max - (withSearch ? 46 : 6) }} activeKey={`${active}-${shown.length}`}>
          {shown.length === 0 && <div className="px-3 py-4 text-center font-body text-[13px]" style={{ color: "var(--text-muted)" }}>{tr("Aucun résultat")}</div>}
          {shown.map((opt, i) => {
            const selected = opt.value === value;
            const Icon = opt.icon;
            return (
              <div key={String(opt.value)} id={`${listId}-${i}`} data-index={i} role="option" aria-selected={selected} data-glide-item data-glide-active={i === active || undefined}
                onMouseDown={(e) => e.preventDefault()} onClick={() => choose(i)} onMouseEnter={() => setActive(i)}
                className="flex items-center gap-2.5 px-3 py-2.5 cursor-pointer" style={{ borderRadius: "var(--r-sm)" }}>
                <span className="rv-glide-shift flex-1 min-w-0 flex items-center gap-2.5">
                  {opt.media ? <span aria-hidden className="inline-flex flex-shrink-0">{opt.media}</span> : Icon && <Icon size={15} style={{ color: "var(--gold-dark)", flexShrink: 0 }} aria-hidden />}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-body text-[13px]" style={{ color: "var(--text-primary)", fontWeight: selected ? 600 : 400 }}>{opt.label}</span>
                    {opt.description && <span className="block truncate font-body text-[11px]" style={{ color: "var(--text-muted)" }}>{opt.description}</span>}
                  </span>
                  {opt.meta && <span className="flex-shrink-0 font-body text-[12px] tabular-nums" style={{ color: "var(--text-muted)" }}>{opt.meta}</span>}
                </span>
                {selected && <Check size={14} style={{ color: "var(--gold-dark)", flexShrink: 0 }} aria-hidden />}
              </div>
            );
          })}
        </GlideList>
      </GrowBox>
    </div>,
    document.body,
  );

  return (
    <div className={className}>
      {label && <label id={labelId} htmlFor={buttonId} className="label-tech block mb-2">{label}</label>}
      <button ref={buttonRef} id={buttonId} type="button" role="combobox" aria-haspopup="listbox" aria-expanded={open} aria-controls={listId}
        aria-labelledby={label ? `${labelId} ${buttonId}` : undefined} aria-label={!label ? ariaLabel : undefined} aria-activedescendant={open && !withSearch && active >= 0 ? `${listId}-${active}` : undefined}
        disabled={disabled} onClick={() => (open ? close() : openList())} onKeyDown={onKeyDown}
        className="rv-select-trigger rv-input w-full flex items-center justify-between gap-3 text-start" data-open={open || undefined}
        style={{ cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? 0.6 : 1 }}>
        <span className="flex items-center gap-2.5 min-w-0">
          {current?.media ? <span aria-hidden className="inline-flex flex-shrink-0">{current.media}</span> : current?.icon && <current.icon size={15} style={{ color: "var(--gold-dark)", flexShrink: 0 }} aria-hidden />}
          <span className="font-body text-[14px] truncate" style={{ color: current ? "var(--text-primary)" : "var(--text-muted)" }}>{current ? current.label : placeholder}</span>
          {current?.meta && <span className="flex-shrink-0 font-body text-[13px] tabular-nums" style={{ color: "var(--text-muted)" }}>{current.meta}</span>}
        </span>
        <ChevronDown size={16} aria-hidden className="flex-shrink-0" style={{ color: open ? "var(--gold-dark)" : "var(--text-muted)", transition: "transform 0.45s cubic-bezier(0.32, 0.72, 0, 1), color 0.3s", transform: open ? "rotate(180deg)" : "none" }} />
      </button>
      {panel}
    </div>
  );
}
