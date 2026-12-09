// Fenêtre « Nouvelle protection » (Modal commun) : modèle, destinataire, protections, durée, puis lien sécurisé.
// Le serveur impose le jeton, le propriétaire, l'URL du fichier et les listes d'approbateurs.
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Loader2, Shield } from "lucide-react";
import { db } from "@/api/client";
import Modal from "@/components/revone/Modal";
import { SlideSwitch } from "@/components/revone/SlideTabs";
import { StepIndicator } from "./formControls";
import { DurationStep, ProtectionsStep, RecipientStep } from "./ProtectionSteps";
import ProtectionSuccess from "./ProtectionSuccess";
import { TemplateBar } from "./ProtectionTemplates";
import { DEFAULT_PROTECTION_CONFIG, applyTemplateSettings, generateFingerprint } from "./fileUtils";
import { tr } from "@/i18n";

const STEP_ORDER = [1, 2, 3];
const FIELDS = 'input:not([disabled]):not([type="hidden"]):not([type="file"]), select:not([disabled]), textarea:not([disabled])';

// Le parent remonte la fenêtre (clé) à chaque ouverture : chaque protection repart d'un formulaire vierge.
export default function ProtectionWindow({ open, file, sharedFileMap, onClose }) {
  const contentRef = useRef(null);
  const [step, setStep] = useState(1);
  const [generating, setGenerating] = useState(false);
  const [generated, setGenerated] = useState(null);
  const [fingerprint, setFingerprint] = useState(null); // empreinte invisible, visible par l'émetteur
  const [cfg, setCfg] = useState(() => ({ ...DEFAULT_PROTECTION_CONFIG, wm_config: { ...DEFAULT_PROTECTION_CONFIG.wm_config } }));

  function up(k, v) { setCfg((c) => ({ ...c, [k]: v })); }
  function upWm(k, v) { setCfg((c) => ({ ...c, wm_config: { ...(c.wm_config || {}), [k]: v } })); }
  function applyTemplate(settings) { setCfg((c) => applyTemplateSettings(c, settings)); }
  const scrollTop = () => contentRef.current?.closest(".rv-modal__body")?.scrollTo({ top: 0 });

  // Changement d'étape : retour en haut de la fenêtre, focus sur le premier champ de la nouvelle étape.
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return undefined; }
    scrollTop();
    const raf = requestAnimationFrame(() => {
      const panel = contentRef.current?.querySelector(`[data-step="${step}"]`);
      const target = panel && [...panel.querySelectorAll(FIELDS)].find((el) => !el.closest("[inert]"));
      target?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(raf);
  }, [step]);

  // Lien généré : le focus passe au panneau de succès (le bouton « Générer » vient de disparaître).
  useEffect(() => {
    if (!generated) return undefined;
    scrollTop();
    const raf = requestAnimationFrame(() => contentRef.current?.querySelector("[data-success]")?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(raf);
  }, [generated]);

  async function generate() {
    setGenerating(true);
    try {
      const me = await db.auth.me();

      // Empreinte invisible permanente par fichier : créée une seule fois, puis partagée (propriétaire et associés)
      let sequence = [];
      if (cfg.stego_combination) {
        const existing = file.steg_sequence;
        if (existing && existing.length === 12) {
          sequence = existing.split("");
        } else {
          const fp = generateFingerprint();
          const saved = await db.files.ensureFingerprint(file.id, fp.sequence.join(""), fp.map);
          sequence = saved.steg_sequence.split("");
        }
        setFingerprint(sequence.join(""));
      }

      const normalizedEmail = cfg.recipient_email.trim().toLowerCase();
      const requireEmail = cfg.require_email && normalizedEmail.length > 0;
      const recipientName = [cfg.recipient_first_name, cfg.recipient_last_name].filter(Boolean).join(" ").trim();
      const collab = sharedFileMap?.[file.id];
      const isCollaborator = !!collab;
      const originalOwnerId = collab ? (file.created_by_id || me.id) : me.id;

      const link = await db.entities.ProtectedLink.create({
        file_id: file.id,
        expires_at: cfg.expires_in_days > 0 ? new Date(Date.now() + cfg.expires_in_days * 86400000).toISOString() : null,
        config: { ...cfg, recipient_email: normalizedEmail, recipient_name: recipientName, require_email: requireEmail },
        code_required: cfg.code_required,
        code_max_uses: 999,
        code_ttl_minutes: cfg.code_ttl_minutes,
      });

      let plainCode = null;
      if (cfg.code_required) {
        const issued = await db.links.issueCode(link.id, { recipient_email: normalizedEmail, ttl_minutes: cfg.code_ttl_minutes });
        plainCode = issued.code;
      }

      const url = `${window.location.origin}/v/${link.access_token}`;
      setGenerated({ url, code: plainCode, recipientEmail: normalizedEmail, fileName: file.display_name, linkId: link.id });

      // Si un associé a créé la protection, le propriétaire en est informé
      if (isCollaborator) {
        await db.entities.Alert.create({
          title: tr("Protection par un associé"),
          type: "collaborator_protection",
          severity: "info",
          message: tr("{p0} a protégé \"{p1}\" et l'a envoyé à {p2}.", { p0: me.full_name || me.email, p1: file.display_name, p2: recipientName || normalizedEmail || tr("un destinataire") }),
          owner_id: originalOwnerId,
          file_id: file.id,
          link_id: link.id,
        });
      }

      toast.success(tr("Lien de protection généré"));
    } catch (err) {
      toast.error(err?.message || tr("Impossible de générer la protection."));
    }
    setGenerating(false);
  }

  const canContinue = step !== 1 || (cfg.recipient_first_name.trim() && cfg.recipient_last_name.trim());
  const footer = generated ? (
    <button type="button" onClick={onClose} className="btn-primary w-full sm:w-auto"><span>{tr("TERMINER")}</span></button>
  ) : (
    <>
      {step > 1
        ? <button type="button" onClick={() => setStep(step - 1)} className="btn-secondary" disabled={generating}>{tr("RETOUR")}</button>
        : <button type="button" onClick={onClose} className="btn-secondary">{tr("ANNULER")}</button>}
      {step < 3 ? (
        <button type="button" className="btn-primary" disabled={!canContinue} onClick={() => setStep(step + 1)}><span>{tr("CONTINUER")}</span></button>
      ) : (
        <button type="button" className="btn-primary inline-flex items-center justify-center gap-2" disabled={generating} onClick={generate}>
          {generating ? <Loader2 size={14} className="animate-spin" style={{ position: "relative", zIndex: 1 }} aria-hidden /> : <Shield size={14} style={{ position: "relative", zIndex: 1 }} aria-hidden />}
          <span>{generating ? tr("GÉNÉRATION EN COURS") : tr("GÉNÉRER LE LIEN")}</span>
        </button>
      )}
    </>
  );

  return (
    <Modal open={open} onClose={onClose} eyebrow={tr("NOUVELLE PROTECTION")} title={file.display_name} size="lg" busy={generating} footer={footer}>
      <div ref={contentRef}>
        {generated ? (
          <ProtectionSuccess linkId={generated.linkId} url={generated.url} code={generated.code} fingerprint={fingerprint}
            recipientEmail={generated.recipientEmail} fileName={generated.fileName} />
        ) : (
          <>
            <TemplateBar cfg={cfg} onApply={applyTemplate} />
            <StepIndicator step={step} />
            <SlideSwitch value={step} order={STEP_ORDER} render={(s) => (
              <div data-step={s}>
                {s === 1 && <RecipientStep cfg={cfg} up={up} />}
                {s === 2 && <ProtectionsStep cfg={cfg} up={up} upWm={upWm} />}
                {s === 3 && <DurationStep cfg={cfg} up={up} />}
              </div>
            )} />
          </>
        )}
      </div>
    </Modal>
  );
}
