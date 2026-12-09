import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion, useReducedMotion } from "framer-motion";
import { Check } from "lucide-react";
import { EASE, FOLDER_COLORS, folderColorList } from "./explorerUtils";
import { tr } from "@/i18n";

// Menu contextuel : verre dépoli, ouverture élastique depuis le point de clic, navigation au clavier.
// items : { label, icon, shortcut, onSelect, danger, disabled } | { type: "sep" } | { type: "colors", value, onPick } | { type: "title", label }
export default function ContextMenu({ at, items, onClose, label }) {
  const ref = useRef(null);
  const reduce = useReducedMotion();
  const [pos, setPos] = useState({ x: at?.x || 0, y: at?.y || 0, ready: false });
  const [active, setActive] = useState(-1);
  const actionable = items.map((it, i) => (!it.type && !it.disabled ? i : -1)).filter((i) => i >= 0);

  // Le menu reste entièrement dans la fenêtre
  useLayoutEffect(() => {
    const el = ref.current; if (!el || !at) return;
    const r = el.getBoundingClientRect(); const m = 8;
    const x = Math.max(m, Math.min(at.x, window.innerWidth - r.width - m));
    const y = Math.max(m, Math.min(at.y, window.innerHeight - r.height - m));
    setPos({ x, y, ready: true });
  }, [at, items.length]);

  useEffect(() => {
    if (!at) return undefined;
    const down = (e) => { if (!ref.current?.contains(e.target)) onClose(); };
    const key = (e) => {
      if (e.key === "Escape") { e.preventDefault(); onClose(); return; }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const pool = actionable; if (!pool.length) return;
        const at0 = pool.indexOf(active);
        const next = e.key === "ArrowDown" ? pool[(at0 + 1) % pool.length] : pool[(at0 - 1 + pool.length) % pool.length];
        setActive(at0 === -1 && e.key === "ArrowUp" ? pool[pool.length - 1] : next);
      } else if (e.key === "Enter" && active >= 0) {
        e.preventDefault(); const it = items[active]; if (it && !it.disabled && !it.type) { onClose(); it.onSelect?.(); }
      }
    };
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("keydown", key, true);
    window.addEventListener("resize", onClose);
    window.addEventListener("blur", onClose);
    window.addEventListener("wheel", onClose, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", down, true); window.removeEventListener("keydown", key, true);
      window.removeEventListener("resize", onClose); window.removeEventListener("blur", onClose); window.removeEventListener("wheel", onClose);
    };
  }, [at, active, items, onClose]);

  if (!at) return null;
  return createPortal(
    <motion.div ref={ref} role="menu" aria-label={label || tr("Actions")} dir="auto"
      initial={reduce ? false : { opacity: 0, scale: 0.92, y: -4 }} animate={{ opacity: pos.ready ? 1 : 0, scale: 1, y: 0 }}
      transition={{ duration: 0.22, ease: EASE }}
      style={{
        position: "fixed", left: pos.x, top: pos.y, zIndex: 10500, width: "max-content", minWidth: 224, maxWidth: 300, padding: 6, transformOrigin: "top left",
        background: "var(--bg-popover)", borderRadius: 14, boxShadow: "var(--shadow-float)", backdropFilter: "blur(24px) saturate(160%)", WebkitBackdropFilter: "blur(24px) saturate(160%)",
      }}
      onContextMenu={(e) => e.preventDefault()}>
      {items.map((it, i) => {
        if (it.type === "sep") return <div key={`s${i}`} role="separator" style={{ height: 1, margin: "5px 8px", background: "var(--separator)" }} />;
        if (it.type === "title") return <div key={`t${i}`} className="label-tech" style={{ padding: "6px 10px 4px", fontSize: 9 }}>{it.label}</div>;
        if (it.type === "colors") {
          return (
            <div key={`c${i}`} role="group" aria-label={tr("Couleur du dossier")} className="flex items-center gap-1.5" style={{ padding: "6px 10px 8px" }}>
              {folderColorList().map(([id, name]) => (
                <button key={id} type="button" title={name} aria-label={name} aria-pressed={it.value === id} onClick={() => { onClose(); it.onPick(id); }}
                  className="rv-press" style={{ width: 20, height: 20, borderRadius: 999, background: `linear-gradient(180deg, ${FOLDER_COLORS[id][2]}, ${FOLDER_COLORS[id][1]})`, outline: it.value === id ? "2px solid var(--text-primary)" : "none", outlineOffset: 2, display: "grid", placeItems: "center" }}>
                  {it.value === id && <Check size={11} color="#fff" aria-hidden />}
                </button>
              ))}
            </div>
          );
        }
        const Icon = it.icon;
        return (
          <button key={it.label} type="button" role="menuitem" disabled={it.disabled} onMouseEnter={() => !it.disabled && setActive(i)} onMouseLeave={() => setActive(-1)}
            onClick={() => { onClose(); it.onSelect?.(); }}
            className="w-full flex items-center gap-3 text-start font-body text-[13px]"
            style={{
              padding: "8px 10px", borderRadius: 9, color: it.danger ? "var(--crimson)" : "var(--text-primary)", opacity: it.disabled ? 0.4 : 1, cursor: it.disabled ? "default" : "pointer",
              background: active === i ? (it.danger ? "var(--crimson-bg)" : "var(--bg-hover)") : "transparent", transition: "background 0.12s",
            }}>
            <span style={{ width: 16, display: "inline-flex", justifyContent: "center", color: it.danger ? "var(--crimson)" : "var(--text-secondary)" }}>{Icon && <Icon size={15} aria-hidden />}</span>
            <span className="flex-1 truncate">{it.label}</span>
            {it.shortcut && <span className="font-display text-[10px] tracking-[0.08em]" style={{ color: "var(--text-muted)" }}>{it.shortcut}</span>}
          </button>
        );
      })}
    </motion.div>,
    document.body
  );
}
