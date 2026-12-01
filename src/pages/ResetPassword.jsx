import { db } from '@/api/client';

import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { ArrowLeft, ArrowRight, CheckCircle2, KeyRound } from "lucide-react";
import AuthLayout from "@/components/AuthLayout";
import { authErrorMessage, authErrorTitle } from "@/components/auth/authErrors";
import { FormAlert, PasswordField, SubmitButton, goldLink } from "@/components/auth/fields";
import PasswordStrength, { passwordError } from "@/components/auth/PasswordStrength";

export default function ResetPassword() {
  const navigate = useNavigate();
  const urlParams = new URLSearchParams(window.location.search);
  const resetToken = urlParams.get("token") || "";
  const accountEmail = urlParams.get("email") || "";
  const loginUrl = accountEmail ? `/login?email=${encodeURIComponent(accountEmail)}` : "/login";

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null); // { title?, message, invalidLink? }
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (!success) return undefined;
    const t = window.setTimeout(() => navigate(loginUrl), 4000);
    return () => window.clearTimeout(t);
  }, [success, navigate, loginUrl]);

  const pwError = submitted ? passwordError(password) : null;
  const confirmError = (submitted || confirm.length >= password.length) && confirm && confirm !== password
    ? "Les deux mots de passe ne correspondent pas."
    : submitted && !confirm ? "Confirmez le nouveau mot de passe." : null;

  async function onSubmit(e) {
    e.preventDefault();
    setSubmitted(true);
    if (passwordError(password)) { document.getElementById("reset-password")?.focus(); return; }
    if (password !== confirm) { document.getElementById("reset-confirm")?.focus(); return; }
    setLoading(true); setError(null);
    try {
      await db.auth.resetPassword({ resetToken, newPassword: password });
      setSuccess(true);
    } catch (err) {
      if (err?.code === "invalid_token") setError({ invalidLink: true, message: "Ce lien est invalide ou a expiré. Les liens de réinitialisation sont valables une heure et ne servent qu'une fois." });
      else setError({ title: authErrorTitle(err), message: authErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  }

  const footer = (
    <Link to="/login" className={`${goldLink} inline-flex items-center gap-1.5`} style={{ color: "var(--gold-dark)" }}>
      <ArrowLeft size={13} aria-hidden /> Retour à la connexion
    </Link>
  );

  if (!resetToken) {
    return (
      <AuthLayout contentKey="missing" icon={KeyRound} eyebrow="◈ Lien incomplet" title="LIEN DE RÉINITIALISATION INVALIDE"
        subtitle="Ouvrez le lien complet reçu par e-mail, ou demandez-en un nouveau." footer={footer}>
        <Link to="/forgot-password" className="btn-primary w-full inline-flex items-center justify-center gap-2">
          <span>Demander un nouveau lien</span><ArrowRight size={15} aria-hidden style={{ position: "relative", zIndex: 1 }} />
        </Link>
      </AuthLayout>
    );
  }

  if (success) {
    return (
      <AuthLayout contentKey="done" icon={CheckCircle2} eyebrow="◈ C'est fait" title="MOT DE PASSE MIS À JOUR"
        subtitle="Par sécurité, toutes les sessions ouvertes sur vos appareils ont été fermées. Vous allez être redirigé vers la connexion.">
        <Link to={loginUrl} className="btn-primary w-full inline-flex items-center justify-center gap-2">
          <span>Se connecter</span><ArrowRight size={15} aria-hidden style={{ position: "relative", zIndex: 1 }} />
        </Link>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      contentKey="form"
      eyebrow="◈ Nouveau mot de passe"
      title="CHOISISSEZ UN NOUVEAU MOT DE PASSE"
      subtitle={accountEmail ? <>Pour le compte <strong style={{ color: "var(--text-primary)" }}>{accountEmail}</strong>.</> : "Choisissez un mot de passe que vous n'utilisez sur aucun autre service."}
      footer={footer}
    >
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        <PasswordField id="reset-password" label="Nouveau mot de passe" autoComplete="new-password" required autoFocus
          value={password} onChange={(e) => setPassword(e.target.value)} error={pwError} describedBy="reset-password-regles">
          <PasswordStrength id="reset-password-regles" password={password} />
        </PasswordField>
        <PasswordField id="reset-confirm" label="Confirmer le mot de passe" autoComplete="new-password" required
          value={confirm} onChange={(e) => setConfirm(e.target.value)} error={confirmError} />
        {error && (
          <FormAlert title={error.title}>
            {error.message}
            {error.invalidLink && (
              <span className="block mt-2">
                <Link to="/forgot-password" className="font-display text-[11px] uppercase tracking-[0.08em] underline underline-offset-4" style={{ color: "var(--gold-dark)" }}>Demander un nouveau lien</Link>
              </span>
            )}
          </FormAlert>
        )}
        <SubmitButton loading={loading} loadingLabel="Mise à jour" icon={ArrowRight}>Mettre à jour le mot de passe</SubmitButton>
      </form>
    </AuthLayout>
  );
}
