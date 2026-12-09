import { db } from '@/api/client';

import { useState } from "react";
import { Link } from "react-router-dom";
import { safeReturnTo } from "@/lib/authReturnTo";

import { ArrowLeft, ArrowRight, KeyRound, ShieldCheck } from "lucide-react";
import AuthLayout from "@/components/AuthLayout";
import OtpVerification from "@/components/auth/OtpVerification";
import { authErrorMessage, authErrorTitle } from "@/components/auth/authErrors";
import { FormAlert, PasswordField, SubmitButton, TextField, goldLink } from "@/components/auth/fields";
import { tr } from "@/i18n";

export default function Login() {
  const urlParams = new URLSearchParams(window.location.search);
  const prefillEmail = urlParams.get("email") || "";
  const welcome = urlParams.get("welcome");
  const redirect = safeReturnTo("/dashboard");

  const [email, setEmail] = useState(prefillEmail);
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null); // { title?, message }
  const [mfaToken, setMfaToken] = useState(null);
  const [mfaCode, setMfaCode] = useState("");
  const [backupMode, setBackupMode] = useState(false);
  const [verifyEmail, setVerifyEmail] = useState(null); // e-mail non vérifié : saisie du code reçu

  const resetMfa = () => { setMfaToken(null); setMfaCode(""); setBackupMode(false); setError(null); };

  async function onSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    let leaving = false;
    try {
      if (mfaToken) {
        await db.auth.loginMfa(mfaToken, mfaCode.trim());
        leaving = true;
        window.location.href = redirect;
        return;
      }
      const result = await db.auth.loginViaEmailPassword(email, password);
      if (result.mfa_required) { setMfaToken(result.mfa_token); return; }
      leaving = true;
      window.location.href = redirect;
    } catch (err) {
      if (err.code === "email_not_verified") {
        setVerifyEmail(email.trim().toLowerCase());
      } else if (err.status === 429 || err.status === 0 || err.status >= 500) {
        setError({ title: authErrorTitle(err), message: authErrorMessage(err) });
      } else if (mfaToken) {
        const expired = /expir/i.test(err.message || "");
        setError({ message: err.status === 401 && expired ? tr("Session de vérification expirée. Reconnectez-vous.") : tr("Code invalide. Vérifiez le code affiché dans votre application, puis réessayez.") });
        if (expired) { setMfaToken(null); setMfaCode(""); }
      } else {
        setError({ message: tr("E-mail ou mot de passe incorrect. Vérifiez vos informations.") });
      }
    } finally {
      if (!leaving) setLoading(false);
    }
  }

  // E-mail non vérifié : le serveur vient d'envoyer un nouveau code
  if (verifyEmail) {
    return (
      <AuthLayout
        contentKey="verify"
        title={tr("Confirmez votre adresse")}
        subtitle={tr("Votre adresse e-mail n'est pas encore vérifiée. Nous venons de vous envoyer un nouveau code : saisissez-le pour activer votre compte et vous connecter.")}
      >
        <OtpVerification
          email={verifyEmail}
          onVerified={() => { window.location.href = redirect; }}
          onChangeEmail={() => { setVerifyEmail(null); setPassword(""); }}
          changeLabel={tr("Retour à la connexion")}
        />
      </AuthLayout>
    );
  }

  // Double authentification
  if (mfaToken) {
    return (
      <AuthLayout
        contentKey="mfa"
        icon={ShieldCheck}
        title={tr("Double authentification")}
        subtitle={backupMode ? tr("Saisissez l'un de vos codes de secours. Chaque code ne peut servir qu'une fois.") : tr("Saisissez le code à 6 chiffres affiché dans votre application d'authentification.")}
      >
        <form onSubmit={onSubmit} noValidate className="space-y-5">
          <TextField
            key={backupMode ? "backup" : "totp"}
            id="mfa-code"
            label={backupMode ? tr("Code de secours") : tr("Code à 6 chiffres")}
            required
            autoFocus
            value={mfaCode}
            onChange={(e) => setMfaCode(e.target.value)}
            inputMode={backupMode ? "text" : "numeric"}
            autoComplete="one-time-code"
            autoCapitalize={backupMode ? "characters" : "none"}
            spellCheck={false}
            maxLength={backupMode ? 20 : 6}
            className="[&_input]:text-center [&_input]:text-[20px] [&_input]:font-medium [&_input]:tabular-nums [&_input]:tracking-[0.3em]"
          />
          {error && <FormAlert title={error.title}>{error.message}</FormAlert>}
          <SubmitButton loading={loading} loadingLabel={tr("Vérification")} icon={ArrowRight} disabled={loading || !mfaCode.trim()}>{tr("Valider")}</SubmitButton>
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button type="button" onClick={resetMfa} className="auth-action" style={{ color: "var(--text-secondary)" }}>
              <ArrowLeft size={14} aria-hidden />{" "}{tr("Changer de compte")}</button>
            <button type="button" onClick={() => { setBackupMode((b) => !b); setMfaCode(""); setError(null); }} className="auth-action" style={{ color: "var(--gold-dark)" }}>
              <KeyRound size={14} aria-hidden /> {backupMode ? tr("Utiliser l'application") : tr("Utiliser un code de secours")}
            </button>
          </div>
        </form>
      </AuthLayout>
    );
  }

  // Identifiants
  return (
    <AuthLayout
      contentKey="credentials"
      title={tr("Connexion")}
      subtitle={tr("Retrouvez vos documents protégés, leur journal de consultation et vos alertes.")}
      footer={<>{tr("Pas encore de compte ?")}{" "}<Link to="/register" className={goldLink} style={{ color: "var(--gold-dark)" }}>{tr("Créer un compte")}</Link></>}
    >
      {welcome && (
        <FormAlert tone="success" className="mb-6">{tr("Votre compte a été créé. Connectez-vous pour accéder à votre espace.")}</FormAlert>
      )}
      <form onSubmit={onSubmit} className="space-y-5">
        <TextField id="login-email" label={tr("Adresse e-mail")} type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false}
          required autoFocus={!prefillEmail} value={email} onChange={(e) => setEmail(e.target.value)} />
        <PasswordField
          id="login-password"
          label={tr("Mot de passe")}
          autoComplete="current-password"
          required
          autoFocus={!!prefillEmail}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aside={<Link to="/forgot-password" className="text-[13px] font-medium underline-offset-4 hover:underline" style={{ color: "var(--gold-dark)" }}>{tr("Mot de passe oublié ?")}</Link>}
        />
        {error && <FormAlert title={error.title}>{error.message}</FormAlert>}
        <SubmitButton loading={loading} loadingLabel={tr("Connexion en cours")} icon={ArrowRight}>{tr("Se connecter")}</SubmitButton>
      </form>
    </AuthLayout>
  );
}
