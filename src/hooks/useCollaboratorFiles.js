import { db } from '@/api/client';

import { useState, useEffect, useCallback, useRef } from "react";

function asArray(v) {
  if (!v) return [];
  return Array.isArray(v) ? v : v.items || [];
}

/**
 * Hook that returns file IDs and collaboration data for the current user.
 * Toutes les requêtes sont filtrées côté serveur (RLS + query) — l'utilisateur
 * ne reçoit que ses propres fichiers et ceux qui lui sont explicitement partagés.
 */
export function useCollaboratorFiles() {
  const [me, setMe] = useState(null);
  const [ownedFiles, setOwnedFiles] = useState([]);
  const [collaborators, setCollaborators] = useState([]);
  const [sharedWithMe, setSharedWithMe] = useState([]);
  const [collabLinks, setCollabLinks] = useState([]);
  const [loading, setLoading] = useState(true);
  const loadingRef = useRef(false);

  const load = useCallback(async () => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    try {
      const user = await db.auth.me();
      setMe(user);

      // 1. Fichiers possédés + invitations envoyées + invitations reçues
      const [files, collabs, shared] = await Promise.all([
        db.entities.TrackedFile.list("-created_date"),
        db.entities.DocumentCollaborator.filter({ owner_id: user.id }),
        db.entities.DocumentCollaborator.filter({ collaborator_email: user.email }),
      ]);

      setOwnedFiles(files);
      setCollaborators(collabs);
      setSharedWithMe(shared);

      // 2. IDs de fichiers visibles = propres + partagés acceptés
      const acceptedFileIds = new Set(
        shared.filter((c) => c.status === "accepted").map((c) => c.file_id)
      );
      const allIds = [...new Set([...files.map((f) => f.id), ...acceptedFileIds])];

      // 3. Liens uniquement pour ces fichiers (filtré côté serveur — pas de fuite)
      let links = [];
      if (allIds.length > 0) {
        const page = await db.entities.ProtectedLink.filter(
          { file_id: { $in: allIds } },
          { sort: "-created_date", limit: 500 }
        );
        links = asArray(page);
      }
      setCollabLinks(links.filter((l) => acceptedFileIds.has(l.file_id)));
    } catch (err) {
      console.error("useCollaboratorFiles error:", err);
    }
    loadingRef.current = false;
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
    const interval = setInterval(load, 30000);
    return () => clearInterval(interval);
  }, [load]);

  const ownedFileIds = ownedFiles.map((f) => f.id);
  const collaboratedFileIds = sharedWithMe
    .filter((c) => c.status === "accepted")
    .map((c) => c.file_id);
  const allFileIds = [...new Set([...ownedFileIds, ...collaboratedFileIds])];
  const collaboratedLinkIds = collabLinks.map((l) => l.id);

  const collabLinkToFileMap = {};
  for (const l of collabLinks) {
    collabLinkToFileMap[l.id] = l.file_id;
  }

  const sharedFileMap = {};
  for (const c of sharedWithMe) {
    if (c.status === "accepted") {
      sharedFileMap[c.file_id] = c;
    }
  }

  const pendingInvites = sharedWithMe.filter((c) => c.status === "pending");

  return {
    me,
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
    reload: load,
  };
}