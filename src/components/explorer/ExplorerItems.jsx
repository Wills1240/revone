import { forwardRef, memo, useEffect, useRef } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { MoreHorizontal, Users } from "lucide-react";
import { formatBytes, formatDateTime } from "@/lib/format";
import { riskColor, riskLabel } from "@/components/files/fileUtils";
import { FolderGlyph, FileGlyph } from "./Glyphs";
import { EASE, splitName } from "./explorerUtils";
import { tr } from "@/i18n";

// Champ de renommage en place : Entrée valide, Échap annule, la sortie du champ valide aussi.
function InlineName({ initial, isFile, onCommit, onCancel, center }) {
  const ref = useRef(null);
  const done = useRef(false);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    el.focus();
    const [base] = isFile ? splitName(initial) : [initial];
    el.setSelectionRange(0, base.length);
  }, []);
  const finish = (ok) => { if (done.current) return; done.current = true; if (ok) onCommit(ref.current.value); else onCancel(); };
  return (
    <input ref={ref} defaultValue={initial} aria-label={tr("Nouveau nom")} maxLength={120} spellCheck={false} autoComplete="off"
      onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()} onMouseDown={(e) => e.stopPropagation()} draggable={false}
      onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") { e.preventDefault(); finish(true); } else if (e.key === "Escape") { e.preventDefault(); finish(false); } }}
      onBlur={() => finish(true)}
      className="rv-input" style={{ padding: "3px 8px", fontSize: 13, textAlign: center ? "center" : "start", minWidth: 0, width: "100%", borderRadius: 8 }} />
  );
}

// Case de sélection : le fond or se remplit en ressort, le trait se dessine, une onde part du centre ; au décochage
// le trait se retire et le fond se vide. Visible au survol, dès qu'une sélection existe et en permanence sur écran tactile.
function Check({ checked, visible, onToggle, label, reduce }) {
  const spring = { type: "spring", stiffness: 520, damping: 26, mass: 0.7 };
  return (
    <button type="button" role="checkbox" aria-checked={checked} aria-label={label} tabIndex={-1} draggable={false}
      onClick={(e) => { e.stopPropagation(); onToggle(e); }} onDoubleClick={(e) => e.stopPropagation()} onMouseDown={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}
      className={`rv-ex-check${visible ? " is-visible" : ""}`}
      style={{ width: 24, height: 24, display: "grid", placeItems: "center", borderRadius: 8, flexShrink: 0, position: "relative" }}>
      <motion.span aria-hidden initial={false}
        animate={{ scale: checked ? 1 : 1, background: checked ? "linear-gradient(180deg, var(--gold-light), var(--gold))" : "var(--bg-card)", boxShadow: checked ? "0 0 0 1px var(--gold-dark), 0 4px 10px rgba(201,162,74,0.45)" : "0 0 0 1.5px var(--border-strong), 0 1px 2px rgba(0,0,0,0.08)" }}
        whileTap={reduce ? undefined : { scale: 0.82 }} transition={spring}
        style={{ width: 20, height: 20, borderRadius: 7, display: "grid", placeItems: "center" }}>
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden>
          <motion.path d="M2.2 6.4 L4.9 9 L9.9 3.2" stroke="var(--on-gold, #fff)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" initial={false}
            animate={{ pathLength: checked ? 1 : 0, opacity: checked ? 1 : 0 }} transition={reduce ? { duration: 0 } : { pathLength: { duration: 0.28, ease: EASE, delay: checked ? 0.05 : 0 }, opacity: { duration: 0.12 } }} />
        </svg>
      </motion.span>
      <AnimatePresence>
        {checked && !reduce && (
          <motion.span key="ring" aria-hidden initial={{ scale: 0.7, opacity: 0.55 }} animate={{ scale: 1.9, opacity: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.55, ease: EASE }}
            style={{ position: "absolute", width: 20, height: 20, borderRadius: 9, boxShadow: "0 0 0 2px var(--gold)", pointerEvents: "none" }} />
        )}
      </AnimatePresence>
    </button>
  );
}

