import { db } from '@/api/client';

import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { ArrowLeft, ArrowRight, CheckCircle2, KeyRound } from "lucide-react";
import AuthLayout from "@/components/AuthLayout";
import { authErrorMessage, authErrorTitle } from "@/components/auth/authErrors";
import { FormAlert, PasswordField, SubmitButton, goldLink } from "@/components/auth/fields";
import PasswordStrength, { passwordError } from "@/components/auth/PasswordStrength";
import { tr } from "@/i18n";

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
    ? tr("Les deux mots de passe ne correspondent pas.")
    : submitted && !confirm ? tr("Confirmez le nouveau mot de passe.") : null;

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
      if (err?.code === "invalid_token") setError({ invalidLink: true, message: tr("Ce lien est invalide ou a expiré. Les liens de réinitialisation sont valables une heure et ne servent qu'une fois.") });
      else setError({ title: authErrorTitle(err), message: authErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  }

  const footer = (
    <Link to="/login" className={`${goldLink} inline-flex items-center gap-1.5`} style={{ color: "var(--gold-dark)" }}>
      <ArrowLeft size={14} aria-hidden />{" "}{tr("Retour à la connexion")}</Link>
  );

  if (!resetToken) {
    return (
      <AuthLayout contentKey="missing" icon={KeyRound} title={tr("Ce lien est incomplet")}
        subtitle={tr("Ouvrez le lien complet reçu par e-mail, ou demandez-en un nouveau.")} footer={footer}>
        <Link to="/forgot-password" className="site-btn site-btn--ink site-btn--block">
          <span>{tr("Demander un nouveau lien")}</span><ArrowRight size={16} aria-hidden />
        </Link>
      </AuthLayout>
    );
  }

  if (success) {
    return (
      <AuthLayout contentKey="done" icon={CheckCircle2} title={tr("Mot de passe mis à jour")}
        subtitle={tr("Par sécurité, toutes les sessions ouvertes sur vos appareils ont été fermées. Vous allez être redirigé vers la connexion.")}>
        <Link to={loginUrl} className="site-btn site-btn--ink site-btn--block">
          <span>{tr("Se connecter")}</span><ArrowRight size={16} aria-hidden />
        </Link>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      contentKey="form"
      title={tr("Nouveau mot de passe")}
      subtitle={accountEmail ? <>{tr("Pour le compte")}{" "}<strong style={{ color: "var(--text-primary)" }}>{accountEmail}</strong>.</> : tr("Choisissez un mot de passe que vous n'utilisez sur aucun autre service.")}
      footer={footer}
    >
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        <PasswordField id="reset-password" label={tr("Nouveau mot de passe")} autoComplete="new-password" required autoFocus
          value={password} onChange={(e) => setPassword(e.target.value)} error={pwError} describedBy="reset-password-regles">
          <PasswordStrength id="reset-password-regles" password={password} />
        </PasswordField>
        <PasswordField id="reset-confirm" label={tr("Confirmer le mot de passe")} autoComplete="new-password" required
          value={confirm} onChange={(e) => setConfirm(e.target.value)} error={confirmError} />
        {error && (
          <FormAlert title={error.title}>
            {error.message}
            {error.invalidLink && (
              <span className="block mt-2">
                <Link to="/forgot-password" className="font-medium underline underline-offset-4" style={{ color: "var(--gold-dark)" }}>{tr("Demander un nouveau lien")}</Link>
              </span>
            )}
          </FormAlert>
        )}
        <SubmitButton loading={loading} loadingLabel={tr("Mise à jour")} icon={ArrowRight}>{tr("Mettre à jour le mot de passe")}</SubmitButton>
      </form>
    </AuthLayout>
  );
}
