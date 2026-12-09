import { AlertTriangle, Loader2, X } from "lucide-react";
import { formatBytes } from "@/lib/format";
import { tr } from "@/i18n";

// Progression d'un envoi : barre, octets transmis et bouton « Annuler » (tant que l'envoi n'est pas terminé).
export function UploadProgress({ upload, onCancel }) {
  if (!upload) return null;
  const { name, size, progress, phase } = upload;
  const sending = phase === "uploading";
  const status = phase === "checking" ? tr("Vérification de la taille") : phase === "indexing" ? "Indexation en cours" : `${progress} %`;
  return (
    <div className="rv-inset p-4">
      <div className="flex items-center gap-3">
        <Loader2 size={16} className="animate-spin flex-shrink-0" style={{ color: "var(--gold-dark)" }} aria-hidden />
        <div className="flex-1 min-w-0">
          <div className="font-body text-[13px] truncate" style={{ color: "var(--text-primary)" }} title={name}>{name}</div>
          <div className="mt-0.5 font-display text-[10px] uppercase tracking-[0.1em]" style={{ color: "var(--text-muted)" }} aria-live="polite">
            {sending ? tr("{p0} sur {p1} ({p2} %)", { p0: formatBytes(Math.round((size * progress) / 100)), p1: formatBytes(size), p2: progress }) : status}
          </div>
        </div>
        {phase !== "indexing" && (
          <button type="button" onClick={onCancel} className="btn-secondary inline-flex items-center gap-1.5 flex-shrink-0" style={{ padding: "8px 12px" }}>
            <X size={12} aria-hidden />{" "}{tr("ANNULER")}</button>
        )}
      </div>
      <div className="mt-3 h-1.5 overflow-hidden" style={{ background: "var(--bg-hover)", borderRadius: "var(--r-pill)" }}
        role="progressbar" aria-label={tr("Envoi de {p0}", { p0: name })} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} aria-valuetext={status}>
        <div className="h-full" style={{ width: `${phase === "indexing" ? 100 : progress}%`, background: "var(--gold)", borderRadius: "var(--r-pill)", transition: "width 0.35s cubic-bezier(0.32, 0.72, 0, 1)" }} />
      </div>
    </div>
  );
}

// Refus ou échec d'un import : message persistant jusqu'à la prochaine action.
export function UploadError({ error, onDismiss }) {
  if (!error) return null;
  return (
    <div role="alert" className="p-4 flex items-start gap-3" style={{ background: "var(--crimson-bg)", borderRadius: "var(--r-md)" }}>
      <AlertTriangle size={16} className="flex-shrink-0 mt-0.5" style={{ color: "var(--crimson)" }} aria-hidden />
      <div className="flex-1 min-w-0">
        <div className="font-display text-[11px] uppercase tracking-[0.1em]" style={{ color: "var(--crimson)" }}>{error.title}</div>
        <p className="mt-1 font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>{error.message}</p>
      </div>
      {onDismiss && (
        <button type="button" onClick={onDismiss} aria-label={tr("Fermer le message")} className="rv-iconbtn flex-shrink-0" style={{ width: 28, height: 28 }}>
          <X size={14} aria-hidden />
        </button>
      )}
    </div>
  );
}
