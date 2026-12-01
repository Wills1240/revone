import { db } from '@/api/client';

import { useState } from "react";

import { toast } from "sonner";
import { X, Send, Shield, Check, KeyRound, Loader2 } from "lucide-react";

export default function InviteCollaborator({ file, onClose }) {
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

  function togglePerm(key) {
    setPermissions((p) => ({ ...p, [key]: !p[key] }));
  }

  async function sendInvite(e) {
    e.preventDefault();
    if (!email.trim()) return;
    setBusy(true);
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
      toast.success(r.emailed ? "● Invitation envoyée par e-mail" : "● Invitation créée (e-mail simulé — SMTP non configuré)");
    } catch (err) {
      toast.error(err?.message || "Erreur lors de l'envoi de l'invitation");
    }
    setBusy(false);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 animate-fade-in">
      <div className="absolute inset-0" style={{ background: "rgba(0,0,0,0.5)" }} onClick={onClose} />
      <div className="relative rv-card w-full max-w-md flex flex-col" style={{ background: "var(--bg-elevated)", maxHeight: "90vh" }}>
        {/* Header fixe */}
        <div className="px-6 py-4 flex items-center justify-between flex-shrink-0" style={{ borderBottom: "1px solid var(--rv-border)" }}>
          <div className="min-w-0">
            <div className="label-tech" style={{ color: "var(--gold-dark)" }}>◈ COLLABORATION</div>
            <h2 className="font-display text-[16px] mt-1 truncate" style={{ color: "var(--text-primary)" }}>INVITER UN ASSOCIÉ</h2>
          </div>
          <button onClick={onClose} className="flex-shrink-0 ml-2" style={{ color: "var(--text-muted)" }}><X size={18} /></button>
        </div>

        {/* Contenu scrollable */}
        <div className="overflow-y-auto flex-1">
          {sent ? (
            <div className="p-8 text-center">
              <div className="inline-flex items-center justify-center mb-4" style={{ width: 56, height: 56, background: "var(--emerald-bg)", borderRadius: 28, color: "var(--emerald)" }}>
                <Check size={28} />
              </div>
              <div className="font-display text-[16px]" style={{ color: "var(--text-primary)" }}>INVITATION ENVOYÉE</div>
              <p className="mt-2 font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>
                {email} recevra un email avec le branding REVONE. Une fois l'invitation acceptée, il aura accès au suivi de ce document.
              </p>
              <button onClick={onClose} className="btn-primary w-full mt-6"><span>TERMINER</span></button>
            </div>
          ) : (
            <form onSubmit={sendInvite} className="p-6 space-y-4">
              <div className="p-3" style={{ background: "var(--bg-card)", border: "1px solid var(--rv-border)", borderRadius: 4 }}>
                <div className="label-tech mb-1">◈ DOCUMENT CONCERNÉ</div>
                <div className="font-body text-[13px] truncate" style={{ color: "var(--text-primary)" }}>{file.display_name}</div>
              </div>

              <div>
                <label className="label-tech block mb-2">EMAIL DE L'ASSOCIÉ *</label>
                <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="rv-input" placeholder="associe@exemple.com" />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label-tech block mb-2">PRÉNOM</label>
                  <input value={firstName} onChange={(e) => setFirstName(e.target.value)} className="rv-input" placeholder="Prénom" />
                </div>
                <div>
                  <label className="label-tech block mb-2">NOM</label>
                  <input value={lastName} onChange={(e) => setLastName(e.target.value)} className="rv-input" placeholder="Nom" />
                </div>
              </div>

              <div className="pt-2" style={{ borderTop: "1px solid var(--rv-border)" }}>
                <div className="label-tech mb-3" style={{ color: "var(--gold-dark)" }}>◈ ACCÈS AUTOMATIQUES</div>
                <div className="space-y-1.5 font-body text-[12px]" style={{ color: "var(--text-secondary)" }}>
                  <div className="flex items-center gap-2"><Check size={12} style={{ color: "var(--emerald)" }} /> Salle de contrôle (tableau de bord)</div>
                  <div className="flex items-center gap-2"><Check size={12} style={{ color: "var(--emerald)" }} /> Historique des protections</div>
                  <div className="flex items-center gap-2"><Check size={12} style={{ color: "var(--emerald)" }} /> Incidents (alertes)</div>
                  <div className="flex items-center gap-2"><Check size={12} style={{ color: "var(--emerald)" }} /> Rapports</div>
                  <div className="flex items-center gap-2"><Check size={12} style={{ color: "var(--emerald)" }} /> Réseau (trafic et localisation)</div>
                </div>
              </div>

              <div className="pt-2" style={{ borderTop: "1px solid var(--rv-border)" }}>
                <div className="label-tech mb-3" style={{ color: "var(--gold-dark)" }}>◈ PERMISSIONS OPTIONNELLES</div>
                <div className="space-y-2">
                  <PermToggle
                    icon={<Shield size={14} />}
                    label="Protéger et partager ce document"
                    desc="Peut générer des liens de protection pour ce document"
                    value={permissions.can_protect}
                    onChange={() => togglePerm("can_protect")}
                  />
                  <PermToggle
                    icon={<Check size={14} />}
                    label="Approuver les demandes d'accès"
                    desc="Peut accepter ou rejeter les demandes (téléchargement, impression...)"
                    value={permissions.can_approve_requests}
                    onChange={() => togglePerm("can_approve_requests")}
                  />
                  <PermToggle
                    icon={<KeyRound size={14} />}
                    label="Voir la combinaison forensique"
                    desc="Peut consulter et analyser la combinaison invisible"
                    value={permissions.can_view_combination}
                    onChange={() => togglePerm("can_view_combination")}
                  />
                </div>
              </div>

              <button type="submit" disabled={busy} className="btn-primary w-full inline-flex items-center justify-center gap-2">
                {busy ? <Loader2 size={14} className="animate-spin" style={{ position: "relative", zIndex: 1 }} /> : <Send size={14} style={{ position: "relative", zIndex: 1 }} />}
                <span>{busy ? "ENVOI..." : "ENVOYER L'INVITATION ◈"}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

function PermToggle({ icon, label, desc, value, onChange }) {
  return (
    <button type="button" onClick={onChange} className="w-full flex items-start gap-3 px-4 py-3 text-left transition-colors"
      style={{ background: value ? "var(--gold-subtle)" : "var(--bg-input)", border: `1px solid ${value ? "var(--border-strong)" : "var(--border-input)"}`, borderRadius: 3 }}>
      <span style={{ color: value ? "var(--gold-dark)" : "var(--text-muted)", marginTop: 2 }}>{icon}</span>
      <div className="flex-1">
        <div className="font-body text-[13px]" style={{ color: "var(--text-primary)" }}>{label}</div>
        <div className="font-body text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>{desc}</div>
      </div>
      <span className="inline-flex items-center justify-center flex-shrink-0 mt-0.5" style={{ width: 18, height: 18, background: value ? "var(--gold)" : "transparent", border: value ? "none" : "1px solid var(--border-input)", borderRadius: 3 }}>
        {value && <Check size={12} color="white" />}
      </span>
    </button>
  );
}