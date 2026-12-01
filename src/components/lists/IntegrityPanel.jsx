// Vérification d'intégrité du journal d'un lien : le serveur recalcule la chaîne d'empreintes de tous les événements
// (chaque événement scelle le précédent) et indique si elle est couverte par un ancrage externe.
import { useEffect } from "react";
import { Anchor, RefreshCw, ShieldAlert, ShieldCheck, X } from "lucide-react";
import { db } from "@/api/client";
import { formatDateTime } from "@/lib/format";
import { ErrorState } from "@/components/revone/PageState";
import CopyButton from "./CopyButton";
import { useLoader } from "./useLoader";
import { toneBorder } from "./StatusChip";
import { plural } from "./batch";

export default function IntegrityPanel({ linkId, onClose }) {
  const { data: result, loading, error, load } = useLoader(() => db.links.verify(linkId));
  useEffect(() => { load(); }, [load, linkId]);

  const actions = (
    <div className="flex items-center gap-2 flex-wrap mt-4">
      <button type="button" onClick={() => load()} disabled={loading} className="btn-secondary inline-flex items-center gap-2" style={{ padding: "7px 12px", fontSize: 11 }}>
        <RefreshCw size={13} aria-hidden /> VÉRIFIER À NOUVEAU
      </button>
      <button type="button" onClick={onClose} className="btn-secondary inline-flex items-center gap-2" style={{ padding: "7px 12px", fontSize: 11 }}>
        <X size={13} aria-hidden /> MASQUER
      </button>
    </div>
  );

  let body;
  if (loading) {
    body = (
      <div className="flex items-center gap-3 p-4" style={{ background: "var(--bg-base)", border: "1px solid var(--rv-border)", borderRadius: 4 }}>
        <span className="rv-loader" aria-hidden><span /><span /><span /></span>
        <span className="font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>Recalcul de la chaîne d'événements en cours.</span>
      </div>
    );
  } else if (error) {
    body = <ErrorState compact error={error} onRetry={() => load()} title="VÉRIFICATION IMPOSSIBLE" />;
  } else if (result?.ok) {
    const { count = 0, head, anchored, verified_at: verifiedAt, hash_versions: versions = [] } = result;
    body = (
      <div className="p-4" style={{ background: "var(--emerald-bg)", border: `1px solid ${toneBorder("emerald")}`, borderRadius: 4 }}>
        <div className="flex items-start gap-3">
          <ShieldCheck size={22} aria-hidden style={{ color: "var(--emerald)", flexShrink: 0 }} />
          <div className="flex-1 min-w-0">
            <div className="font-display text-[13px] uppercase tracking-[0.12em]" style={{ color: "var(--emerald)" }}>Journal intègre</div>
            <p className="font-body text-[13px] mt-1" style={{ color: "var(--text-primary)" }}>
              {count === 0
                ? "Aucun événement n'est encore enregistré pour ce lien : la chaîne est vide et donc cohérente."
                : `${plural(count, "événement vérifié", "événements vérifiés")}. Chaque événement est relié au précédent et aucun n'a été modifié depuis son enregistrement.`}
            </p>

            {head && (
              <div className="mt-3 flex items-center gap-2 flex-wrap">
                <span className="label-tech">Empreinte de tête</span>
                <code className="font-mono text-[13px] px-2 py-1" title={head}
                  style={{ background: "var(--bg-input)", border: "1px solid var(--rv-border)", borderRadius: 3, color: "var(--text-primary)", letterSpacing: "0.08em" }}>
                  {head.slice(0, 12)}
                </code>
                <CopyButton value={head} label="Copier l'empreinte de tête complète" successMessage="Empreinte de tête copiée" />
              </div>
            )}

            <div className="mt-3 flex items-start gap-2 font-body text-[12px]" style={{ color: "var(--text-secondary)" }}>
              <Anchor size={14} aria-hidden style={{ color: anchored ? "var(--emerald)" : "var(--text-muted)", flexShrink: 0, marginTop: 1 }} />
              {anchored ? (
                <p>
                  Ancrage externe n° {anchored.anchor_id} du {formatDateTime(anchored.anchored_at)}, jusqu'à l'événement n° {anchored.seq}.
                  {anchored.seq < count && " Les événements suivants seront couverts par le prochain ancrage."}
                </p>
              ) : (
                <p>Aucun ancrage externe ne couvre encore ce lien. Il sera inclus dans le prochain ancrage du journal.</p>
              )}
            </div>

            <p className="label-tech mt-3">
              Vérifié le {formatDateTime(verifiedAt)}
              {versions.length > 0 && ` · format d'empreinte ${versions.map((v) => `v${v}`).join(", ")}`}
            </p>
          </div>
        </div>
        {actions}
      </div>
    );
  } else if (result) {
    body = (
      <div className="p-4" style={{ background: "var(--crimson-bg)", border: "1px solid var(--crimson)", borderRadius: 4 }}>
        <div className="flex items-start gap-3">
          <ShieldAlert size={22} aria-hidden style={{ color: "var(--crimson)", flexShrink: 0 }} />
          <div className="flex-1 min-w-0">
            <div className="font-display text-[13px] uppercase tracking-[0.12em]" style={{ color: "var(--crimson)" }}>Journal altéré</div>
            <p className="font-body text-[13px] mt-1" style={{ color: "var(--text-primary)" }}>
              Anomalie détectée à l'événement n° {result.broken_at ?? "inconnu"}{result.count ? ` sur ${result.count}` : ""}.
            </p>
            {result.reason && (
              <p className="font-body text-[13px] mt-2 p-2" style={{ color: "var(--text-primary)", background: "var(--bg-input)", border: "1px solid var(--rv-border)", borderRadius: 3 }}>
                <span className="label-tech block mb-1" style={{ color: "var(--crimson)" }}>Raison</span>
                {result.reason}
              </p>
            )}
            <p className="font-body text-[12px] mt-2" style={{ color: "var(--text-secondary)" }}>
              Les événements à partir de ce rang ne peuvent plus servir de preuve. Prévenez l'administrateur de la plateforme.
            </p>
            {result.verified_at && <p className="label-tech mt-3">Vérifié le {formatDateTime(result.verified_at)}</p>}
          </div>
        </div>
        {actions}
      </div>
    );
  }

  return (
    <section aria-label="Vérification d'intégrité du journal" aria-live="polite" aria-busy={loading || undefined} className="mt-3">
      {body}
      {(loading || error) && (
        <div className="mt-2">
          <button type="button" onClick={onClose} className="font-display text-[10px] uppercase tracking-[0.12em] inline-flex items-center gap-1.5 px-1 py-1" style={{ color: "var(--text-muted)" }}>
            <X size={12} aria-hidden /> Masquer
          </button>
        </div>
      )}
    </section>
  );
}
