// Garde d'erreur : une erreur dans un écran n'efface plus jamais toute l'application (« écran blanc »).
// Une ressource introuvable après une mise à jour du site (ancien fichier JavaScript) déclenche un rechargement unique.
import { Component } from "react";
import { AlertTriangle, RefreshCw, ArrowLeft } from "lucide-react";
import { tr } from "@/i18n";

const CHUNK_ERROR = /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|ChunkLoadError/i;
const RELOAD_KEY = "revone_chunk_reload";

export default class ErrorBoundary extends Component {
  constructor(props) { super(props); this.state = { error: null }; }

  static getDerivedStateFromError(error) { return { error }; }

  componentDidCatch(error, info) {
    if (CHUNK_ERROR.test(String(error?.message || error))) {
      try {
        if (!sessionStorage.getItem(RELOAD_KEY)) { sessionStorage.setItem(RELOAD_KEY, "1"); window.location.reload(); return; }
      } catch { /* stockage indisponible */ }
    }
    console.error("[REVONE] Erreur d'affichage :", error, info?.componentStack);
  }

  componentDidUpdate(prev) {
    // Changement de page : on retente l'affichage
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  render() {
    if (!this.state.error) return this.props.children;
    const full = this.props.fullScreen;
    return (
      <div role="alert" className={full ? "min-h-screen flex items-center justify-center p-6" : "py-16 flex items-center justify-center"} style={{ background: full ? "var(--bg-base)" : undefined }}>
        <div className="rv-card p-8 md:p-10 max-w-lg w-full text-center">
          <AlertTriangle size={30} className="mx-auto" style={{ color: "var(--crimson)" }} aria-hidden />
          <h1 className="mt-4 font-display text-[16px] uppercase tracking-[0.14em]" style={{ color: "var(--text-primary)" }}>{tr("CET ÉCRAN A RENCONTRÉ UN PROBLÈME")}</h1>
          <p className="mt-3 font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>{tr("Vos données ne sont pas affectées. Rechargez la page ; si le problème persiste, contactez le support en précisant l'heure de l'incident.")}</p>
          <div className="mt-6 flex flex-col sm:flex-row gap-2 justify-center">
            <button className="btn-primary inline-flex items-center justify-center gap-2" onClick={() => window.location.reload()}>
              <span className="inline-flex items-center gap-2"><RefreshCw size={14} aria-hidden />{" "}{tr("RECHARGER")}</span>
            </button>
            <button className="btn-secondary inline-flex items-center justify-center gap-2" onClick={() => { this.setState({ error: null }); window.history.length > 1 ? window.history.back() : (window.location.href = "/"); }}>
              <ArrowLeft size={14} aria-hidden />{" "}{tr("RETOUR")}</button>
          </div>
        </div>
      </div>
    );
  }
}
