// Activité réseau de l'application : chaque requête est comptée pour que la barre de progression globale réagisse à
// toute action (connexion, ouverture, enregistrement), sans que les écrans aient à s'en occuper.
let writes = 0;   // requêtes déclenchées par une action (envoi de données)
let reads = 0;    // lectures
const listeners = new Set();
const notify = () => listeners.forEach((l) => l());
let snapshot = { writes: 0, reads: 0 };

export function trackRequest(method) {
  const write = method !== "GET" && method !== "HEAD";
  if (write) writes++; else reads++;
  snapshot = { writes, reads };
  notify();
  return () => { if (write) writes--; else reads--; snapshot = { writes, reads }; notify(); };
}
export const subscribeActivity = (l) => { listeners.add(l); return () => listeners.delete(l); };
export const getActivity = () => snapshot;
