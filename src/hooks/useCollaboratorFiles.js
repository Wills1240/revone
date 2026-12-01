import { db } from '@/api/client';

import { useState, useEffect, useCallback, useRef } from "react";
import { useAuth } from "@/lib/AuthContext";
import { useLiveRefresh } from "@/lib/realtime";

/**
 * Fichiers et collaborations de l'utilisateur courant. Toutes les requêtes sont filtrées côté serveur :
 * l'utilisateur ne reçoit que ses propres fichiers et ceux qui lui sont explicitement partagés.
 * Rafraîchi en temps réel (aucun sondage).
 */
export function useCollaboratorFiles() {
  const { user } = useAuth();
  const [ownedFiles, setOwnedFiles] = useState([]);
  const [collaborators, setCollaborators] = useState([]);
  const [sharedWithMe, setSharedWithMe] = useState([]);
  const [collabLinks, setCollabLinks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const loadingRef = useRef(false);

  const load = useCallback(async () => {
    if (!user || loadingRef.current) return;
    loadingRef.current = true;
    try {
      const [files, collabs, shared] = await Promise.all([
        db.entities.TrackedFile.list("-created_date"),
        db.entities.DocumentCollaborator.filter({ owner_id: user.id }),
        db.entities.DocumentCollaborator.filter({ collaborator_email: user.email }),
      ]);
      setOwnedFiles(files);
      setCollaborators(collabs);
      setSharedWithMe(shared);
      const acceptedFileIds = [...new Set(shared.filter((c) => c.status === "accepted").map((c) => c.file_id))];
      let links = [];
      if (acceptedFileIds.length > 0) {
        links = await db.entities.ProtectedLink.filter({ file_id: { $in: acceptedFileIds } }, { sort: "-created_date", limit: 500 });
      }
      setCollabLinks(links);
      setError(null);
    } catch (err) {
      setError(err);
    }
    loadingRef.current = false;
    setLoading(false);
  }, [user]);

  useEffect(() => { load(); }, [load]);
  useLiveRefresh(load, ["TrackedFile", "DocumentCollaborator", "ProtectedLink"], { enabled: !!user });

  const ownedFileIds = ownedFiles.map((f) => f.id);
  const collaboratedFileIds = sharedWithMe.filter((c) => c.status === "accepted").map((c) => c.file_id);
  const allFileIds = [...new Set([...ownedFileIds, ...collaboratedFileIds])];
  const collaboratedLinkIds = collabLinks.map((l) => l.id);
  const collabLinkToFileMap = Object.fromEntries(collabLinks.map((l) => [l.id, l.file_id]));
  const sharedFileMap = Object.fromEntries(sharedWithMe.filter((c) => c.status === "accepted").map((c) => [c.file_id, c]));
  const pendingInvites = sharedWithMe.filter((c) => c.status === "pending");

  return {
    me: user,
    ownedFiles,
    ownedFileIds,
    collaboratedFileIds,
    allFileIds,
    collaboratedLinkIds,
    collabLinkToFileMap,
    sharedFileMap,
    collaborators,
    sharedWithMe,
    pendingInvites,
    loading,
    error,
    reload: load,
  };
}
