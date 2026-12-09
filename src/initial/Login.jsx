import { db } from '@/api/client';

import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import { playLoginTransition } from "@/components/revone/LoginTransition";
import { safeReturnTo } from "@/lib/authReturnTo";

import Logo from "@/initial/Logo";
import BackLink from "@/initial/BackLink";
import GoogleButton from "@/initial/GoogleButton";
import NetworkTreeSVG from "@/initial/NetworkTreeSVG";
import { Eye, EyeOff, ArrowRight, ShieldCheck } from "lucide-react";
import { tr } from "@/i18n";

// Retour de Google sans connexion : explication affichée sur la page
const GOOGLE_MESSAGES = {
  unavailable: tr("La connexion Google n'est pas encore activée. Utilisez votre e-mail et votre mot de passe."),
  cancelled: tr("Connexion Google annulée."),
  expired: tr("La demande Google a expiré. Réessayez."),
  failed: tr("Google n'a pas pu confirmer votre identité. Réessayez dans un instant."),
  unverified: tr("Votre adresse Google n'est pas vérifiée. Vérifiez-la auprès de Google puis réessayez."),
  conflict: tr("Cette adresse est déjà associée à un autre compte Google."),
  use_password: tr("Un compte existe déjà avec cette adresse. Connectez-vous avec votre mot de passe."),
};

