import { forwardRef, useState } from "react";
import { Upload, RefreshCw } from "lucide-react";
import { formatBytes } from "@/lib/format";
import { UploadError, UploadProgress } from "./UploadProgress";
import { tr } from "@/i18n";

// Zone d'import : glisser-déposer ou parcourir (souris, clavier), limites réelles du serveur, progression.
const UploadZone = forwardRef(function UploadZone({ limits, onRetryLimits, upload, error, onCancel, onDismissError, onBrowse, onFiles }, ref) {
  const [dragging, setDragging] = useState(false);
  const busy = !!upload;

  function onDragOver(e) {
    e.preventDefault();
    e.dataTransfer.dropEffect = busy ? "none" : "copy";
    if (!busy) setDragging(true);
  }
  function onDragLeave(e) {
    if (!e.currentTarget.contains(e.relatedTarget)) setDragging(false);
  }
  function onDrop(e) {
    e.preventDefault();
    setDragging(false);
    if (busy) return;
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length) onFiles(files);
  }

  return (
    <section className="rv-card p-4 md:p-5 space-y-3" aria-label={tr("Import de fichier")} onDragOver={onDragOver} onDragLeave={onDragLeave} onDrop={onDrop}>
      <button ref={ref} type="button" onClick={onBrowse} disabled={busy} aria-describedby="files-upload-limits"
        className="w-full p-6 md:p-9 text-center transition-colors"
        style={{
          border: `1.5px dashed ${dragging ? "var(--gold)" : "var(--border-input)"}`, borderRadius: "var(--r-lg)",
          background: dragging ? "var(--gold-subtle)" : "var(--bg-surface)", cursor: busy ? "not-allowed" : "pointer", opacity: busy ? 0.6 : 1,
        }}>
        <Upload size={28} style={{ color: dragging ? "var(--gold-dark)" : "var(--text-muted)", margin: "0 auto" }} aria-hidden />
        <span className="block mt-3 font-display text-[12px] uppercase tracking-[0.15em]" style={{ color: "var(--text-secondary)" }}>
          {dragging ? tr("Déposez le fichier pour l'importer") : tr("Glissez-déposez un fichier ou cliquez pour parcourir")}
        </span>
        <span className="block mt-1 font-body text-[12px]" style={{ color: "var(--text-muted)" }}>{tr("PDF, Word, Excel, PowerPoint, images, médias.")}</span>
      </button>

      <LimitsLine limits={limits} onRetry={onRetryLimits} />

      <UploadProgress upload={upload} onCancel={onCancel} />
      <UploadError error={error} onDismiss={onDismissError} />
    </section>
  );
});

export default UploadZone;

function LimitsLine({ limits, onRetry }) {
  const muted = { color: "var(--text-muted)" };
  const strong = { color: "var(--text-primary)" };
  if (limits.status === "loading") {
    return (
      <div id="files-upload-limits" className="flex flex-wrap gap-3" aria-busy="true">
        <span className="sr-only">{tr("Chargement des limites d'import")}</span>
        <span className="rv-skeleton inline-block h-3 w-48" aria-hidden />
        <span className="rv-skeleton inline-block h-3 w-40" aria-hidden />
      </div>
    );
  }
  const quotaPct = limits.quotaBytes > 0 ? Math.min(100, Math.round(((limits.usedBytes || 0) / limits.quotaBytes) * 100)) : null;
  const low = limits.quotaBytes > 0 && limits.remainingBytes != null && limits.maxUploadBytes && limits.remainingBytes < limits.maxUploadBytes;
  return (
    <div id="files-upload-limits" className="flex flex-wrap items-center gap-x-5 gap-y-1.5 font-display text-[10px] uppercase tracking-[0.1em]" style={muted}>
      <span>{tr("Taille maximale par fichier :")}{" "}
        <strong className="font-normal" style={strong}>{limits.maxUploadBytes ? formatBytes(limits.maxUploadBytes) : tr("indisponible")}</strong>
      </span>
      {limits.storageError ? (
        <span className="inline-flex items-center gap-2" style={{ color: "var(--amber)" }}>{tr("Espace restant indisponible : le serveur vérifiera la taille à l'envoi.")}<button type="button" onClick={onRetry} className="inline-flex items-center gap-1 underline underline-offset-2" style={{ color: "var(--gold-dark)" }}>
            <RefreshCw size={10} aria-hidden />{" "}{tr("RÉESSAYER")}</button>
        </span>
      ) : limits.unlimited ? (
        <span>{tr("Espace de stockage :")}{" "}<strong className="font-normal" style={strong}>{tr("illimité")}</strong></span>
      ) : limits.quotaBytes > 0 ? (
        <span className="inline-flex items-center gap-2">{tr("Espace restant :")}{" "}
          <strong className="font-normal" style={{ color: low ? "var(--amber)" : "var(--text-primary)" }}>{formatBytes(limits.remainingBytes)}</strong>
          <span>{tr("sur")}{" "}{formatBytes(limits.quotaBytes)}</span>
          <span className="hidden sm:inline-block h-1 w-16 overflow-hidden" style={{ background: "var(--bg-hover)", borderRadius: "var(--r-pill)" }} aria-hidden>
            <span className="block h-full" style={{ width: `${quotaPct}%`, background: low ? "var(--amber)" : "var(--gold)" }} />
          </span>
        </span>
      ) : null}
    </div>
  );
}
