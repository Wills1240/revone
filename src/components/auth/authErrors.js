import { tr } from "@/i18n";
// Messages d'erreur communs aux écrans d'authentification (statut HTTP et code renvoyés par l'API).
export const NETWORK_MESSAGE = tr("Connexion au serveur impossible. Vérifiez votre connexion internet, puis réessayez.");

export function authErrorMessage(err, fallback = tr("Une erreur inattendue est survenue. Réessayez.")) {
  if (!err) return fallback;
  if (err.status === 0) return NETWORK_MESSAGE;
  if (err.status === 429) {
    if (err.code === "locked") return tr("Compte temporairement verrouillé après plusieurs tentatives infructueuses. Réessayez dans quelques minutes ou réinitialisez votre mot de passe.");
    return err.message || tr("Trop de tentatives. Patientez quelques minutes avant de réessayer.");
  }
  if (err.status >= 500) return tr("Le service est momentanément indisponible. Réessayez dans un instant.");
  return err.message || fallback;
}

// Titre court qui accompagne le message, pour les cas qui demandent une action particulière
export function authErrorTitle(err) {
  if (!err) return undefined;
  if (err.status === 0) return "Hors connexion";
  if (err.status === 429) return err.code === "locked" ? tr("Compte verrouillé") : "Limite atteinte";
  return undefined;
}
