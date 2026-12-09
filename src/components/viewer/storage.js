// Stockage local du lecteur sécurisé : demandes en attente et consentement de la session

// Demandes en attente (conservées après fermeture de la page)
const pendingKey = (linkId, type) => `rv_req_${linkId}_${type}`;
export function getPendingRequest(linkId, type) { try { return localStorage.getItem(pendingKey(linkId, type)); } catch { return null; } }
export function setPendingRequest(linkId, type, status) { try { localStorage.setItem(pendingKey(linkId, type), status); } catch { /* stockage indisponible */ } }
export function clearPendingRequest(linkId, type) { try { localStorage.removeItem(pendingKey(linkId, type)); } catch { /* idem */ } }

// Consentement donné dans cet onglet (jamais au-delà de la session du navigateur)
export const consentKey = (linkId) => `rv_consent_${linkId}`;
export function storedConsent(linkId, version) {
  try { const c = JSON.parse(sessionStorage.getItem(consentKey(linkId)) || "null"); return c && c.version === version ? c : null; } catch { return null; }
}
