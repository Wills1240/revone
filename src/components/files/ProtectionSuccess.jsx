import { useState } from "react";
import { AlertTriangle, Check, Clock, Eye, EyeOff, Link as LinkIcon } from "lucide-react";
import ShareLinks from "@/components/revone/ShareLinks";
import CopyButton from "./CopyButton";
import { tr } from "@/i18n";

// Lien généré : empreinte invisible (visible par l'émetteur), code d'accès, lien et canaux d'envoi.
export default function ProtectionSuccess({ linkId, url, code, fingerprint, recipientEmail, fileName }) {
  const [showFingerprint, setShowFingerprint] = useState(false);
  return (
    <div className="space-y-5">
      <div className="text-center py-4 outline-none" role="status" tabIndex={-1} data-success>
        <div className="inline-flex items-center justify-center mb-4" style={{ width: 56, height: 56, background: "var(--emerald-bg)", borderRadius: 28, color: "var(--emerald)" }}><Check size={28} aria-hidden /></div>
        <div className="font-display text-[18px]" style={{ color: "var(--text-primary)" }}>{tr("PROTECTION ACTIVE")}</div>
        <p className="mt-2 font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>{tr("Votre lien sécurisé est prêt. Chaque accès sera tracé et journalisé.")}</p>
      </div>

      {fingerprint && (
        <div className="rv-inset p-4">
          <div className="flex items-center justify-between mb-2">
            <div className="label-tech" style={{ color: "var(--gold-dark)" }}>{tr("EMPREINTE INVISIBLE")}</div>
            <button type="button" onClick={() => setShowFingerprint(!showFingerprint)} aria-pressed={showFingerprint}
              className="inline-flex items-center gap-1 font-display text-[10px] uppercase tracking-[0.1em]" style={{ color: "var(--gold-dark)" }}>
              {showFingerprint ? <EyeOff size={12} aria-hidden /> : <Eye size={12} aria-hidden />} {showFingerprint ? tr("MASQUER") : tr("AFFICHER")}
            </button>
          </div>
          <div className="flex items-center gap-3">
            <code className="flex-1 font-display text-center" style={{ fontSize: 18, letterSpacing: "0.25em", color: "var(--text-primary)", padding: "8px 12px", background: "var(--bg-elevated)", borderRadius: "var(--r-sm)" }}
              aria-label={showFingerprint ? undefined : tr("Empreinte masquée")}>
              {showFingerprint ? fingerprint : (
                <span aria-hidden className="inline-flex items-center gap-2 align-middle">
                  {Array.from({ length: 12 }, (_, i) => <span key={i} className="inline-block w-1.5 h-1.5 rounded-full" style={{ background: "var(--text-muted)" }} />)}
                </span>
              )}
            </code>
            <CopyButton text={fingerprint} ariaLabel={tr("Copier l'empreinte invisible")} />
          </div>
          <div className="mt-2 font-body text-[11px]" style={{ color: "var(--text-muted)" }}>{tr("Conservez cette empreinte. Elle constitue la preuve de correspondance entre votre document et son propriétaire.")}</div>
        </div>
      )}

      {code && (
        <div className="p-4" style={{ background: "var(--gold-subtle)", borderRadius: "var(--r-md)" }}>
          <div className="label-tech mb-2" style={{ color: "var(--gold-dark)" }}>{tr("CODE D'ACCÈS À TRANSMETTRE")}</div>
          <div className="flex items-center gap-3">
            <code className="flex-1 font-display text-center" style={{ fontSize: 22, letterSpacing: "0.3em", color: "var(--text-primary)", padding: "10px 12px", background: "var(--bg-base)", borderRadius: "var(--r-sm)" }}>{code}</code>
            <CopyButton text={code} ariaLabel={tr("Copier le code d'accès")} />
          </div>
          <div className="mt-2 flex items-start gap-1.5 font-body text-[11px]" style={{ color: "var(--text-muted)" }}>
            <AlertTriangle size={12} className="mt-[2px] flex-shrink-0" aria-hidden />
            <span>{tr("Ce code n'est affiché qu'une seule fois. Transmettez-le au destinataire de façon sécurisée.")}</span>
          </div>
        </div>
      )}

      <div className="rv-inset p-4 flex items-center gap-3">
        <LinkIcon size={14} style={{ color: "var(--gold-dark)", flexShrink: 0 }} aria-hidden />
        <code className="flex-1 font-body text-[12px] truncate" style={{ color: "var(--text-primary)" }} title={url}>{url}</code>
        <CopyButton text={url} ariaLabel={tr("Copier le lien sécurisé")} />
      </div>

      <ShareLinks linkId={linkId} url={url} code={code} recipientEmail={recipientEmail} fileName={fileName} />

      <div className="flex items-center gap-2 font-body text-[12px]" style={{ color: "var(--text-muted)" }}><Clock size={12} aria-hidden />{" "}{tr("Visualiseur sécurisé actif. Chaque ouverture est journalisée en temps réel.")}</div>
      <a href={url} target="_blank" rel="noreferrer" className="btn-secondary inline-flex items-center justify-center w-full gap-2"><Eye size={12} aria-hidden />{" "}{tr("OUVRIR LE VISUALISEUR")}</a>
    </div>
  );
}
