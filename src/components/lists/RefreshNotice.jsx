import { RefreshCw, WifiOff } from "lucide-react";

// Bandeau discret affiché quand une actualisation en arrière-plan a échoué : les données restent visibles,
// l'utilisateur sait qu'elles peuvent dater et peut relancer le chargement.
export default function RefreshNotice({ error, onRetry }) {
  if (!error) return null;
  return (
    <div role="status" className="flex items-center gap-3 flex-wrap px-4 py-3"
      style={{ background: "var(--amber-bg)", border: "1px solid color-mix(in srgb, var(--amber) 38%, transparent)", borderRadius: 4 }}>
      <WifiOff size={16} aria-hidden style={{ color: "var(--amber)", flexShrink: 0 }} />
      <div className="flex-1 min-w-0">
        <p className="font-body text-[13px]" style={{ color: "var(--text-primary)" }}>
          Actualisation automatique impossible. Les informations affichées datent du dernier chargement réussi.
        </p>
        {error.message && <p className="font-body text-[12px] mt-0.5" style={{ color: "var(--text-secondary)" }}>{error.message}</p>}
      </div>
      {onRetry && (
        <button type="button" onClick={onRetry} className="btn-secondary inline-flex items-center gap-2" style={{ padding: "7px 12px", fontSize: 11 }}>
          <RefreshCw size={13} aria-hidden /> RÉESSAYER
        </button>
      )}
    </div>
  );
}
