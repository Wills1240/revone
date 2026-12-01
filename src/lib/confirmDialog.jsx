import { useEffect, useRef, useState } from "react";
import { ShieldQuestion, AlertTriangle, X } from "lucide-react";

let openDialog = null;

export function confirmAction(options) {
  const opts = typeof options === "string" ? { message: options } : (options || {});
  return new Promise((resolve) => {
    if (openDialog) {
      openDialog(opts, resolve);
    } else {
      resolve(window.confirm(opts.message || opts.title || ""));
    }
  });
}

export function ConfirmHost() {
  const [open, setOpen] = useState(false);
  const [opts, setOpts] = useState({});
  const resolverRef = useRef(null);

  useEffect(() => {
    openDialog = (nextOpts, resolve) => {
      if (resolverRef.current) resolverRef.current(false);
      resolverRef.current = resolve;
      setOpts(nextOpts || {});
      setOpen(true);
    };
    return () => { openDialog = null; };
  }, []);

  function finish(result) {
    setOpen(false);
    const r = resolverRef.current;
    resolverRef.current = null;
    if (r) r(result);
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === "Escape") finish(false);
      else if (e.key === "Enter") finish(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!open) return null;

  const isDanger = opts.variant === "danger";
  const accent = isDanger ? "var(--crimson)" : "var(--gold-dark)";
  const Icon = isDanger ? AlertTriangle : ShieldQuestion;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[10000] flex items-center justify-center p-5"
      style={{ background: "rgba(0,0,0,0.62)" }}
      onMouseDown={(e) => { if (e.target === e.currentTarget) finish(false); }}
    >
      <div
        className="w-full max-w-md animate-slide-up"
        style={{
          background: "var(--bg-elevated)",
          border: `2px solid ${isDanger ? "var(--crimson)" : "var(--border-strong)"}`,
          borderRadius: 4,
          boxShadow: "var(--shadow-lg)",
          padding: 24,
        }}
      >
        <div className="flex items-start gap-3">
          <div
            className="flex items-center justify-center flex-shrink-0"
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              background: isDanger ? "var(--crimson-bg)" : "var(--gold-subtle)",
              border: `1px solid ${isDanger ? "var(--crimson)" : "var(--border-strong)"}`,
            }}
          >
            <Icon size={20} style={{ color: accent }} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="label-tech" style={{ color: accent }}>
              {opts.eyebrow || (isDanger ? "◈ ACTION IRRÉVERSIBLE" : "◈ CONFIRMATION")}
            </div>
            <h2 className="font-display text-[16px] mt-1" style={{ color: "var(--text-primary)", letterSpacing: "0.04em" }}>
              {opts.title || "CONFIRMER L'ACTION"}
            </h2>
          </div>
          <button type="button" onClick={() => finish(false)} aria-label="Fermer" style={{ color: "var(--text-muted)", flexShrink: 0 }}>
            <X size={18} />
          </button>
        </div>

        <p className="font-body text-[13px] mt-4 leading-relaxed" style={{ color: "var(--text-secondary)" }}>
          {opts.message}
        </p>

        {opts.detail && (
          <div
            className="mt-3 p-3 font-body text-[12px] leading-relaxed"
            style={{
              background: isDanger ? "var(--crimson-bg)" : "var(--gold-subtle)",
              border: `1px solid ${isDanger ? "rgba(192,57,43,0.25)" : "var(--border-strong)"}`,
              borderRadius: 3,
              color: isDanger ? "var(--crimson)" : "var(--text-secondary)",
            }}
          >
            {opts.detail}
          </div>
        )}

        <div className="mt-6 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
          <button type="button" onClick={() => finish(false)} className="btn-secondary" style={{ padding: "10px 16px" }}>
            {opts.cancelLabel || "ANNULER"}
          </button>
          <button type="button" onClick={() => finish(true)} className={isDanger ? "btn-danger" : "btn-primary"} style={{ padding: "10px 16px" }}>
            <span>{opts.confirmLabel || "CONFIRMER"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}