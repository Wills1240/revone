import { db } from '@/api/client';

import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";

import { Shield, Check, X, Loader2, UserPlus, Mail, AlertTriangle, ArrowRight, LogOut } from "lucide-react";
import Logo from "@/components/revone/Logo";
import { FormAlert } from "@/components/auth/fields";

export default function AcceptInvitation() {
  const { token } = useParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [invite, setInvite] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState(null);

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
    setBusy(true); setActionError(null);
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
      setActionError(err?.status === 0 ? "Connexion au serveur impossible. Vérifiez votre connexion internet, puis réessayez." : "L'invitation n'a pas pu être acceptée. Réessayez dans un instant.");
    }
    setBusy(false);
  }

  async function reject() {
    setBusy(true); setActionError(null);
    try {
      await db.entities.DocumentCollaborator.update(invite.id, {
        status: "rejected",
        accepted_at: new Date().toISOString(),
      });
      navigate("/dashboard");
    } catch (err) {
      console.error(err);
      setActionError(err?.status === 0 ? "Connexion au serveur impossible. Vérifiez votre connexion internet, puis réessayez." : "L'invitation n'a pas pu être refusée. Réessayez dans un instant.");
    }
    setBusy(false);
  }

  if (loading) return (
    <Shell>
      <div className="flex justify-center py-16" role="status" aria-label="Chargement de l'invitation">
        <div className="rv-loader" aria-hidden><span /><span /><span /></div>
      </div>
    </Shell>
  );

  if (error === "not_found") return (
    <StateCard icon={X} tone="var(--crimson)" title="INVITATION INTROUVABLE"
      text="Cette invitation n'existe pas, a été annulée ou a expiré. Demandez à la personne qui vous a invité de vous en adresser une nouvelle." />
  );

  if (error === "email_mismatch") return (
    <StateCard icon={Mail} tone="var(--crimson)" title="ADRESSE E-MAIL DIFFÉRENTE"
      text="Cette invitation a été envoyée à une autre adresse e-mail que celle de votre compte. Connectez-vous avec le compte destinataire pour l'accepter.">
      <button type="button" onClick={() => db.auth.logout(`/login?redirect=${encodeURIComponent(`/invite/${token}`)}`)}
        className="btn-secondary mt-6 inline-flex items-center gap-2">
        <LogOut size={14} aria-hidden /> Changer de compte
      </button>
    </StateCard>
  );

  if (error === "already_accepted") return (
    <StateCard icon={Check} tone="var(--emerald)" title="INVITATION DÉJÀ ACCEPTÉE" text="Vous collaborez déjà sur ce document.">
      <GoDashboard onClick={() => navigate("/dashboard")} />
    </StateCard>
  );

  if (error === "already_rejected") return (
    <StateCard icon={X} tone="var(--text-muted)" title="INVITATION DÉCLINÉE"
      text="Vous avez déjà refusé cette invitation. Pour rejoindre ce document, demandez une nouvelle invitation à son propriétaire.">
      <GoDashboard onClick={() => navigate("/dashboard")} />
    </StateCard>
  );

  if (!invite) return (
    <StateCard icon={AlertTriangle} tone="var(--crimson)" title="INVITATION INDISPONIBLE"
      text="L'invitation n'a pas pu être chargée. Vérifiez votre connexion, puis rechargez la page.">
      <button type="button" onClick={() => window.location.reload()} className="btn-secondary mt-6">Recharger la page</button>
    </StateCard>
  );

  const perms = invite.permissions || {};
  const access = [
    { ok: true, label: "Salle de contrôle" },
    { ok: true, label: "Historique des protections" },
    { ok: true, label: "Incidents et alertes" },
    { ok: true, label: "Rapports" },
    { ok: true, label: "Réseau (trafic)" },
  ];
  const extra = [
    perms.can_protect && "Protéger et partager ce document",
    perms.can_approve_requests && "Approuver les demandes d'accès",
    perms.can_view_combination && "Voir la combinaison forensique",
  ].filter(Boolean);

  return (
    <Shell>
      <div className="rv-card p-6 sm:p-8 w-full" style={{ borderRadius: 14, background: "var(--bg-elevated)", boxShadow: "var(--shadow-md)" }}>
        <div className="text-center mb-7">
          <span className="inline-flex items-center justify-center mb-5 w-14 h-14" style={{ background: "var(--gold-subtle)", border: "1px solid var(--border-strong)", borderRadius: 14, color: "var(--gold-dark)" }}>
            <UserPlus size={26} aria-hidden />
          </span>
          <p className="label-tech" style={{ color: "var(--gold-dark)", fontSize: 11 }}>◈ Invitation de collaboration</p>
          <h1 className="mt-2 font-display text-[22px]" style={{ color: "var(--text-primary)" }}>REJOINDRE UN DOCUMENT</h1>
        </div>

        <dl className="p-4 mb-4 space-y-3" style={{ background: "var(--bg-card)", border: "1px solid var(--rv-border)", borderRadius: 8 }}>
          <div>
            <dt className="label-tech mb-1">Document</dt>
            <dd className="font-body text-[15px] break-words" style={{ color: "var(--text-primary)" }}>{invite.file_display_name}</dd>
          </div>
          <div>
            <dt className="label-tech mb-1">Propriétaire</dt>
            <dd className="font-body text-[14px] break-words" style={{ color: "var(--text-secondary)" }}>{invite.owner_name} ({invite.owner_email})</dd>
          </div>
        </dl>

        <div className="p-4 mb-6" style={{ background: "var(--gold-subtle)", border: "1px solid var(--border-strong)", borderRadius: 8 }}>
          <h2 className="label-tech mb-3" style={{ color: "var(--gold-dark)" }}>◈ Vos accès</h2>
          <ul className="space-y-1.5 font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>
            {access.map((a) => (
              <li key={a.label} className="flex items-center gap-2"><Check size={13} aria-hidden style={{ color: "var(--emerald)" }} /> {a.label}</li>
            ))}
            {extra.map((label) => (
              <li key={label} className="flex items-center gap-2"><Shield size={13} aria-hidden style={{ color: "var(--gold-dark)" }} /> {label}</li>
            ))}
          </ul>
        </div>

        {actionError && <FormAlert className="mb-4">{actionError}</FormAlert>}

        <div className="flex flex-col-reverse sm:flex-row gap-3">
          <button type="button" onClick={reject} disabled={busy} className="btn-danger flex-1">Refuser</button>
          <button type="button" onClick={accept} disabled={busy} aria-busy={busy || undefined} className="btn-primary flex-1 inline-flex items-center justify-center gap-2">
            {busy ? <Loader2 size={14} aria-hidden className="animate-spin" style={{ position: "relative", zIndex: 1 }} /> : <Check size={14} aria-hidden style={{ position: "relative", zIndex: 1 }} />}
            <span>{busy ? "Traitement" : "Accepter"}</span>
          </button>
        </div>
      </div>
    </Shell>
  );
}

