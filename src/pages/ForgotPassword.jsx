import { db } from '@/api/client';

import { useState } from "react";
import { Link } from "react-router-dom";

import { ArrowLeft, ArrowRight, MailCheck } from "lucide-react";
import AuthLayout from "@/components/AuthLayout";
import { authErrorMessage, authErrorTitle } from "@/components/auth/authErrors";
import { FormAlert, SubmitButton, TextField, goldLink } from "@/components/auth/fields";
import { tr } from "@/i18n";

export default function ForgotPassword() {
  const [email, setEmail] = useState(() => new URLSearchParams(window.location.search).get("email") || "");
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  async function onSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await db.auth.resetPasswordRequest(email.trim());
      setSent(true);
    } catch (err) {
      setError({ title: authErrorTitle(err), message: authErrorMessage(err, tr("La demande n'a pas pu être envoyée. Réessayez.")) });
    } finally {
      setLoading(false);
    }
  }

  const backToLogin = (
    <Link to="/login" className={`${goldLink} inline-flex items-center gap-1.5`} style={{ color: "var(--gold-dark)" }}>
      <ArrowLeft size={14} aria-hidden />{" "}{tr("Retour à la connexion")}</Link>
  );

  if (sent) {
    return (
      <AuthLayout
        contentKey="sent"
        icon={MailCheck}
        title={tr("Vérifiez votre boîte de réception")}
        subtitle={<>{tr("Si un compte est associé à")}{" "}<strong style={{ color: "var(--text-primary)" }}>{email.trim()}</strong>{tr(", un lien de réinitialisation vient de lui être envoyé. Il est valable une heure et ne peut servir qu'une fois.")}</>}
        footer={backToLogin}
      >
        <FormAlert tone="info">{tr("Rien reçu après quelques minutes ? Vérifiez vos courriers indésirables, puis renouvelez la demande si besoin.")}</FormAlert>
        <button type="button" onClick={() => setSent(false)} className="site-btn site-btn--quiet site-btn--block mt-5">{tr("Renouveler la demande")}</button>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      contentKey="form"
      title={tr("Mot de passe oublié")}
      subtitle={tr("Indiquez l'adresse e-mail de votre compte. Vous recevrez un lien sécurisé pour choisir un nouveau mot de passe.")}
      footer={backToLogin}
    >
      <form onSubmit={onSubmit} className="space-y-5">
        <TextField id="forgot-email" label={tr("Adresse e-mail")} type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false}
          required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
        {error && <FormAlert title={error.title}>{error.message}</FormAlert>}
        <SubmitButton loading={loading} loadingLabel={tr("Envoi en cours")} icon={ArrowRight}>{tr("Envoyer le lien")}</SubmitButton>
      </form>
    </AuthLayout>
  );
}
