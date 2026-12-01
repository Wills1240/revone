import { db } from '@/api/client';

import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { safeReturnTo } from "@/lib/authReturnTo";

import Logo from "@/components/revone/Logo";
import NetworkTreeSVG from "@/components/revone/NetworkTreeSVG";
import { Eye, EyeOff, ArrowRight } from "lucide-react";

export default function Login() {
  const urlParams = new URLSearchParams(window.location.search);
  const prefillEmail = urlParams.get("email") || "";
  const welcome = urlParams.get("welcome");
  const redirect = safeReturnTo("/dashboard");

  const [email, setEmail] = useState(prefillEmail);
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [mfaToken, setMfaToken] = useState(null);
  const [mfaCode, setMfaCode] = useState("");

  async function onSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      if (mfaToken) {
        await db.auth.loginMfa(mfaToken, mfaCode.trim());
        window.location.href = redirect;
        return;
      }
      const result = await db.auth.loginViaEmailPassword(email, password);
      if (result.mfa_required) { setMfaToken(result.mfa_token); setLoading(false); return; }
      window.location.href = redirect;
    } catch (err) {
      if (err.code === "email_not_verified") {
        setError("E-mail non vérifié. Un nouveau code vient de vous être envoyé : terminez l'inscription pour l'activer.");
      } else if (err.status === 429 || err.status === 0) {
        setError(err.message);
      } else if (mfaToken) {
        setError(err.status === 401 && /expir/i.test(err.message) ? "Session expirée. Reconnectez-vous." : "Code invalide. Réessayez.");
        if (/expir/i.test(err.message)) { setMfaToken(null); setMfaCode(""); }
      } else {
        setError("E-mail ou mot de passe incorrect. Vérifiez vos informations.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-[42%_58%]">
      {/* LEFT — formulaire */}
      <div className="flex flex-col items-center justify-center px-5 py-8 md:px-8 md:py-12 relative" style={{ background: "var(--bg-elevated)" }}>
        <div className="w-full max-w-md">
          <div className="flex justify-center mb-8 md:mb-12">
            <Logo size={28} to="/" />
          </div>

          <div className="text-center mb-8 md:mb-10">
            <div className="font-display text-[10px] uppercase tracking-[0.2em] mb-3 md:mb-4" style={{ color: "var(--text-muted)" }}>
              ─────── ACCÈS SÉCURISÉ ───────
            </div>
            <h1 className="font-display text-[20px]" style={{ color: "var(--text-primary)", letterSpacing: "0.04em" }}>
              ACCÉDER À L'ESPACE DE CONTRÔLE
            </h1>
          </div>

          {welcome && (
            <div className="mb-6 p-4 font-body text-[13px]" style={{ background: "var(--emerald-bg)", color: "var(--emerald)", border: "1px solid var(--emerald)", borderRadius: 3 }}>
              ● Votre compte a été créé. Connectez-vous pour accéder à votre espace.
            </div>
          )}

          <form onSubmit={onSubmit} className="space-y-5">
            {mfaToken ? (
              <div>
                <label className="label-tech block mb-2">CODE DE VÉRIFICATION (APPLICATION D'AUTHENTIFICATION)</label>
                <input required autoFocus inputMode="numeric" value={mfaCode} onChange={(e) => setMfaCode(e.target.value)} className="rv-input text-center" style={{ letterSpacing: "0.3em", fontSize: 18 }} placeholder="000000" autoComplete="one-time-code" />
                <p className="mt-2 font-body text-[12px]" style={{ color: "var(--text-muted)" }}>Saisissez le code à 6 chiffres affiché dans votre application, ou un code de secours.</p>
                <button type="button" className="mt-2 font-display text-[10px] uppercase tracking-[0.1em]" style={{ color: "var(--gold-dark)" }} onClick={() => { setMfaToken(null); setMfaCode(""); setError(null); }}>← Changer de compte</button>
              </div>
            ) : (
              <>
            <div>
              <label className="label-tech block mb-2">ADRESSE E-MAIL</label>
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="rv-input" autoComplete="email" />
            </div>
            <div>
              <label className="label-tech block mb-2">MOT DE PASSE</label>
              <div className="relative">
                <input type={showPw ? "text" : "password"} required value={password} onChange={(e) => setPassword(e.target.value)} className="rv-input pr-11" autoComplete="current-password" />
                <button type="button" onClick={() => setShowPw(!showPw)} className="absolute right-3 top-1/2 -translate-y-1/2" style={{ color: "var(--text-muted)" }} aria-label="Afficher le mot de passe">
                  {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

              </>
            )}

            {error && (
              <div className="p-3 font-body text-[12px]" style={{ color: "var(--crimson)", background: "var(--crimson-bg)", borderRadius: 3 }}>
                ✕ {error}
              </div>
            )}

            <button type="submit" className="btn-primary w-full inline-flex items-center justify-center gap-2" disabled={loading}>
              <span>{loading ? "VÉRIFICATION..." : "ACCÉDER À L'ESPACE DE CONTRÔLE"}</span>
              {!loading && <ArrowRight size={14} style={{ position: "relative", zIndex: 1 }} />}
            </button>
          </form>

          <div className="mt-8 pt-6 flex flex-col gap-3 text-center font-body text-[13px]" style={{ borderTop: "1px solid var(--rv-border)", color: "var(--text-secondary)" }}>
            <div>
              Mot de passe oublié ?{" "}
              <Link to="/forgot-password" className="font-display uppercase tracking-[0.08em]" style={{ color: "var(--gold-dark)" }}>RÉINITIALISER</Link>
            </div>
            <div>
              Pas encore de compte ?{" "}
              <Link to="/register" className="font-display uppercase tracking-[0.08em]" style={{ color: "var(--gold-dark)" }}>CRÉER UN ACCÈS</Link>
            </div>
          </div>

          <div className="mt-8 text-center">
            <Link to="/" className="font-display text-[10px] uppercase tracking-[0.15em]" style={{ color: "var(--text-muted)" }}>← Retour à l'accueil</Link>
          </div>
        </div>
      </div>

      {/* RIGHT — visualisation */}
      <div className="hidden lg:flex relative items-center justify-center" style={{ background: "var(--bg-base)" }}>
        <div className="absolute inset-12">
          <NetworkTreeSVG />
        </div>
        <blockquote className="absolute bottom-12 left-12 right-12 font-body italic text-center" style={{ color: "var(--text-muted)", fontSize: 14, letterSpacing: "0.02em" }}>
          « Votre projet mérite une protection à la hauteur de son ambition. »
          <div className="mt-2 font-display not-italic text-[10px] uppercase tracking-[0.2em]">— REVONE◈</div>
        </blockquote>
      </div>
    </div>
  );
}