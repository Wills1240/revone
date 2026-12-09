import { db } from '@/api/client';

import { useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, Send, Shield, Check, Fingerprint, Loader2 } from "lucide-react";
import Modal from "@/components/revone/Modal";
import { tr } from "@/i18n";

// Invitation d'un associé sur un document (fenêtre commune Modal). « open » pilote l'ouverture et le repli ;
// rendue sans « open », la fenêtre est ouverte (compatibilité).
export default function InviteCollaborator({ open = true, file, onClose }) {
  const doneRef = useRef(null);
  const formId = useId();
  const emailId = useId();
  const firstNameId = useId();
  const lastNameId = useId();
  const [email, setEmail] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [permissions, setPermissions] = useState({
    can_protect: false,
    can_approve_requests: false,
    can_view_combination: false,
  });
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState(null);

  // Invitation envoyée : le focus passe sur le bouton « Terminer » (le formulaire vient de disparaître).
  useEffect(() => { if (sent) doneRef.current?.focus({ preventScroll: true }); }, [sent]);

  function togglePerm(key) {
    setPermissions((p) => ({ ...p, [key]: !p[key] }));
  }

  async function sendInvite(e) {
    e.preventDefault();
    if (!email.trim()) { setError(tr("Saisissez l'adresse e-mail de l'associé.")); return; }
    setBusy(true);
    setError(null);
    try {
      // Création de l'invitation, e-mail et alerte : tout est fait côté serveur (jeton non devinable, anti-doublon)
      const r = await db.collaborators.invite({
        file_id: file.id,
        email: email.trim().toLowerCase(),
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        permissions,
      });
      setSent(true);
      toast.success(r.emailed ? tr("Invitation envoyée par e-mail") : tr("Invitation créée (e-mail simulé : SMTP non configuré)"));
    } catch (err) {
      setError(err?.message || tr("Erreur lors de l'envoi de l'invitation."));
    }
    setBusy(false);
  }

  const footer = sent ? (
    <button ref={doneRef} type="button" onClick={onClose} className="btn-primary w-full sm:w-auto"><span>{tr("TERMINER")}</span></button>
  ) : (
    <>
      <button type="button" onClick={onClose} disabled={busy} className="btn-secondary">{tr("ANNULER")}</button>
      <button type="submit" form={formId} disabled={busy} className="btn-primary inline-flex items-center justify-center gap-2">
        {busy ? <Loader2 size={14} className="animate-spin" style={{ position: "relative", zIndex: 1 }} aria-hidden /> : <Send size={14} style={{ position: "relative", zIndex: 1 }} aria-hidden />}
        <span>{busy ? tr("ENVOI EN COURS") : tr("ENVOYER L'INVITATION")}</span>
      </button>
    </>
  );

  return (
    <Modal open={open} onClose={onClose} eyebrow={tr("COLLABORATION")} title={tr("INVITER UN ASSOCIÉ")} size="lg" busy={busy} footer={footer}>
      {sent ? (
        <div className="py-4 text-center" role="status">
          <div className="inline-flex items-center justify-center mb-4" style={{ width: 56, height: 56, background: "var(--emerald-bg)", borderRadius: 28, color: "var(--emerald)" }}>
            <Check size={28} aria-hidden />
          </div>
          <div className="font-display text-[16px]" style={{ color: "var(--text-primary)" }}>{tr("INVITATION ENVOYÉE")}</div>
          <p className="mt-2 font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>
            {email}{" "}{tr("recevra un e-mail aux couleurs de REVONE. Une fois l'invitation acceptée, il aura accès au suivi de ce document.")}</p>
        </div>
      ) : (
        <form id={formId} onSubmit={sendInvite} className="space-y-4" noValidate>
          <div className="rv-inset p-3">
            <div className="label-tech mb-1">{tr("DOCUMENT CONCERNÉ")}</div>
            <div className="font-body text-[13px] truncate" style={{ color: "var(--text-primary)" }} title={file.display_name}>{file.display_name}</div>
          </div>

          <div>
            <label htmlFor={emailId} className="label-tech block mb-2">{tr("EMAIL DE L'ASSOCIÉ *")}</label>
            <input id={emailId} type="email" required aria-required="true" aria-invalid={!!error && !email.trim()} value={email}
              onChange={(e) => { setEmail(e.target.value); setError(null); }} className="rv-input" placeholder={tr("associe@exemple.com")} autoComplete="off" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor={firstNameId} className="label-tech block mb-2">{tr("PRÉNOM")}</label>
              <input id={firstNameId} value={firstName} onChange={(e) => setFirstName(e.target.value)} className="rv-input" placeholder={tr("Prénom")} autoComplete="off" />
            </div>
            <div>
              <label htmlFor={lastNameId} className="label-tech block mb-2">{tr("NOM")}</label>
              <input id={lastNameId} value={lastName} onChange={(e) => setLastName(e.target.value)} className="rv-input" placeholder={tr("Nom")} autoComplete="off" />
            </div>
          </div>

          <div className="pt-2" style={{ borderTop: "1px solid var(--separator)" }}>
            <div className="label-tech mb-3" style={{ color: "var(--gold-dark)" }}>{tr("ACCÈS AUTOMATIQUES")}</div>
            <ul className="space-y-1.5 font-body text-[12px]" style={{ color: "var(--text-secondary)" }}>
              <li className="flex items-center gap-2"><Check size={12} style={{ color: "var(--emerald)" }} aria-hidden />{" "}{tr("Salle de contrôle (tableau de bord)")}</li>
              <li className="flex items-center gap-2"><Check size={12} style={{ color: "var(--emerald)" }} aria-hidden />{" "}{tr("Historique des protections")}</li>
              <li className="flex items-center gap-2"><Check size={12} style={{ color: "var(--emerald)" }} aria-hidden />{" "}{tr("Incidents (alertes)")}</li>
              <li className="flex items-center gap-2"><Check size={12} style={{ color: "var(--emerald)" }} aria-hidden />{" "}{tr("Rapports")}</li>
              <li className="flex items-center gap-2"><Check size={12} style={{ color: "var(--emerald)" }} aria-hidden />{" "}{tr("Réseau (trafic et localisation)")}</li>
            </ul>
          </div>

          <div className="pt-2" style={{ borderTop: "1px solid var(--separator)" }}>
            <div className="label-tech mb-3" style={{ color: "var(--gold-dark)" }}>{tr("PERMISSIONS OPTIONNELLES")}</div>
            <div className="space-y-2">
              <PermToggle
                icon={<Shield size={14} />}
                label={tr("Créer de nouvelles protections")}
                desc={tr("Peut générer des liens protégés pour ce document et les partager")}
                value={permissions.can_protect}
                onChange={() => togglePerm("can_protect")}
              />
              <PermToggle
                icon={<Check size={14} />}
                label={tr("Approuver les demandes d'accès")}
                desc={tr("Peut accepter ou rejeter les demandes (téléchargement, impression, copie)")}
                value={permissions.can_approve_requests}
                onChange={() => togglePerm("can_approve_requests")}
              />
              <PermToggle
                icon={<Fingerprint size={14} />}
                label={tr("Voir l'empreinte invisible")}
                desc={tr("Peut consulter et analyser l'empreinte invisible de ce document")}
                value={permissions.can_view_combination}
                onChange={() => togglePerm("can_view_combination")}
              />
            </div>
          </div>

          {error && (
            <div role="alert" className="p-3 flex items-start gap-2 font-body text-[12px]" style={{ background: "var(--crimson-bg)", borderRadius: "var(--r-md)", color: "var(--crimson)" }}>
              <AlertTriangle size={13} className="mt-0.5 flex-shrink-0" aria-hidden /> {error}
            </div>
          )}
        </form>
      )}
    </Modal>
  );
}

function PermToggle({ icon, label, desc, value, onChange }) {
  return (
    <button type="button" onClick={onChange} aria-pressed={!!value} className="w-full flex items-start gap-3 px-4 py-3 text-start transition-colors"
      style={{ background: value ? "var(--gold-subtle)" : "var(--fill-input)", boxShadow: value ? "inset 0 0 0 1.5px var(--gold)" : "none", borderRadius: "var(--r-md)" }}>
      <span style={{ color: value ? "var(--gold-dark)" : "var(--text-muted)", marginTop: 2 }} aria-hidden>{icon}</span>
      <span className="flex-1">
        <span className="block font-body text-[13px]" style={{ color: "var(--text-primary)" }}>{label}</span>
        <span className="block font-body text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>{desc}</span>
      </span>
      <span className="inline-flex items-center justify-center flex-shrink-0 mt-0.5" aria-hidden
        style={{ width: 18, height: 18, background: value ? "var(--gold)" : "transparent", boxShadow: value ? "none" : "inset 0 0 0 1.5px var(--border-input)", borderRadius: "var(--r-xs)" }}>
        {value && <Check size={12} style={{ color: "var(--on-gold)" }} />}
      </span>
    </button>
  );
}
