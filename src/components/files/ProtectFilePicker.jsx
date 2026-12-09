// Parcours « Nouvelle protection » sans fichier choisi (palette de commandes, ?action=protect) :
// choisir un document de l'inventaire, ou en importer un nouveau puis le protéger.
import { useId, useRef, useState } from "react";
import { ChevronRight, FileText, Image, Search, Upload } from "lucide-react";
import Modal from "@/components/revone/Modal";
import { formatBytes, formatDateTime } from "@/lib/format";
import { UploadError, UploadProgress } from "./UploadProgress";
import { matchesFileSearch } from "./fileUtils";
import { tr } from "@/i18n";

export default function ProtectFilePicker({ open, onClose, ...rest }) {
  return (
    <Modal open={open} onClose={onClose} eyebrow={tr("NOUVELLE PROTECTION")} title={tr("CHOISIR LE DOCUMENT")} size="lg"
      description={tr("Choisissez le document à protéger, ou importez-en un nouveau : la protection s'ouvrira ensuite.")}>
      <PickerBody {...rest} />
    </Modal>
  );
}

// Corps monté à chaque ouverture (la recherche repart à zéro)
function PickerBody({ files, loading, onPick, upload, uploadError, onImportFiles, onCancelUpload, onDismissError }) {
  const inputRef = useRef(null);
  const searchId = useId();
  const listId = useId();
  const [query, setQuery] = useState("");
  const shown = files.filter((f) => matchesFileSearch(f, query));
  const busy = !!upload;

  return (
    <div className="space-y-4">
      <div className="rv-inset flex items-center gap-3 flex-wrap justify-between p-3">
        <p className="font-body text-[12px] flex-1 min-w-[180px]" style={{ color: "var(--text-secondary)" }}>{tr("Le document n'est pas encore dans REVONE ?")}</p>
        <button type="button" onClick={() => inputRef.current?.click()} disabled={busy} className="btn-secondary inline-flex items-center gap-2 flex-shrink-0" style={{ padding: "8px 14px", fontSize: 12 }}>
          <Upload size={12} aria-hidden />{" "}{tr("IMPORTER UN FICHIER")}</button>
        <input ref={inputRef} type="file" className="hidden" tabIndex={-1} aria-hidden
          onChange={(e) => { const list = Array.from(e.target.files || []); e.target.value = ""; if (list.length) onImportFiles(list); }} />
      </div>
      <UploadProgress upload={upload} onCancel={onCancelUpload} />
      <UploadError error={uploadError} onDismiss={onDismissError} />

      <div className="relative">
        <label htmlFor={searchId} className="label-tech block mb-2">{tr("RECHERCHER DANS L'INVENTAIRE")}</label>
        <Search size={14} className="absolute start-3 bottom-[13px] pointer-events-none" style={{ color: "var(--text-muted)" }} aria-hidden />
        <input id={searchId} data-autofocus type="search" value={query} onChange={(e) => setQuery(e.target.value)} className="rv-input" style={{ paddingLeft: 34 }}
          placeholder={tr("Nom du document")} autoComplete="off" aria-controls={listId} />
      </div>

      {loading ? (
        <div className="space-y-2" aria-busy="true">
          <span className="sr-only">{tr("Chargement des documents")}</span>
          {[0, 1, 2].map((i) => <div key={i} className="rv-skeleton h-12 w-full" aria-hidden />)}
        </div>
      ) : shown.length === 0 ? (
        <p className="py-6 text-center font-body text-[13px]" style={{ color: "var(--text-secondary)" }} role="status">
          {files.length === 0 ? tr("Aucun document à protéger pour le moment. Importez un fichier pour commencer.") : tr("Aucun document ne correspond à « {p0} ».", { p0: query })}
        </p>
      ) : (
        <ul id={listId} className="space-y-1.5" aria-label={tr("Documents disponibles")}>
          {shown.map((f) => (
            <li key={f.id}>
              <button type="button" onClick={() => onPick(f)} disabled={busy} className="rv-press w-full flex items-center gap-3 px-3 py-2.5 text-start transition-colors bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)]"
                style={{ borderRadius: "var(--r-md)" }}>
                <span className="rv-icon-tile" style={{ width: 34, height: 34, background: "var(--gold-subtle)", color: "var(--gold-dark)" }} aria-hidden>
                  {f.file_type?.startsWith("image/") ? <Image size={16} /> : <FileText size={16} />}
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block font-body text-[13px] truncate" style={{ color: "var(--text-primary)" }}>{f.display_name}</span>
                  <span className="block mt-0.5 font-display text-[10px] uppercase tracking-[0.1em]" style={{ color: "var(--text-muted)" }}>
                    {[f.size_bytes != null ? formatBytes(f.size_bytes) : null, formatDateTime(f.created_date, { dateStyle: "medium" }), f._shared ? tr("PARTAGÉ") : null].filter(Boolean).join(", ")}
                  </span>
                </span>
                <ChevronRight size={16} style={{ color: "var(--text-muted)" }} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
