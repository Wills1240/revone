// Confirmation d'action : confirmAction(options) ouvre la fenêtre commune (Modal) et rend une promesse (true si
// l'utilisateur confirme). Elle hérite de toute la grammaire des fenêtres : atterrissage, icône volante depuis le
// bouton qui l'a demandée, envol à la fermeture. Le bouton de confirmation a le focus : Entrée confirme, Échap annule.
import { useEffect, useRef, useState } from "react";
import { ShieldQuestion, AlertTriangle } from "lucide-react";
import Modal from "@/components/revone/Modal";
import { tr } from "@/i18n";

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

  // La réponse est rendue immédiatement ; la fenêtre joue son envol pendant ce temps
  function finish(result) {
    const r = resolverRef.current;
    resolverRef.current = null;
    setOpen(false);
    if (r) r(result);
  }

  const isDanger = opts.variant === "danger";
  return (
    <Modal open={open} onClose={() => finish(false)} z={10100} size="md" tone={isDanger ? "danger" : "default"}
      icon={isDanger ? AlertTriangle : ShieldQuestion}
      eyebrow={opts.eyebrow || (isDanger ? tr("ACTION IRRÉVERSIBLE") : tr("CONFIRMATION"))}
      title={opts.title || tr("CONFIRMER L'ACTION")}
      footer={(
        <>
          <button type="button" onClick={() => finish(false)} className="btn-secondary" style={{ padding: "10px 16px" }}>{opts.cancelLabel || tr("ANNULER")}</button>
          <button type="button" data-autofocus onClick={() => finish(true)} className={isDanger ? "btn-danger" : "btn-primary"} style={{ padding: "10px 16px" }}>
            <span>{opts.confirmLabel || tr("CONFIRMER")}</span>
          </button>
        </>
      )}>
      <p className="font-body text-[13px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>{opts.message}</p>
      {opts.detail && (
        <div className={`mt-3 rv-callout font-body text-[12px] leading-relaxed ${isDanger ? "rv-callout--crimson" : "rv-callout--gold"}`}>
          {opts.detail}
        </div>
      )}
    </Modal>
  );
}
