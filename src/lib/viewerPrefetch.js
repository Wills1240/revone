// Ouverture d'un lien de partage sans attente : dès le premier script, avant même que React ne démarre, on lance en
// parallèle le téléchargement du lecteur et la lecture des informations du lien. L'écran n'a plus qu'à les consommer.
import { db } from "@/api/client";

const MATCH = /^\/v\/([^/?#]+)/;
let early = null;

export function startViewerPrefetch(pathname = window.location.pathname) {
  const token = MATCH.exec(pathname)?.[1];
  if (!token) return;
  const promise = db.viewer.info(token);
  promise.catch(() => {}); // l'erreur sera relue par l'écran, qui connaît ses états
  early = { token, promise };
}

// Une seule consommation : une réouverture du même lien relit toujours le serveur
export function takeViewerInfo(token) {
  if (early && early.token === token) { const { promise } = early; early = null; return promise; }
  return db.viewer.info(token);
}