function Shell({ children }) {
  return (
    <main className="min-h-screen flex flex-col items-center px-5 py-8 sm:py-12" style={{ background: "var(--bg-base)" }}>
      <Logo size={22} to="/" />
      <div className="flex-1 flex items-center w-full max-w-md py-10">{children}</div>
    </main>
  );
}

function StateCard({ icon: Icon, tone, title, text, children }) {
  return (
    <Shell>
      <div className="rv-card w-full p-8 text-center" style={{ borderRadius: 14, background: "var(--bg-elevated)" }}>
        <span className="inline-flex items-center justify-center w-14 h-14 mb-5" style={{ background: "var(--bg-card)", border: "1px solid var(--rv-border)", borderRadius: 14, color: tone }}>
          <Icon size={26} aria-hidden />
        </span>
        <h1 className="font-display text-[20px]" style={{ color: "var(--text-primary)" }}>{title}</h1>
        <p className="mt-3 font-body text-[14px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>{text}</p>
        {children}
      </div>
    </Shell>
  );
}

function GoDashboard({ onClick }) {
  return (
    <button type="button" onClick={onClick} className="btn-primary mt-6 inline-flex items-center gap-2">
      <span>Aller au tableau de bord</span><ArrowRight size={14} aria-hidden style={{ position: "relative", zIndex: 1 }} />
    </button>
  );
}
