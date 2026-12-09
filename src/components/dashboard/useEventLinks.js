// Liens protégés (et donc documents et lecteurs) des événements affichés sur la carte : une seule requête par lot
// d'identifiants, partagée entre la recherche de la carte et la fenêtre de détails.
import { useMemo } from "react";
import { tr } from "@/i18n";
import { useQuery } from "@tanstack/react-query";
import { db } from "@/api/client";

const CHUNK = 150;
const asList = (r) => (Array.isArray(r) ? r : r?.items || []);

export function useEventLinks(events) {
  const ids = useMemo(() => [...new Set((events || []).map((e) => e.link_id).filter(Boolean))].sort(), [events]);
  const { data, isPending } = useQuery({
    queryKey: ["event-links", ids.join(",")],
    queryFn: async () => {
      const out = [];
      for (let i = 0; i < ids.length; i += CHUNK) {
        const part = ids.slice(i, i + CHUNK);
        out.push(...asList(await db.entities.ProtectedLink.filter({ id: { $in: part } }, { limit: part.length })));
      }
      return out;
    },
    enabled: ids.length > 0,
    staleTime: 60_000,
    placeholderData: (previous) => previous,
  });
  const linksById = useMemo(() => new Map((data || []).map((l) => [l.id, l])), [data]);
  return { linksById, loading: ids.length > 0 && isPending };
}

// Document d'un lien : clé stable (fichier source) et nom affiché
export function documentOf(link) {
  if (!link) return null;
  const cfg = link.config || {};
  const name = cfg.display_name || cfg.file_name || tr("Document sans nom");
  return { key: link.file_id || cfg.file_url || name, name };
}

// Recherche insensible à la casse et aux accents
export const normalize = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
