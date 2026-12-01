import { db } from '@/api/client';

import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";

import { Shield, Check, X, Loader2, UserPlus, Mail } from "lucide-react";

export default function AcceptInvitation() {
  const { token } = useParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [invite, setInvite] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const authenticated = await db.auth.isAuthenticated();
        if (!authenticated) {
          window.location.href = `/login?redirect=${encodeURIComponent(`/invite/${token}`)}`;
          return;
        }
        let found;
        try { found = await db.collaborators.byToken(token); }
        catch (e) {
          if (e.code === "email_mismatch") setError("email_mismatch");
          else if (e.status === 404) setError("not_found");
          else setError("error");
          setLoading(false); return;
        }
        if (found.status === "accepted") { setError("already_accepted"); setInvite(found); setLoading(false); return; }
        if (found.status === "rejected") { setError("already_rejected"); setInvite(found); setLoading(false); return; }
        setInvite(found);
      } catch (err) {
        console.error(err);
        setError("error");
      }
      setLoading(false);
    })();
  }, [token]);

  async function accept() {
    setBusy(true);
    try {
      const me = await db.auth.me();
      await db.entities.DocumentCollaborator.update(invite.id, {
        status: "accepted",
        collaborator_user_id: me.id,
        accepted_at: new Date().toISOString(),
      });
      await db.entities.Alert.create({
        title: "Invitation acceptée",
        type: "collaboration_accepted",
        severity: "info",
        message: `${me.full_name || me.email} a accepté l'invitation sur "${invite.file_display_name}"`,
        owner_id: invite.owner_id,
        file_id: invite.file_id,
      });
      navigate("/dashboard");
    } catch (err) {
      console.error(err);
    }
    setBusy(false);
  }

  async function reject() {
    setBusy(true);
    try {
      await db.entities.DocumentCollaborator.update(invite.id, {
        status: "rejected",
        accepted_at: new Date().toISOString(),
      });
      navigate("/dashboard");
    } catch (err) {
      console.error(err);
    }
    setBusy(false);
  }

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: "var(--bg-base)" }}>
      <Loader2 className="animate-spin" size={28} style={{ color: "var(--gold)" }} />
    </div>
  );

  if (error === "not_found") return (
    <Center>
      <X size={28} style={{ color: "var(--crimson)", margin: "0 auto" }} />
      <h1 className="mt-3 font-display text-[20px]" style={{ color: "var(--text-primary)" }}>INVITATION INVALIDE</h1>
      <p className="mt-2 font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>Cette invitation n'existe pas ou a expiré.</p>
    </Center>
  );

  if (error === "email_mismatch") return (
    <Center>
      <Mail size={28} style={{ color: "var(--crimson)", margin: "0 auto" }} />
      <h1 className="mt-3 font-display text-[20px]" style={{ color: "var(--text-primary)" }}>EMAIL NON CORRESPONDANT</h1>
      <p className="mt-2 font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>Cette invitation a été envoyée à une autre adresse email. Connectez-vous avec le bon compte.</p>
    </Center>
  );

  if (error === "already_accepted") return (
    <Center>
      <Check size={28} style={{ color: "var(--emerald)", margin: "0 auto" }} />
      <h1 className="mt-3 font-display text-[20px]" style={{ color: "var(--text-primary)" }}>DÉJÀ ACCEPTÉE</h1>
      <p className="mt-2 font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>Vous avez déjà accepté cette invitation.</p>
      <button onClick={() => navigate("/dashboard")} className="btn-primary mt-6"><span>ALLER AU TABLEAU DE BORD</span></button>
    </Center>
  );

  if (!invite) return (
    <Center>
      <X size={28} style={{ color: "var(--crimson)", margin: "0 auto" }} />
      <h1 className="mt-3 font-display text-[20px]" style={{ color: "var(--text-primary)" }}>ERREUR</h1>
    </Center>
  );

  const perms = invite.permissions || {};

  return (
    <Center>
      <div className="rv-card p-8 max-w-md w-full">
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center mb-4" style={{ width: 56, height: 56, background: "var(--gold-subtle)", borderRadius: 28, color: "var(--gold-dark)" }}>
            <UserPlus size={28} />
          </div>
          <div className="label-tech" style={{ color: "var(--gold-dark)" }}>◈ INVITATION DE COLLABORATION</div>
          <h1 className="mt-2 font-display text-[20px]" style={{ color: "var(--text-primary)" }}>REJOINDRE UN DOCUMENT</h1>
        </div>

        <div className="p-4 mb-4" style={{ background: "var(--bg-card)", border: "1px solid var(--rv-border)", borderRadius: 4 }}>
          <div className="label-tech mb-1">◈ DOCUMENT</div>
          <div className="font-body text-[14px]" style={{ color: "var(--text-primary)" }}>{invite.file_display_name}</div>
          <div className="mt-3 label-tech mb-1">◈ PROPRIÉTAIRE</div>
          <div className="font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>{invite.owner_name} ({invite.owner_email})</div>
        </div>

        <div className="p-4 mb-6" style={{ background: "var(--gold-subtle)", border: "1px solid var(--border-strong)", borderRadius: 4 }}>
          <div className="label-tech mb-3" style={{ color: "var(--gold-dark)" }}>◈ VOS ACCÈS</div>
          <div className="space-y-1.5 font-body text-[12px]" style={{ color: "var(--text-secondary)" }}>
            <div className="flex items-center gap-2"><Check size={12} style={{ color: "var(--emerald)" }} /> Salle de contrôle</div>
            <div className="flex items-center gap-2"><Check size={12} style={{ color: "var(--emerald)" }} /> Historique des protections</div>
            <div className="flex items-center gap-2"><Check size={12} style={{ color: "var(--emerald)" }} /> Incidents et alertes</div>
            <div className="flex items-center gap-2"><Check size={12} style={{ color: "var(--emerald)" }} /> Rapports</div>
            <div className="flex items-center gap-2"><Check size={12} style={{ color: "var(--emerald)" }} /> Réseau (trafic)</div>
            {perms.can_protect && <div className="flex items-center gap-2"><Shield size={12} style={{ color: "var(--gold-dark)" }} /> Protéger et partager ce document</div>}
            {perms.can_approve_requests && <div className="flex items-center gap-2"><Shield size={12} style={{ color: "var(--gold-dark)" }} /> Approuver les demandes d'accès</div>}
            {perms.can_view_combination && <div className="flex items-center gap-2"><Shield size={12} style={{ color: "var(--gold-dark)" }} /> Voir la combinaison forensique</div>}
          </div>
        </div>

        <div className="flex gap-3">
          <button onClick={accept} disabled={busy} className="btn-primary flex-1 inline-flex items-center justify-center gap-2">
            {busy ? <Loader2 size={14} className="animate-spin" style={{ position: "relative", zIndex: 1 }} /> : <Check size={14} style={{ position: "relative", zIndex: 1 }} />}
            <span>{busy ? "..." : "ACCEPTER"}</span>
          </button>
          <button onClick={reject} disabled={busy} className="btn-danger flex-1"><span>REFUSER</span></button>
        </div>
      </div>
    </Center>
  );
}

function Center({ children }) {
  return (
    <div className="min-h-screen flex items-center justify-center p-6" style={{ background: "var(--bg-base)" }}>
      <div className="flex flex-col items-center w-full">{children}</div>
    </div>
  );
}