import { useEffect, useMemo, useState } from "react";
import { ChevronRight, FolderInput, FolderPlus, HardDrive } from "lucide-react";
import Modal from "@/components/revone/Modal";
import { FolderGlyph } from "./Glyphs";
import { pathOf } from "./explorerUtils";
import { tr } from "@/i18n";

// Choix d'un dossier de destination (déplacer ou copier vers), pour le clavier et l'écran tactile où le
// glisser-déposer n'existe pas. Les dossiers interdits (le dossier lui-même et ses descendants) sont grisés.
export default function FolderPicker({ open, mode, index, blocked, initialId, count, onPick, onClose, onCreateFolder }) {
  const [sel, setSel] = useState(null);
  const [expanded, setExpanded] = useState(() => new Set());
  const isCopy = mode === "copy";

  useEffect(() => {
    if (!open) return;
    setSel(initialId ?? null);
    setExpanded(new Set(pathOf(index, initialId ?? null).map((f) => f.id)));
  }, [open]);

  const rows = useMemo(() => {
    const out = [{ id: null, name: tr("Mes fichiers"), depth: 0, hasKids: false, root: true }];
    const walk = (parent, depth) => {
      for (const f of index.children.get(parent) || []) {
        const kids = (index.children.get(f.id) || []).length > 0;
        out.push({ id: f.id, name: f.name, color: f.color, depth, hasKids: kids });
        if (kids && expanded.has(f.id)) walk(f.id, depth + 1);
      }
    };
    walk(null, 1);
    return out;
  }, [index, expanded]);

  const toggle = (id) => setExpanded((cur) => { const n = new Set(cur); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const noun = count > 1 ? tr("{p0} éléments", { p0: count }) : tr("1 élément");

  return (
    <Modal open={open} onClose={onClose} icon={FolderInput} size="md" eyebrow={isCopy ? tr("COPIER VERS") : tr("DÉPLACER VERS")}
      title={isCopy ? tr("Copier {p0}", { p0: noun }) : tr("Déplacer {p0}", { p0: noun })} description={tr("Choisissez le dossier de destination. Le contenu reste chiffré et protégé comme avant.")}
      footer={(
        <div className="flex items-center justify-between gap-3 flex-wrap">
          {onCreateFolder ? (
            <button type="button" className="btn-secondary inline-flex items-center gap-2" onClick={async () => { const f = await onCreateFolder(sel); if (f) { setSel(f.id); setExpanded((c) => new Set([...c, ...(sel ? [sel] : [])])); } }}>
              <FolderPlus size={14} aria-hidden />{tr("NOUVEAU DOSSIER")}
            </button>
          ) : <span />}
          <div className="flex items-center gap-2">
            <button type="button" className="btn-secondary" onClick={onClose}>{tr("ANNULER")}</button>
            <button type="button" className="btn-primary" disabled={blocked.has(sel ?? "root")} onClick={() => onPick(sel)}><span>{isCopy ? tr("COPIER ICI") : tr("DÉPLACER ICI")}</span></button>
          </div>
        </div>
      )}>
      <div role="tree" aria-label={tr("Dossiers")} className="rv-inset p-2" style={{ maxHeight: 320, overflowY: "auto" }}>
        {rows.map((r) => {
          const disabled = blocked.has(r.id ?? "root");
          const active = sel === r.id;
          return (
            <div key={r.id ?? "root"} role="treeitem" aria-selected={active} aria-disabled={disabled}
              onClick={() => !disabled && setSel(r.id)} onDoubleClick={() => !disabled && onPick(r.id)}
              className="flex items-center gap-1 select-none"
              style={{ paddingInlineStart: 6 + r.depth * 16, paddingInlineEnd: 8, height: 36, borderRadius: 10, marginBlock: 1, cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? 0.4 : 1,
                background: active ? "var(--gold-subtle)" : "transparent", boxShadow: active ? "inset 0 0 0 1.5px var(--gold)" : "none", transition: "background 0.16s" }}>
              <button type="button" tabIndex={-1} aria-label={expanded.has(r.id) ? tr("Replier") : tr("Déplier")} onClick={(e) => { e.stopPropagation(); if (r.hasKids) toggle(r.id); }}
                className="rv-iconbtn" style={{ width: 22, height: 22, opacity: r.hasKids ? 1 : 0, pointerEvents: r.hasKids ? "auto" : "none" }}>
                <ChevronRight size={13} aria-hidden style={{ transform: `rotate(${expanded.has(r.id) ? 90 : 0}deg)`, transition: "transform 0.3s cubic-bezier(0.32,0.72,0,1)" }} className="rtl:-scale-x-100" />
              </button>
              <span className="inline-flex" style={{ width: 24, justifyContent: "center" }}>
                {r.root ? <HardDrive size={16} aria-hidden style={{ color: "var(--text-muted)" }} /> : <FolderGlyph color={r.color} size={22} open={active} />}
              </span>
              <span className="truncate font-body text-[13px]" style={{ color: "var(--text-primary)" }}>{r.name}</span>
            </div>
          );
        })}
      </div>
    </Modal>
  );
}