const Item = forwardRef(function Item(props, ref) {
  const { kind, data, view, cols, flags, index, selected, cut, over, canDrop, renaming, count, shared, locationLabel, handlers, onMore, onCheck, selectionMode, onRenameCommit, onRenameCancel, focused } = props;
  const reduce = useReducedMotion();
  const isFolder = kind === "folder";
  const canSelect = !data._shared;
  const name = isFolder ? data.name : data.display_name;
  const ring = over ? (canDrop ? "inset 0 0 0 2px var(--gold)" : "inset 0 0 0 2px var(--crimson)") : selected ? "inset 0 0 0 1.5px var(--gold)" : "none";
  const bg = over ? (canDrop ? "var(--gold-subtle)" : "var(--crimson-bg)") : selected ? "var(--gold-subtle)" : "transparent";
  const enter = reduce ? false : { opacity: 0, scale: 0.94, y: 6 };
  const t = { duration: 0.38, ease: EASE, delay: Math.min(index, 14) * 0.018 };
  const meta = isFolder
    ? (count === 0 ? tr("Dossier vide") : count === 1 ? tr("1 fichier") : tr("{p0} fichiers", { p0: count }))
    : (data.size_bytes != null ? formatBytes(data.size_bytes) : "");

  if (view === "grid") {
    return (
      <motion.div ref={ref} layout="position" initial={enter} animate={{ opacity: cut ? 0.45 : 1, scale: 1, y: 0 }} exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.9 }} transition={t}
        role="option" aria-selected={selected} data-key={`${kind}:${data.id}`} data-kind={kind} tabIndex={focused ? 0 : -1} draggable={!renaming && !data._shared} {...handlers}
        className="group relative flex flex-col items-center text-center select-none cursor-default"
        style={{ padding: "14px 8px 10px", borderRadius: 16, background: bg, boxShadow: ring, transition: "background 0.2s, box-shadow 0.2s", outline: "none" }}>
        <div style={{ height: 66, display: "flex", alignItems: "flex-end", justifyContent: "center", transform: over && canDrop ? "translateY(-3px) scale(1.06)" : "none", transition: "transform 0.45s cubic-bezier(0.32,0.72,0,1)", filter: "drop-shadow(0 6px 10px rgba(0,0,0,0.12))" }}>
          {isFolder ? <FolderGlyph color={data.color} size={66} open={over && canDrop} full={count > 0} /> : <FileGlyph file={data} size={62} />}
        </div>
        <div className="mt-2 w-full min-w-0">
          {renaming ? (
            <InlineName initial={name} isFile={!isFolder} onCommit={onRenameCommit} onCancel={onRenameCancel} center />
          ) : (
            <div className="font-body text-[13px] leading-snug break-words" title={name} style={{ color: "var(--text-primary)", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{name}</div>
          )}
          <div className="mt-0.5 font-display text-[10px] uppercase tracking-[0.1em] truncate" style={{ color: "var(--text-muted)" }}>{locationLabel || meta}</div>
        </div>
        {canSelect && (
          <span className="absolute top-2 end-2 inline-flex" style={{ zIndex: 2 }}>
            <Check checked={selected} visible={selected || selectionMode} onToggle={onCheck} reduce={reduce} label={tr("Sélectionner {p0}", { p0: name })} />
          </span>
        )}
        {shared && <span className="absolute top-2 start-2 inline-flex" title={tr("PARTAGÉ")} style={{ color: "var(--ice)" }}><Users size={13} aria-hidden /></span>}
        <button type="button" tabIndex={-1} aria-label={tr("Actions pour {p0}", { p0: name })} onClick={(e) => { e.stopPropagation(); onMore(e); }}
          className="rv-iconbtn absolute top-1.5 start-1.5 opacity-0 group-hover:opacity-100 focus:opacity-100" style={{ width: 26, height: 26, background: "var(--bg-translucent)", display: shared ? "none" : undefined }}>
          <MoreHorizontal size={15} aria-hidden />
        </button>
      </motion.div>
    );
  }

  return (
    <motion.div ref={ref} layout="position" initial={enter} animate={{ opacity: cut ? 0.45 : 1, scale: 1, y: 0 }} exit={reduce ? { opacity: 0 } : { opacity: 0, x: -12 }} transition={t}
      role="option" aria-selected={selected} data-key={`${kind}:${data.id}`} data-kind={kind} tabIndex={focused ? 0 : -1} draggable={!renaming && !data._shared} {...handlers}
      className="group grid items-center gap-3 select-none cursor-default"
      style={{ gridTemplateColumns: cols, padding: "0 12px", height: 50, borderRadius: 12, background: bg, boxShadow: ring, transition: "background 0.2s, box-shadow 0.2s", outline: "none" }}>
      <div className="flex items-center gap-3 min-w-0">
        {canSelect ? <Check checked={selected} visible={selected || selectionMode} onToggle={onCheck} reduce={reduce} label={tr("Sélectionner {p0}", { p0: name })} /> : <span style={{ width: 24, flexShrink: 0 }} />}
        <span className="flex-shrink-0 inline-flex items-center justify-center" style={{ width: 34, transform: over && canDrop ? "scale(1.12)" : "none", transition: "transform 0.4s cubic-bezier(0.32,0.72,0,1)" }}>
          {isFolder ? <FolderGlyph color={data.color} size={30} open={over && canDrop} full={count > 0} /> : <FileGlyph file={data} size={32} />}
        </span>
        <div className="min-w-0 flex-1">
          {renaming ? (
            <InlineName initial={name} isFile={!isFolder} onCommit={onRenameCommit} onCancel={onRenameCancel} />
          ) : (
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-body text-[14px] truncate" title={name} style={{ color: "var(--text-primary)" }}>{name}</span>
              {shared && (
                <span className="inline-flex items-center gap-1 label-tech px-1.5 py-0.5 flex-shrink-0" style={{ background: "var(--ice-bg)", color: "var(--ice)", borderRadius: "var(--r-pill)", fontSize: 9 }}>
                  <Users size={9} aria-hidden />{tr("PARTAGÉ")}
                </span>
              )}
            </div>
          )}
          {locationLabel && <div className="font-display text-[10px] uppercase tracking-[0.1em] truncate" style={{ color: "var(--text-muted)" }}>{locationLabel}</div>}
        </div>
      </div>
      {flags.date && <span className="font-body text-[12px] truncate" style={{ color: "var(--text-secondary)" }}>{data.created_date ? formatDateTime(data.created_date, { dateStyle: "medium" }) : ""}</span>}
      {flags.size && <span className="font-body text-[12px]" style={{ color: "var(--text-secondary)" }}>{isFolder ? meta : (data.size_bytes != null ? formatBytes(data.size_bytes) : "")}</span>}
      {flags.risk && (
        <span className="font-display text-[10px] uppercase tracking-[0.1em]" style={{ color: isFolder ? "var(--text-muted)" : riskColor(data.risk_level) }}>{isFolder ? "" : riskLabel(data.risk_level)}</span>
      )}
      <button type="button" tabIndex={-1} aria-label={tr("Actions pour {p0}", { p0: name })} onClick={(e) => { e.stopPropagation(); onMore(e); }}
        className="rv-iconbtn opacity-60 group-hover:opacity-100 focus:opacity-100" style={{ width: 30, height: 30 }}>
        <MoreHorizontal size={16} aria-hidden />
      </button>
    </motion.div>
  );
});

export default memo(Item);