export default function Login() {
  const urlParams = new URLSearchParams(window.location.search);
  const prefillEmail = urlParams.get("email") || "";
  const welcome = urlParams.get("welcome");
  const redirect = safeReturnTo("/dashboard");

  const [email, setEmail] = useState(prefillEmail);
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { checkUserAuth } = useAuth();

  function showError(err) {
    if (err.code === "email_not_verified") {
      setError(tr("E-mail non vérifié. Un nouveau code vient de vous être envoyé : terminez l'inscription pour l'activer."));
    } else if (err.status === 429 || err.status === 0 || err.code === "google_account") {
      setError(err.message);
    } else if (mfaToken) {
      setError(err.status === 401 && /expir/i.test(err.message) ? tr("Session expirée. Reconnectez-vous.") : tr("Code invalide. Réessayez."));
      if (/expir/i.test(err.message)) { setMfaToken(null); setMfaCode(""); }
    } else {
      setError(tr("E-mail ou mot de passe incorrect. Vérifiez vos informations."));
    }
    setLoading(false);
  }
  const [error, setError] = useState(GOOGLE_MESSAGES[urlParams.get("google")] || null);
  // Après Google, un compte protégé par la double authentification arrive avec son jeton dans le fragment
  const [mfaToken, setMfaToken] = useState(() => /^#mfa=([\w.-]+)$/.exec(window.location.hash)?.[1] || null);
  const [mfaCode, setMfaCode] = useState("");

  // Le message de retour et le jeton ne restent pas dans l'adresse : une actualisation repart d'une page propre
  useEffect(() => {
    const url = new URL(window.location.href);
    // Retour de Google réussi : la session est déjà ouverte, on joue la transition d'entrée puis on rejoint l'application
    if (url.searchParams.get("google") === "ok") {
      playLoginTransition({
        kind: "login",
        onError: () => setError(tr("Session expirée. Reconnectez-vous.")),
        run: async (update) => {
          const me = await checkUserAuth();
          if (!me) throw new Error("session");
          update({ name: String(me.first_name || me.full_name || "").trim().split(/\s+/)[0] });
          navigate(redirect, { replace: true });
          return undefined;
        },
      });
    }
    if (!url.searchParams.has("google") && !url.hash.startsWith("#mfa=")) return;
    url.searchParams.delete("google");
    if (url.hash.startsWith("#mfa=")) url.hash = "";
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  }, []);

  // Le voile de transition s'installe à l'instant du clic ; la connexion, la lecture de la session et la navigation
  // se font dessous (aucun rechargement de page). Erreur ou double authentification : le voile se retire aussitôt.
  function onSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const firstName = (u) => String(u?.first_name || u?.full_name || "").trim().split(/\s+/)[0];
    playLoginTransition({
      kind: "login",
      onError: showError,
      run: async (update) => {
        let user;
        if (mfaToken) {
          user = (await db.auth.loginMfa(mfaToken, mfaCode.trim()))?.user;
        } else {
          const result = await db.auth.loginViaEmailPassword(email, password);
          if (result.mfa_required) { setMfaToken(result.mfa_token); setLoading(false); return { cancel: true }; }
          user = result.user;
        }
        update({ name: firstName(user) });
        await checkUserAuth();
        navigate(redirect, { replace: true });
        return undefined;
      },
    });
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-[42%_58%]">
      {/* LEFT, formulaire */}
      <div className="flex flex-col items-center justify-center px-5 pt-24 pb-8 md:px-8 md:py-24 relative" style={{ background: "var(--bg-elevated)" }}>
        <BackLink />
        <div className="w-full max-w-md">
          <div className="flex justify-center mb-8 md:mb-12">
            <Logo size={28} to="/" />
          </div>

          <div className="text-center mb-8 md:mb-10">
            <div className="rv-eyebrow mb-4 md:mb-5">
              <span className="rv-eyebrow__seal"><ShieldCheck size={13} strokeWidth={2} aria-hidden />{" "}{tr("Accès sécurisé")}</span>
            </div>
            <h1 className="font-display text-[20px]" style={{ color: "var(--text-primary)", letterSpacing: "0.04em" }}>{tr("ACCÉDER À L'ESPACE DE CONTRÔLE")}</h1>
          </div>

          {welcome && (
            <div className="mb-6 p-4 font-body text-[13px]" style={{ background: "var(--emerald-bg)", color: "var(--emerald)", borderRadius: "var(--r-md)" }}>{tr("Votre compte a été créé. Connectez-vous pour accéder à votre espace.")}</div>
          )}

          <form onSubmit={onSubmit} className="space-y-5">
            {mfaToken ? (
              <div>
                <label className="label-tech block mb-2">{tr("CODE DE VÉRIFICATION (APPLICATION D'AUTHENTIFICATION)")}</label>
                <input required autoFocus inputMode="numeric" value={mfaCode} onChange={(e) => setMfaCode(e.target.value)} className="rv-input text-center" style={{ letterSpacing: "0.3em", fontSize: 18 }} placeholder="000000" autoComplete="one-time-code" />
                <p className="mt-2 font-body text-[12px]" style={{ color: "var(--text-muted)" }}>{tr("Saisissez le code à 6 chiffres affiché dans votre application, ou un code de secours.")}</p>
                <button type="button" className="mt-2 font-display text-[10px] uppercase tracking-[0.1em]" style={{ color: "var(--gold-dark)" }} onClick={() => { setMfaToken(null); setMfaCode(""); setError(null); }}>{tr("Changer de compte")}</button>
              </div>
            ) : (
              <>
            <div>
              <label htmlFor="login-email" className="label-tech block mb-2">{tr("ADRESSE E-MAIL")}</label>
              <input id="login-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="rv-input" autoComplete="email" />
            </div>
            <div>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 mb-2">
                <label htmlFor="login-password" className="label-tech">{tr("MOT DE PASSE")}</label>
                <div className="font-body text-[12px]" style={{ color: "var(--text-secondary)" }}>{tr("Mot de passe oublié ?")}{" "}
                  <Link to="/forgot-password" className="font-display uppercase tracking-[0.08em]" style={{ color: "var(--gold-dark)" }}>{tr("RÉINITIALISER")}</Link>
                </div>
              </div>
              <div className="relative">
                <input id="login-password" type={showPw ? "text" : "password"} required value={password} onChange={(e) => setPassword(e.target.value)} className="rv-input pe-11" autoComplete="current-password" />
                <button type="button" onClick={() => setShowPw(!showPw)} className="absolute end-3 top-1/2 -translate-y-1/2" style={{ color: "var(--text-muted)" }} aria-label={tr("Afficher le mot de passe")}>
                  {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

              </>
            )}

            {error && (
              <div className="p-3 font-body text-[12px]" style={{ color: "var(--crimson)", background: "var(--crimson-bg)", borderRadius: "var(--r-md)" }}>
                {error}
              </div>
            )}

            <button type="submit" className="btn-primary w-full inline-flex items-center justify-center gap-2" disabled={loading}>
              <span>{loading ? tr("VÉRIFICATION...") : tr("ACCÉDER À L'ESPACE DE CONTRÔLE")}</span>
              {!loading && <ArrowRight size={14} style={{ position: "relative", zIndex: 1 }} />}
            </button>
          </form>

          {!mfaToken && <GoogleButton redirect={redirect} className="mt-5" />}

          <div className="mt-8 flex flex-col gap-3 text-center font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>
            <div>{tr("Pas encore de compte ?")}{" "}
              <Link to="/register" className="font-display uppercase tracking-[0.08em]" style={{ color: "var(--gold-dark)" }}>{tr("CRÉER UN ACCÈS")}</Link>
            </div>
          </div>
        </div>
      </div>

      {/* RIGHT, visualisation */}
      <div className="hidden lg:flex relative items-center justify-center" style={{ background: "var(--bg-base)" }}>
        <div className="absolute inset-12">
          <NetworkTreeSVG />
        </div>
        <blockquote className="absolute bottom-12 start-12 end-12 font-body italic text-center" style={{ color: "var(--text-muted)", fontSize: 14, letterSpacing: "0.02em" }}>{tr("« Votre projet mérite une protection à la hauteur de son ambition. »")}<div className="mt-2 font-display not-italic text-[10px] uppercase tracking-[0.2em]">{tr(", REVONE")}</div>
        </blockquote>
      </div>
    </div>
  );
}