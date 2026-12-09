// Import d'un fichier : limites réelles du serveur (taille par fichier, espace restant), contrôle avant envoi,
// progression, annulation et traduction des refus du serveur.
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { db, getMeta } from "@/api/client";
import { checkUploadSize, describeUploadError, isAbortError } from "./fileUtils";
import { tr } from "@/i18n";

const INITIAL_LIMITS = {
  status: "loading", // loading | ready | error
  maxUploadBytes: null,
  quotaBytes: null,
  usedBytes: null,
  remainingBytes: null,
  unlimited: false,
  storageError: null,
  metaError: null,
};

export function useFileUpload() {
  const [limits, setLimits] = useState(INITIAL_LIMITS);
  const [upload, setUpload] = useState(null); // { name, size, progress, phase: "uploading" | "indexing" }
  const [error, setError] = useState(null); // { title, message }
  const limitsRef = useRef(INITIAL_LIMITS);
  const controllerRef = useRef(null);

  // Ne lève jamais : un échec est porté par « storageError » / « metaError » et affiché près de la zone d'import.
  const refreshLimits = useCallback(async () => {
    const [meta, storage] = await Promise.allSettled([getMeta(), db.account.storage()]);
    const s = storage.status === "fulfilled" ? storage.value || {} : null;
    const m = meta.status === "fulfilled" ? meta.value || {} : null;
    const quota = s ? Number(s.quota_bytes) || 0 : null;
    const used = s ? Number(s.used_bytes) || 0 : null;
    const maxUploadBytes = Number(s?.max_upload_bytes || m?.max_upload_bytes) || null;
    const next = {
      status: s || maxUploadBytes ? "ready" : "error",
      maxUploadBytes,
      quotaBytes: quota,
      usedBytes: used,
      remainingBytes: s && quota > 0 ? (s.remaining_bytes != null ? Number(s.remaining_bytes) : Math.max(0, quota - used)) : null,
      unlimited: !!s && quota === 0,
      storageError: storage.status === "rejected" ? storage.reason : null,
      metaError: meta.status === "rejected" ? meta.reason : null,
    };
    limitsRef.current = next;
    setLimits(next);
    return next;
  }, []);

  // Un envoi en cours est interrompu si l'on quitte la page.
  useEffect(() => () => controllerRef.current?.abort(), []);

  // Renvoie le TrackedFile créé, ou null (refus, erreur ou annulation : l'état « error » porte le motif).
  const start = useCallback(async (file, folderId = null) => {
    if (!file) return null;
    if (controllerRef.current) {
      toast.info(tr("Un import est déjà en cours : attendez la fin ou annulez-le avant d'en lancer un autre."));
      return null;
    }
    setError(null);
    const controller = new AbortController();
    controllerRef.current = controller;
    setUpload({ name: file.name, size: file.size, progress: 0, phase: "checking" });
    try {
      const limitsNow = limitsRef.current.status === "loading" || limitsRef.current.storageError ? await refreshLimits() : limitsRef.current;
      const refusal = checkUploadSize(file, limitsNow);
      if (refusal) { setError(refusal); return null; }
      if (controller.signal.aborted) throw Object.assign(new Error(tr("Envoi annulé.")), { name: "AbortError" });
      setUpload({ name: file.name, size: file.size, progress: 0, phase: "uploading" });
      const uploaded = await db.integrations.Core.UploadFile({
        file,
        signal: controller.signal,
        onProgress: (p) => setUpload((u) => (u ? { ...u, progress: Math.max(u.progress, Math.min(100, p)) } : u)),
      });
      setUpload((u) => (u ? { ...u, progress: 100, phase: "indexing" } : u));
      const created = await db.entities.TrackedFile.create({
        original_name: file.name,
        display_name: file.name,
        file_type: file.type || file.name.split(".").pop() || "fichier",
        size_bytes: file.size,
        file_url: uploaded.file_url,
        folder_id: folderId || null,
      });
      toast.success(tr("{p0} importé et indexé", { p0: file.name }));
      return created;
    } catch (err) {
      if (isAbortError(err)) { toast.info(tr("Import annulé")); return null; }
      setError(describeUploadError(err, limitsRef.current));
      return null;
    } finally {
      controllerRef.current = null;
      setUpload(null);
      refreshLimits();
    }
  }, [refreshLimits]);

  // L'annulation n'est possible que pendant l'envoi (l'indexation est instantanée côté serveur).
  const cancel = useCallback(() => { controllerRef.current?.abort(); }, []);
  const clearError = useCallback(() => setError(null), []);
  const reject = useCallback((refusal) => setError(refusal), []);

  return { limits, refreshLimits, upload, error, start, cancel, clearError, reject, busy: !!upload };
}
