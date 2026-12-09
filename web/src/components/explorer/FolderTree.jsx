import { memo } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronRight, HardDrive } from "lucide-react";
import { FolderGlyph } from "./Glyphs";
import { EASE } from "./explorerUtils";
import { tr } from "@/i18n";

// Arborescence latérale : un dossier par ligne, déploiement animé, chaque ligne reçoit les glisser-déposer.
// dnd : { over, handlers(id) } ; l'identifiant null désigne la racine.
function FolderTree({ index, counts, currentId, expanded, onToggle, onNavigate, dnd, onContext, pathIds }) {
  const reduce = useReducedMotion();
  const rootActive = currentId === null;

  const renderRow = ({ id, name, color, depth, hasChildren, open, count, icon }) => {
    const active = currentId === id;
    const over = dnd.over === (id ?? "__root__");
    const onPath = !active && pathIds.has(id);
    return (
      <div key="row" role="treeitem" aria-selected={active} aria-expanded={hasChildren ? open : undefined} tabIndex={-1} data-drop-id={id === null ? "root" : id}
        onClick={() => onNavigate(id)} onContextMenu={(e) => { e.preventDefault(); onContext?.(e, id); }} {...dnd.handlers(id)}
        className="group flex items-center gap-1 cursor-pointer select-none"
        style={{
          paddingInlineStart: 6 + depth * 14, paddingInlineEnd: 8, height: 34, borderRadius: 10, marginBlock: 1,
          background: over ? "var(--gold-subtle)" : active ? "var(--bg-hover)" : "transparent",
          boxShadow: over ? "inset 0 0 0 1.5px var(--gold)" : "none",
          color: active ? "var(--text-primary)" : "var(--text-secondary)", transition: "background 0.18s, box-shadow 0.18s",
        }}>
        <button type="button" tabIndex={-1} aria-label={open ? tr("Replier") : tr("Déplier")} onClick={(e) => { e.stopPropagation(); if (hasChildren) onToggle(id); }}
          className="rv-iconbtn" style={{ width: 22, height: 22, flexShrink: 0, opacity: hasChildren ? 1 : 0, pointerEvents: hasChildren ? "auto" : "none" }}>
          <ChevronRight size={13} aria-hidden style={{ transform: `rotate(${open ? 90 : 0}deg)`, transition: "transform 0.3s cubic-bezier(0.32,0.72,0,1)" }} className="rtl:-scale-x-100" />
        </button>
        <span className="flex-shrink-0 inline-flex" style={{ width: 22, justifyContent: "center" }}>
          {icon || <FolderGlyph color={color} size={20} open={active || over} />}
        </span>
        <span className="flex-1 min-w-0 truncate font-body text-[13px]" style={{ fontWeight: active || onPath ? 600 : 400 }}>{name}</span>
        {count > 0 && <span className="font-display text-[10px] tracking-[0.06em]" style={{ color: "var(--text-muted)" }}>{count}</span>}
      </div>
    );
  };

  const renderBranch = (parent, depth) => {
    const list = index.children.get(parent) || [];
    return list.map((f) => {
      const kids = (index.children.get(f.id) || []).length > 0;
      const open = expanded.has(f.id);
      return (
        <div key={f.id}>
          {renderRow({ id: f.id, name: f.name, color: f.color, depth, hasChildren: kids, open, count: counts.get(f.id) || 0 })}
          <AnimatePresence initial={false}>
            {kids && open && (
              <motion.div key="kids" role="group" initial={reduce ? false : { height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
                transition={{ duration: 0.34, ease: EASE }} style={{ overflow: "hidden" }}>
                {renderBranch(f.id, depth + 1)}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      );
    });
  };

  return (
    <nav role="tree" aria-label={tr("Arborescence des dossiers")} className="p-2">
      {renderRow({ id: null, name: tr("Mes fichiers"), depth: 0, hasChildren: (index.children.get(null) || []).length > 0, open: true, count: counts.get(null) || 0,
        icon: <HardDrive size={16} aria-hidden style={{ color: rootActive ? "var(--gold-dark)" : "var(--text-muted)" }} /> })}
      {renderBranch(null, 1)}
    </nav>
  );
}

export default memo(FolderTree);
