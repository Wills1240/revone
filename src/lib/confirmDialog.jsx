import { useEffect, useRef, useState } from "react";
import { ShieldQuestion, AlertTriangle, X } from "lucide-react";
import GrowBox from "@/components/revone/GrowBox";

const CLOSE_MS = 450;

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
  const [closing, setClosing] = useState(false);
  const closeTimer = useRef(null);
  const confirmRef = useRef(null);
  const [opts, setOpts] = useState({});
  const resolverRef = useRef(null);

  useEffect(() => {
    openDialog = (nextOpts, resolve) => {
      if (resolverRef.current) resolverRef.current(false);
      resolverRef.current = resolve;
      setOpts(nextOpts || {});
      clearTimeout(closeTimer.current);
      setClosing(false);
      setOpen(true);
    };
    return () => { openDialog = null; };
  }, []);

  // La fenêtre se replie (GrowBox) puis disparaît ; la réponse est rendue immédiatement
  function finish(result) {
    setClosing(true);
    clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => { setOpen(false); setClosing(false); }, CLOSE_MS);
    const r = resolverRef.current;
    resolverRef.current = null;
    if (r) r(result);
  }

  useEffect(() => {
    if (!open || closing) return;
    const t = setTimeout(() => confirmRef.current?.focus(), 200);
    const onKey = (e) => {
      if (e.key === "Escape") finish(false);
      else if (e.key === "Enter") finish(true);
    };
    window.addEventListener("keydown", onKey);
    return () => { clearTimeout(t); window.removeEventListener("keydown", onKey); };
  }, [open, closing]);

  if (!open) return null;

  const isDanger = opts.variant === "danger";
  const accent = isDanger ? "var(--crimson)" : "var(--gold-dark)";
  const Icon = isDanger ? AlertTriangle : ShieldQuestion;

  return (
    <div className={`rv-modal rv-modal--top fixed inset-0 z-[10000] flex justify-center px-5 ${closing ? "is-closing" : "is-open"}`}
      onMouseDown={(e) => { if (e.target === e.currentTarget) finish(false); }}>
      <div className="rv-modal__backdrop" aria-hidden />
      {/* La fenêtre apparaît réduite à son titre, puis s'agrandit en glissant jusqu'à la taille de son contenu */}
      <GrowBox open={!closing} role="dialog" aria-modal="true" aria-labelledby="rv-confirm-title" aria-describedby="rv-confirm-message"
        className="rv-modal__card relative w-full max-w-md"
        style={{ border: `1px solid ${isDanger ? "var(--crimson)" : "var(--border-strong)"}` }}>
        <div className="flex items-start gap-3 px-6 pt-6 pb-3">
          <div className="flex items-center justify-center flex-shrink-0" aria-hidden
            style={{ width: 44, height: 44, borderRadius: 22, background: isDanger ? "var(--crimson-bg)" : "var(--gold-subtle)", border: `1px solid ${isDanger ? "var(--crimson)" : "var(--border-strong)"}` }}>
            <Icon size={20} style={{ color: accent }} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="label-tech" style={{ color: accent }}>{opts.eyebrow || (isDanger ? "◈ ACTION IRRÉVERSIBLE" : "◈ CONFIRMATION")}</div>
            <h2 id="rv-confirm-title" className="font-display text-[16px] mt-1" style={{ color: "var(--text-primary)", letterSpacing: "0.04em" }}>{opts.title || "CONFIRMER L'ACTION"}</h2>
          </div>
          <button type="button" onClick={() => finish(false)} aria-label="Fermer" className="rv-iconbtn" style={{ flexShrink: 0 }}><X size={18} /></button>
        </div>
        <div className="px-6 pb-6">
          <p id="rv-confirm-message" className="font-body text-[13px] mt-1 leading-relaxed" style={{ color: "var(--text-secondary)" }}>{opts.message}</p>
          {opts.detail && (
            <div className="mt-3 p-3 font-body text-[12px] leading-relaxed"
              style={{ background: isDanger ? "var(--crimson-bg)" : "var(--gold-subtle)", border: `1px solid ${isDanger ? "var(--crimson)" : "var(--border-strong)"}`, borderRadius: 8, color: isDanger ? "var(--crimson)" : "var(--text-secondary)" }}>
              {opts.detail}
            </div>
          )}
          <div className="mt-6 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
            <button type="button" onClick={() => finish(false)} className="btn-secondary" style={{ padding: "10px 16px" }}>{opts.cancelLabel || "ANNULER"}</button>
            <button ref={confirmRef} type="button" onClick={() => finish(true)} className={isDanger ? "btn-danger" : "btn-primary"} style={{ padding: "10px 16px" }}>
              <span>{opts.confirmLabel || "CONFIRMER"}</span>
            </button>
          </div>
        </div>
      </GrowBox>
    </div>
  );
}