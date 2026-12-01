import { db } from '@/api/client';

import { useState } from "react";
import { Link } from "react-router-dom";
import { safeReturnTo } from "@/lib/authReturnTo";

import { ArrowLeft, ArrowRight, KeyRound, ShieldCheck } from "lucide-react";
import AuthLayout from "@/components/AuthLayout";
import OtpVerification from "@/components/auth/OtpVerification";
import { authErrorMessage, authErrorTitle } from "@/components/auth/authErrors";
import { FormAlert, PasswordField, SubmitButton, TextField, goldLink } from "@/components/auth/fields";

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
        setError({ message: err.status === 401 && expired ? "Session de vérification expirée. Reconnectez-vous." : "Code invalide. Vérifiez le code affiché dans votre application, puis réessayez." });
        if (expired) { setMfaToken(null); setMfaCode(""); }
      } else {
        setError({ message: "E-mail ou mot de passe incorrect. Vérifiez vos informations." });
      }
    } finally {
      if (!leaving) setLoading(false);
    }
  }

  // ─── E-mail non vérifié : le serveur vient d'envoyer un nouveau code ─────────
  if (verifyEmail) {
    return (
      <AuthLayout
        contentKey="verify"
        eyebrow="◈ Vérification de l'e-mail"
        title="CONFIRMEZ VOTRE ADRESSE"
        subtitle="Votre adresse e-mail n'est pas encore vérifiée. Nous venons de vous envoyer un nouveau code : saisissez-le pour activer votre compte et vous connecter."
      >
        <OtpVerification
          email={verifyEmail}
          onVerified={() => { window.location.href = redirect; }}
          onChangeEmail={() => { setVerifyEmail(null); setPassword(""); }}
          changeLabel="Retour à la connexion"
        />
      </AuthLayout>
    );
  }

  // ─── Double authentification ─────────────────────────────────────────────────
  if (mfaToken) {
    return (
      <AuthLayout
        contentKey="mfa"
        icon={ShieldCheck}
        eyebrow="◈ Double authentification"
        title="CODE DE VÉRIFICATION"
        subtitle={backupMode ? "Saisissez l'un de vos codes de secours. Chaque code ne peut servir qu'une fois." : "Saisissez le code à 6 chiffres affiché dans votre application d'authentification."}
      >
        <form onSubmit={onSubmit} noValidate className="space-y-5">
          <TextField
            key={backupMode ? "backup" : "totp"}
            id="mfa-code"
            label={backupMode ? "Code de secours" : "Code à 6 chiffres"}
            required
            autoFocus
            value={mfaCode}
            onChange={(e) => setMfaCode(e.target.value)}
            inputMode={backupMode ? "text" : "numeric"}
            autoComplete="one-time-code"
            autoCapitalize={backupMode ? "characters" : "none"}
            spellCheck={false}
            maxLength={backupMode ? 20 : 6}
            className="[&_input]:text-center [&_input]:font-display [&_input]:text-[20px] [&_input]:tracking-[0.3em]"
          />
          {error && <FormAlert title={error.title}>{error.message}</FormAlert>}
          <SubmitButton loading={loading} loadingLabel="Vérification" icon={ArrowRight} disabled={loading || !mfaCode.trim()}>Valider</SubmitButton>
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button type="button" onClick={resetMfa} className="inline-flex items-center gap-1.5 font-display text-[11px] uppercase tracking-[0.1em] hover:underline underline-offset-4" style={{ color: "var(--text-secondary)" }}>
              <ArrowLeft size={13} aria-hidden /> Changer de compte
            </button>
            <button type="button" onClick={() => { setBackupMode((b) => !b); setMfaCode(""); setError(null); }} className="inline-flex items-center gap-1.5 font-display text-[11px] uppercase tracking-[0.1em] hover:underline underline-offset-4" style={{ color: "var(--gold-dark)" }}>
              <KeyRound size={13} aria-hidden /> {backupMode ? "Utiliser l'application" : "Utiliser un code de secours"}
            </button>
          </div>
        </form>
      </AuthLayout>
    );
  }

  // ─── Identifiants ────────────────────────────────────────────────────────────
  return (
    <AuthLayout
      contentKey="credentials"
      eyebrow="◈ Accès sécurisé"
      title="CONNEXION"
      subtitle="Retrouvez votre espace de contrôle : documents protégés, journal de consultation et alertes."
      footer={<>Pas encore de compte ? <Link to="/register" className={goldLink} style={{ color: "var(--gold-dark)" }}>Créer un compte</Link></>}
    >
      {welcome && (
        <FormAlert tone="success" className="mb-6">Votre compte a été créé. Connectez-vous pour accéder à votre espace.</FormAlert>
      )}
      <form onSubmit={onSubmit} className="space-y-5">
        <TextField id="login-email" label="Adresse e-mail" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false}
          required autoFocus={!prefillEmail} value={email} onChange={(e) => setEmail(e.target.value)} />
        <PasswordField
          id="login-password"
          label="Mot de passe"
          autoComplete="current-password"
          required
          autoFocus={!!prefillEmail}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aside={<Link to="/forgot-password" className="font-body text-[13px] underline-offset-4 hover:underline" style={{ color: "var(--gold-dark)" }}>Mot de passe oublié ?</Link>}
        />
        {error && <FormAlert title={error.title}>{error.message}</FormAlert>}
        <SubmitButton loading={loading} loadingLabel="Connexion en cours" icon={ArrowRight}>Se connecter</SubmitButton>
      </form>
    </AuthLayout>
  );
}
