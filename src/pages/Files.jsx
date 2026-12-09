import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { FileText, Loader2, Plus, Upload } from "lucide-react";
import { db } from "@/api/client";
import { confirmAction } from "@/lib/confirmDialog";
import { useLiveRefresh } from "@/lib/realtime";
import { useCollaboratorFiles } from "@/hooks/useCollaboratorFiles";
import InviteCollaborator from "@/components/revone/InviteCollaborator";
import CollaboratorDetails from "@/components/revone/CollaboratorDetails";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/revone/PageState";
import UploadZone from "@/components/files/UploadZone";
import FileExplorer from "@/components/explorer/FileExplorer";
import ProtectionWindow from "@/components/files/ProtectionWindow";
import ProtectFilePicker from "@/components/files/ProtectFilePicker";
import { useFileUpload } from "@/components/files/useFileUpload";
import { tr } from "@/i18n";

// Fichiers tracés : import (limites réelles, progression), inventaire, partage et nouvelles protections.
// Paramètres d'URL : ?action=upload ouvre l'import, ?action=protect le choix du document à protéger, ?q= la recherche.
export default function Files() {
  const [rows, setRows] = useState([]);
  const [folders, setFolders] = useState([]);
  // Dossier ouvert : conservé le temps de la session, pour retrouver sa place en revenant sur la page
  const [folderId, setFolderIdState] = useState(() => { try { return sessionStorage.getItem("revone_files_folder") || null; } catch { return null; } });
  const setFolderId = useCallback((id) => { setFolderIdState(id); try { if (id) sessionStorage.setItem("revone_files_folder", id); else sessionStorage.removeItem("revone_files_folder"); } catch { /* stockage indisponible */ } }, []);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState("");
  // Fenêtres : le fichier reste connu pendant le repli ; la session remonte un formulaire vierge à chaque ouverture.
  const [protect, setProtect] = useState({ open: false, file: null, session: 0 });
  const [pickerOpen, setPickerOpen] = useState(false);
  const [invite, setInvite] = useState({ open: false, file: null, session: 0 });
  const [collabDetailsFile, setCollabDetailsFile] = useState(null);
  const inputRef = useRef(null);
  const zoneRef = useRef(null);
  const pickerOpenRef = useRef(false);
  pickerOpenRef.current = pickerOpen;
  const location = useLocation();
  const navigate = useNavigate();
  const { me, sharedFileMap, sharedWithMe, collaborators, loading: collabLoading, error: collabError, reload: reloadCollab } = useCollaboratorFiles();
  const uploader = useFileUpload();
  const { refreshLimits } = uploader;

  // silent : rafraîchissement temps réel, sans squelette
  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [data, tree] = await Promise.all([db.entities.TrackedFile.list("-created_date", 5000), db.entities.Folder.list("created_date", 5000), refreshLimits()]);
      setRows(Array.isArray(data) ? data : []);
      setFolders(Array.isArray(tree) ? tree : []);
      setError(null);
      setLoaded(true);
    } catch (err) {
      setError(err);
    }
    if (!silent) setLoading(false);
  }, [refreshLimits]);

  useEffect(() => { load(); }, [load]);
  useLiveRefresh(load, ["TrackedFile", "Folder", "ProtectedLink", "DocumentCollaborator"]);

  function openImport() {
    if (uploader.busy) { toast.info(tr("Un import est déjà en cours : attendez la fin ou annulez-le.")); return; }
    uploader.clearError();
    inputRef.current?.click();
  }
  function openPicker() {
    uploader.clearError();
    setPickerOpen(true);
  }
  function openProtection(file) {
    setProtect((p) => ({ open: true, file, session: p.session + 1 }));
  }
  function openInvite(file) {
    setInvite((v) => ({ open: true, file, session: v.session + 1 }));
  }

  // Ouverture par le propriétaire dans le lecteur sécurisé : un accès personnel tracé (consentement, géolocalisation,
  // filigrane, détection des captures, journal chaîné). L'onglet est préparé pendant le clic, sinon le navigateur le
  // bloquerait, puis dirigé vers le lecteur dès que l'accès est prêt.
  const [openingId, setOpeningId] = useState(null);
  async function openFile(file) {
    if (openingId) return;
    const tab = window.open("", "_blank");
    setOpeningId(file.id);
    try {
      const { path } = await db.files.open(file.id);
      if (tab && !tab.closed) { tab.opener = null; tab.location.replace(path); }
      else window.location.assign(path);
    } catch (err) {
      if (tab && !tab.closed) tab.close();
      toast.error(err?.message || tr("Ouverture impossible. Réessayez."));
    } finally {
      setOpeningId(null);
    }
  }

  // Liens profonds (palette de commandes) : l'action est exécutée une fois puis retirée de l'URL.
  const handledKey = useRef(null);
  useEffect(() => {
    if (handledKey.current === location.key) return;
    handledKey.current = location.key;
    const params = new URLSearchParams(location.search);
    const q = params.get("q");
    if (q !== null) setSearch(q);
    const action = params.get("action");
    if (!action) return;
    if (action === "upload") {
      setPickerOpen(false);
      zoneRef.current?.focus();
      openImport();
    } else if (action === "protect") {
      openPicker();
    }
    params.delete("action");
    const rest = params.toString();
    navigate({ pathname: location.pathname, search: rest ? `?${rest}` : "", hash: location.hash }, { replace: true });
  }, [location.key]); // une seule exécution par navigation : la clé de l'entrée d'historique suffit

  // Fichiers propres (le serveur ne renvoie que les siens) et fichiers partagés acceptés
  // (construits depuis les enregistrements DocumentCollaborator dénormalisés)
  const sharedRows = (sharedWithMe || [])
    .filter((c) => c.status === "accepted")
    .map((c) => ({
      id: c.file_id,
      display_name: c.file_display_name,
      original_name: c.file_display_name,
      file_url: c.file_url,
      file_type: c.file_type,
      size_bytes: null,
      created_date: c.accepted_at || c.invited_at,
      risk_level: "low",
      steg_sequence: null,
      created_by_id: c.owner_id,
      _shared: true,
    }));
  const visibleRows = me ? [...rows, ...sharedRows] : rows;
  const protectableRows = visibleRows.filter((r) => r.created_by_id === me?.id || sharedFileMap[r.id]?.permissions?.can_protect);

  async function importFiles(list, { thenProtect = false, target } = {}) {
    const files = Array.from(list || []);
    if (!files.length) return;
    if (files.length > 1) toast.info(tr("Un seul fichier à la fois : seul « {p0} » est importé.", { p0: files[0].name }));
    const created = await uploader.start(files[0], target === undefined ? folderId : target);
    if (!created) return;
    await load(true);
    // Import lancé depuis « Nouvelle protection » : la protection s'ouvre sur le fichier importé.
    if (thenProtect && pickerOpenRef.current) {
      setPickerOpen(false);
      openProtection(created);
    }
  }

  async function onDelete(row) {
    if (!row) return;
    const ok = await confirmAction({
      title: tr("SUPPRIMER LE FICHIER"),
      message: tr("Supprimer définitivement « {p0} » ?", { p0: row.display_name }),
      detail: tr("Le fichier et son suivi seront retirés de votre espace."),
      confirmLabel: tr("SUPPRIMER"),
      variant: "danger",
    });
    if (!ok) return;
    try {
      await db.entities.TrackedFile.delete(row.id);
      toast.success(tr("Fichier supprimé"));
    } catch (err) {
      toast.error(err?.message || tr("Suppression impossible."));
    }
    load(true);
  }

  const busy = uploader.busy;
  const showSkeleton = (loading && !loaded) || collabLoading;
  const importButton = (
    <button type="button" className="btn-primary inline-flex items-center gap-2" onClick={openImport} disabled={busy}>
      <Upload size={14} style={{ position: "relative", zIndex: 1 }} aria-hidden /><span>{tr("IMPORTER UN FICHIER")}</span>
    </button>
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <p className="label-tech mb-2">{tr("DOSSIERS ACTIFS")}</p>
          <h1 className="font-display text-[24px] md:text-[28px]" style={{ color: "var(--text-primary)" }}>{tr("FICHIERS TRACÉS")}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn-secondary inline-flex items-center gap-2" onClick={openImport} disabled={busy}>
            {busy ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Upload size={14} aria-hidden />}
            {busy ? tr("IMPORT EN COURS") : tr("IMPORTER UN FICHIER")}
          </button>
          <button type="button" className="btn-primary inline-flex items-center gap-2" onClick={openPicker}>
            <Plus size={14} style={{ position: "relative", zIndex: 1 }} aria-hidden /><span>{tr("NOUVELLE PROTECTION")}</span>
          </button>
        </div>
        <input ref={inputRef} type="file" className="hidden" tabIndex={-1} aria-hidden
          onChange={(e) => { const list = Array.from(e.target.files || []); e.target.value = ""; importFiles(list); }} />
      </div>

      <UploadZone ref={zoneRef} limits={uploader.limits} onRetryLimits={refreshLimits} upload={uploader.upload} error={uploader.error}
        onCancel={uploader.cancel} onDismissError={uploader.clearError} onBrowse={openImport} onFiles={(list) => importFiles(list)} />

      {showSkeleton ? (
        <ListSkeleton rows={5} />
      ) : error && !loaded ? (
        <ErrorState error={error} onRetry={() => load()} title={tr("INVENTAIRE INDISPONIBLE")} />
      ) : (
        <>
          {error && <ErrorState compact error={error} onRetry={() => load()} title={tr("ACTUALISATION IMPOSSIBLE")} />}
          {collabError && <ErrorState compact error={collabError} onRetry={() => reloadCollab()} title={tr("FICHIERS PARTAGÉS INDISPONIBLES")} />}
          {visibleRows.length === 0 && folders.length === 0 ? (
            <EmptyState icon={FileText} title={tr("AUCUN FICHIER")} text={tr("Importez votre premier document pour le protéger et suivre chaque consultation.")} action={importButton} />
          ) : (
            <FileExplorer me={me} folders={folders} files={rows} sharedRows={me ? sharedRows : []} sharedFileMap={sharedFileMap}
              folderId={folderId} onFolderChange={setFolderId} search={search} onSearch={setSearch} reload={() => load(true)} loading={loading}
              openingId={openingId} onOpen={openFile} onInvite={openInvite} onProtect={openProtection} onDelete={onDelete}
              onShowCollaborators={setCollabDetailsFile} onImportFiles={(list, target) => importFiles(list, { target })} onBrowse={openImport} importBusy={busy} />
          )}
        </>
      )}

      {/* Fenêtres (Modal commun) : toujours rendues, « open » pilote l'ouverture et le repli animé. */}
      <ProtectFilePicker open={pickerOpen} files={protectableRows} loading={showSkeleton}
        onPick={(f) => { setPickerOpen(false); openProtection(f); }} onClose={() => setPickerOpen(false)}
        upload={uploader.upload} uploadError={uploader.error} onImportFiles={(list) => importFiles(list, { thenProtect: true })}
        onCancelUpload={uploader.cancel} onDismissError={uploader.clearError} />
      {protect.file && (
        <ProtectionWindow key={protect.session} open={protect.open} file={protect.file} sharedFileMap={sharedFileMap}
          onClose={() => { setProtect((p) => ({ ...p, open: false })); load(true); }} />
      )}
      {invite.file && (
        <InviteCollaborator key={invite.session} open={invite.open} file={invite.file}
          onClose={() => { setInvite((v) => ({ ...v, open: false })); load(true); }} />
      )}
      {collabDetailsFile && <CollaboratorDetails file={collabDetailsFile} collaborators={collaborators} onClose={() => setCollabDetailsFile(null)} />}
    </div>
  );
}
