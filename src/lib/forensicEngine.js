/**
 * MOTEUR DE MARQUAGE FORENSIQUE — Architecture modulaire
 * ======================================================
 *
 * PARADIGME (honnête):
 * Revone ne prétend PAS empêcher les captures d'écran, les photos
 * ou les enregistrements. Revone rend chaque copie — y compris une
 * capture ou une photo — IDENTIFIABLE à son destinataire d'origine.
 *
 * ÉTAT ACTUEL DU MOTEUR (v1.0 — couche métadonnées):
 * Le marquage actuel combine:
 *   1. Watermark visible fusionné dans le contenu (canvas pour images,
 *      pdf-lib pour PDF, JSZip pour Office) — visible mais suppressible
 *   2. Marqueur de métadonnées (PDF keywords, Office core.xml, RVN marker
 *      en fin de fichier) — extractible mais supprimable par éditeur
 *
 * LIMITES ASSUMÉES (à figurer dans la documentation client):
 *   — Le marqueur ne survit PAS à une recompression JPEG agressive (< 70%)
 *   — Le marqueur ne survit PAS à une photo d'écran avec un smartphone
 *   — Le marqueur est trouvable par recherche de chaîne (supprimable)
 *   — Le marqueur ne survit PAS à un réenregistrement via un éditeur
 *   — Le watermark visible survit à la capture mais peut être effacé par recadrage
 *
 * POUR UNE ROBUSTESSE FORENSIQUE NIVEAU PREUVE:
 * Un moteur de watermarking fréquentiel (DCT/DWT) externe est nécessaire.
 * Ce module est conçu pour être remplacé sans modifier le reste de la
 * plateforme — l'interface (embed/extract) reste identique.
 *
 * MOTEURS SPÉCIALISÉS RECOMMANDÉS (intégration API):
 *   — Steg.AI    : watermarking forensique IA (survit capture/photo/recompression)
 *   — EchoMark   : watermarking robuste pour documents entreprise
 *   — Digimarc   : watermarking image industriel (imprimé/numérique)
 *
 * ARCHITECTURE D'INTÉGRATION:
 *   1. Remplacer les fonctions embedMarker/extractMarker ci-dessous par des
 *      appels API vers le moteur externe.
 *   2. Les pages (Files, SecureViewer, Forensic) n'ont pas besoin de changer
 *      car elles appellent déjà downloadWithWatermark/printWithWatermark
 *      (src/lib/watermark.js) et l'extraction dans Forensic.jsx.
 *   3. Configurer la clé API dans les secrets de l'app.
 */

export const FORENSIC_ENGINE_INFO = {
  version: "1.0.0-metadata-layer",
  type: "metadata-layer",
  robustness: "bas",
  externalEngineConnected: false,
  limitations: [
    "Le marqueur ne survit pas à une recompression JPEG agressive (< 70%)",
    "Le marqueur ne survit pas à une photo d'écran avec un smartphone",
    "Le marqueur est trouvable par recherche de chaîne de caractères",
    "Le marqueur ne survit pas à un réenregistrement via un éditeur",
    "Le watermark visible survit à la capture mais peut être effacé par recadrage",
  ],
  capabilities: [
    "Watermark visible fusionné dans le contenu (canvas, PDF, Office)",
    "Marqueur de métadonnées (PDF keywords, Office core.xml, RVN marker)",
    "Combinaison unique par destinataire (12 caractères aléatoires)",
    "Extraction par recherche de motif (texte + hex UTF-16BE)",
    "Correspondance approximative (préfixe/suffixe) pour tolérance au bruit",
  ],
};

/**
 * Retourne les informations du moteur forensique actif.
 * À utiliser dans l'UI pour afficher honnêtement le niveau de robustesse.
 */
export function getEngineInfo() {
  return FORENSIC_ENGINE_INFO;
}

/**
 * STUB pour future intégration d'un moteur externe.
 * Lorsqu'un moteur DCT/DWT est connecté, remplacer ces fonctions par
 * des appels API. L'interface reste la même pour le reste de l'app.
 *
 * @param {Blob} fileBlob - Le fichier à marquer
 * @param {string} combination - La combinaison forensique unique
 * @returns {Promise<Blob>} - Le fichier avec marqueur robuste
 */
export async function embedRobustMarker(fileBlob, combination) {
  // TODO: Remplacer par un appel API vers Steg.AI / EchoMark / Digimarc
  // Exemple:
  //   const formData = new FormData();
  //   formData.append("file", fileBlob);
  //   formData.append("payload", combination);
  //   const res = await fetch("https://api.steg.ai/v1/embed", { ... });
  //   return await res.blob();

  // En attendant: retourner le blob tel quel (le marquage actuel se fait
  // via src/lib/watermark.js qui utilise la couche métadonnées)
  throw new Error(
    "Moteur forensique robuste non connecté. Configuration requise (voir FORENSIC_ENGINE_INFO)."
  );
}

/**
 * STUB pour extraction robuste (moteur externe).
 *
 * @param {Blob} fileBlob - Le fichier suspect à analyser
 * @returns {Promise<{ combination: string, confidence: number }>}
 */
export async function extractRobustMarker(fileBlob) {
  // TODO: Remplacer par un appel API vers le moteur externe
  throw new Error(
    "Moteur forensique robuste non connecté. Configuration requise (voir FORENSIC_ENGINE_INFO)."
  );
}