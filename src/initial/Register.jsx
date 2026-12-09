import { db } from '@/api/client';
import { safeReturnTo } from '@/lib/authReturnTo';

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import Logo from "@/initial/Logo";
import BackLink from "@/initial/BackLink";
import StepSlide from "@/initial/StepSlide";
import { StepIndicator, StepCompte, StepSecurite, StepProfil, StepContexte, StepConfirmation } from "@/initial/RegisterSteps";
import NetworkTreeSVG from "@/initial/NetworkTreeSVG";
import { ArrowRight, ArrowLeft } from "lucide-react";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { tr } from "@/i18n";

// ─── Étapes ──────────────────────────────────────────────────────────────────
const STEPS = ["COMPTE", "SÉCURITÉ", "PROFIL", "CONTEXTE", "CONFIRMATION"];
// Avec Google, l'identité est déjà vérifiée : ni mot de passe ni code de confirmation
const GOOGLE_STEPS = STEPS.filter((s) => s !== "SÉCURITÉ");

function pwStrength(pw) {
  let s = 0;
  if (pw.length >= 8) s++;
  if (/[A-Z]/.test(pw)) s++;
  if (/\d/.test(pw)) s++;
  if (/[^A-Za-z0-9]/.test(pw)) s++;
  return s;
}

// ─── Page principale ──────────────────────────────────────────────────────────
export default function Register() {
  const [step, setStep] = useState(1);
  const [registering, setRegistering] = useState(false);
  const [registerError, setRegisterError] = useState(null);

  // Inscription commencée avec Google
  const fromGoogle = new URLSearchParams(window.location.search).get("google") === "1";
  const [google, setGoogle] = useState(null);
  const [googleExpired, setGoogleExpired] = useState(false);
  const steps = fromGoogle && !googleExpired ? GOOGLE_STEPS : STEPS;
  const total = steps.length;
  const current = steps[step - 1];

  // ─── Phase OTP (après création du compte) ───────────────────────────────────
  const [showOtp, setShowOtp] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [otpError, setOtpError] = useState(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  // ─── Données du formulaire (persistées pendant toute la navigation) ──────────
  const [data, setData] = useState({
    first_name: "", last_name: "", email: "", company: "",
    password: "", password_confirm: "",
    role: "", role_other: "",
    sector: "", sector_other: "",
    company_size: "",
    country: "", country_other: "",
    use_cases: [],
    main_problem: "",
    sharing_frequency: "",
    acquisition_source: "",
    acquisition_referrer: "",
    previously_used_tools: "",
    accepts_marketing: false,
    accepts_terms: false,
    accepts_privacy: false,
  });

  const set = (k, v) => setData((d) => ({ ...d, [k]: v }));

  useEffect(() => {
    if (!fromGoogle) return undefined;
    let alive = true;
    db.auth.googlePending().then((p) => {
      if (!alive) return;
      if (!p) { setGoogleExpired(true); return; }
      setGoogle(p);
      setData((d) => ({ ...d, email: p.email, first_name: d.first_name || p.first_name, last_name: d.last_name || p.last_name }));
    }).catch(() => { if (alive) setGoogleExpired(true); });
    return () => { alive = false; };
  }, [fromGoogle]);

  // ─── Validations par étape ────────────────────────────────────────────────
  const emailValid = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(data.email);
  const canNext1 = data.first_name.trim() && data.last_name.trim() && emailValid;

  const s = pwStrength(data.password);
  const pwMatch = data.password === data.password_confirm && data.password.length >= 8;
  const canNext2 = s >= 3 && pwMatch;

  const roleFinal = data.role === "Autre" ? data.role_other.trim() : data.role;
  const sectorFinal = data.sector === "Autre" ? data.sector_other.trim() : data.sector;
  const countryFinal = data.country === "Autre" ? data.country_other.trim() : data.country;
  const canNext3 = !!roleFinal && !!sectorFinal && !!countryFinal;

  const canNext4 = data.use_cases.length > 0 && !!data.main_problem && !!data.sharing_frequency && !!data.acquisition_source;
  const canSubmit = data.accepts_terms && data.accepts_privacy;

  // ─── Navigation ───────────────────────────────────────────────────────────
  const canGoNext = { COMPTE: canNext1, "SÉCURITÉ": canNext2, PROFIL: canNext3, CONTEXTE: canNext4, CONFIRMATION: canSubmit }[current];
  const goNext = () => { if (step < total) setStep(step + 1); };
  const goBack = () => { if (step > 1) setStep(step - 1); };

  // ─── Soumission du formulaire — création du compte ────────────────────────
  async function handleRegister() {
    setRegistering(true);
    setRegisterError(null);
    try {
      const identity = { first_name: data.first_name.trim(), last_name: data.last_name.trim() };
      const profile = {
        company: data.company.trim(), role: roleFinal, sector: sectorFinal, company_size: data.company_size, country: countryFinal,
        use_cases: data.use_cases, main_problem: data.main_problem, sharing_frequency: data.sharing_frequency,
        acquisition_source: data.acquisition_source, acquisition_referrer: data.acquisition_referrer,
        previously_used_tools: data.previously_used_tools, accepts_marketing: data.accepts_marketing,
      };
      if (google) {
        await db.auth.googleComplete({ ...identity, profile, accept_terms: data.accepts_terms && data.accepts_privacy });
        window.location.href = "/dashboard";
        return;
      }
      await db.auth.register({ email: data.email.trim().toLowerCase(), password: data.password, ...identity, profile });
      // Succès : passer à la vérification OTP
      setShowOtp(true);
      startResendCooldown();
    } catch (err) {
      const msg = err?.message ?? "";
      if (msg.toLowerCase().includes("already") || msg.toLowerCase().includes("exist") || msg.toLowerCase().includes("existe")) {
        setRegisterError(
          "Un compte avec cet e-mail existe déjà. " +
          "Essayez de vous connecter ou de réinitialiser votre mot de passe."
        );
      } else {
        setRegisterError(msg || tr("Une erreur inattendue est survenue. Veuillez réessayer."));
      }
    } finally {
      setRegistering(false);
    }
  }

  // ─── Vérification OTP ────────────────────────────────────────────────────
  async function handleVerify() {
    setVerifying(true);
    setOtpError(null);
    try {
      const result = await db.auth.verifyOtp({ email: data.email.trim().toLowerCase(), otpCode });
      // Le navigateur reçoit la session dans un cookie : la réponse contient le compte, pas de jeton
      if (!result?.user) throw new Error(tr("Vérification impossible."));
      window.location.href = safeReturnTo("/dashboard");
    } catch (err) {
      setOtpError(err?.message ?? tr("Code invalide. Vérifiez votre e-mail et réessayez."));
    } finally {
      setVerifying(false);
    }
  }

  // ─── Renvoi du code ───────────────────────────────────────────────────────
  async function handleResend() {
    setOtpError(null);
    try {
      await db.auth.resendOtp(data.email.trim().toLowerCase());
      setOtpCode("");
      startResendCooldown();
    } catch (err) {
      setOtpError(tr("Impossible de renvoyer le code. Réessayez dans quelques instants."));
    }
  }

  function startResendCooldown(sec = 60) {
    setResendCooldown(sec);
    const interval = setInterval(() => {
      setResendCooldown((c) => {
        if (c <= 1) { clearInterval(interval); return 0; }
        return c - 1;
      });
    }, 1000);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // ÉCRAN OTP
  // ─────────────────────────────────────────────────────────────────────────
  if (showOtp) {
    return (
      <div className="relative min-h-screen flex items-center justify-center px-6 py-24" style={{ background: "var(--bg-base)" }}>
        <BackLink gutter="px-6" />
        <div className="w-full max-w-md">
          <div className="flex justify-center mb-10"><Logo size={26} to="/" /></div>

          <div className="p-8" style={{ background: "var(--bg-elevated)", boxShadow: "var(--shadow-card)", borderRadius: "var(--r-lg)" }}>
            {/* Badge securité */}
            <div className="flex justify-center mb-6">
              <span className="inline-flex items-center gap-2 px-4 py-1.5 font-display text-[10px] uppercase tracking-[0.2em]"
                style={{ background: "var(--gold-subtle)", color: "var(--gold-dark)", borderRadius: "var(--r-xs)" }}>{tr("◈ VÉRIFICATION D'IDENTITÉ")}</span>
            </div>

            <h1 className="text-center font-display text-[22px] mb-1" style={{ color: "var(--text-primary)" }}>{tr("CODE DE CONFIRMATION")}</h1>
            <p className="text-center font-body text-[13px] mb-1" style={{ color: "var(--text-secondary)" }}>{tr("Un code à 6 chiffres a été envoyé à")}</p>
            <p className="text-center font-display text-[14px] mb-8" style={{ color: "var(--gold-dark)" }}>
              {data.email}
            </p>

            {/* Saisie OTP */}
            <div className="flex justify-center mb-6">
              <InputOTP
                maxLength={6}
                value={otpCode}
                onChange={setOtpCode}
                autoFocus
              >
                <InputOTPGroup>
                  <InputOTPSlot index={0} />
                  <InputOTPSlot index={1} />
                  <InputOTPSlot index={2} />
                  <InputOTPSlot index={3} />
                  <InputOTPSlot index={4} />
                  <InputOTPSlot index={5} />
                </InputOTPGroup>
              </InputOTP>
            </div>

            {otpError && (
              <div className="mb-4 p-3 font-body text-[12px]" style={{ color: "var(--crimson)", background: "var(--crimson-bg)", borderRadius: "var(--r-md)" }}>
                ✕ {otpError}
              </div>
            )}

            <button
              onClick={handleVerify}
              disabled={verifying || otpCode.length < 6}
              className="btn-primary w-full inline-flex items-center justify-center gap-2 mb-4"
            >
              <span>{verifying ? tr("VÉRIFICATION EN COURS…") : tr("CONFIRMER MON INSCRIPTION ◈")}</span>
            </button>

            {/* Renvoi du code */}
            <div className="text-center font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>{tr("Code non reçu ?")}{" "}
              {resendCooldown > 0 ? (
                <span style={{ color: "var(--text-muted)" }}>{tr("Renvoyer dans")}{" "}{resendCooldown}{tr("s")}</span>
              ) : (
                <button onClick={handleResend} className="font-display uppercase tracking-[0.08em]" style={{ color: "var(--gold-dark)" }}>{tr("RENVOYER LE CODE")}</button>
              )}
            </div>

            {/* Note explicative */}
            <div className="mt-6 p-4" style={{ background: "var(--bg-base)", borderRadius: "var(--r-md)" }}>
              <p className="font-display text-[10px] uppercase tracking-[0.15em] mb-2" style={{ color: "var(--text-muted)" }}>{tr("◈ COMMENT ÇA MARCHE")}</p>
              <ol className="space-y-1 font-body text-[12px]" style={{ color: "var(--text-secondary)" }}>
                <li>{tr("1. Ouvrez votre boîte e-mail")}</li>
                <li>{tr("2. Copiez le code à 6 chiffres reçu de Revone")}</li>
                <li>{tr("3. Collez-le dans les cases ci-dessus")}</li>
                <li>{tr("4. Cliquez sur « Confirmer »")}</li>
              </ol>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────
  // FORMULAIRE EN ÉTAPES
  // ─────────────────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen grid lg:grid-cols-[44%_56%]">
      {/* GAUCHE */}
      <div className="relative flex flex-col items-center justify-start px-5 pt-24 pb-8 md:px-8 md:pb-12 overflow-y-auto" style={{ background: "var(--bg-elevated)" }}>
        <BackLink width="max-w-lg" />
        <div className="w-full max-w-lg">
          <div className="flex justify-center mb-6 md:mb-8"><Logo size={26} to="/" /></div>
          {/* Indicateur d'étapes cliquable */}
          <StepIndicator step={step} total={total} labels={steps} onStepClick={(n) => { if (n < step) setStep(n); }} />

          {/* Contenu de l'étape */}
          <StepSlide step={step} total={total} className="mt-7" render={(n) => {
            const name = steps[n - 1];
            if (name === "COMPTE") return <StepCompte data={data} set={set} emailValid={emailValid} google={google} googleExpired={googleExpired} />;
            if (name === "SÉCURITÉ") return <StepSecurite data={data} set={set} s={s} pwMatch={pwMatch} />;
            if (name === "PROFIL") return <StepProfil data={data} set={set} />;
            if (name === "CONTEXTE") return <StepContexte data={data} set={set} />;
            return <StepConfirmation data={data} set={set} loading={registering} error={registerError} onSubmit={handleRegister} />;
          }} />

          {/* Boutons de navigation (sauf étape 5 qui a son propre bouton) */}
          {step < total && (
            <div className="flex justify-between mt-8 pt-6" style={{ borderTop: "1px solid var(--rv-border)" }}>
              {step > 1 ? (
                <button className="btn-secondary inline-flex items-center gap-2" onClick={goBack}>
                  <ArrowLeft size={14} />{" "}{tr("RETOUR")}</button>
              ) : (
                <Link to="/login" className="btn-secondary inline-flex items-center gap-2">
                  <ArrowLeft size={14} />{" "}{tr("J'AI DÉJÀ UN COMPTE")}</Link>
              )}
              <button
                className="btn-primary inline-flex items-center gap-2"
                disabled={!canGoNext}
                onClick={goNext}
              >
                <span>{tr("CONTINUER")}</span>
                <ArrowRight size={14} style={{ position: "relative", zIndex: 1 }} />
              </button>
            </div>
          )}

          {/* Bouton retour pour l'étape 5 */}
          {step === total && (
            <div className="mt-4">
              <button className="btn-secondary w-full inline-flex items-center justify-center gap-2" onClick={goBack}>
                <ArrowLeft size={14} />{" "}{tr("MODIFIER MES INFORMATIONS")}</button>
            </div>
          )}
        </div>
      </div>

      {/* DROITE */}
      <div className="hidden lg:flex relative items-center justify-center" style={{ background: "var(--bg-base)" }}>
        <div className="absolute inset-12"><NetworkTreeSVG /></div>
        <blockquote className="absolute bottom-12 start-12 end-12 text-center font-body italic" style={{ color: "var(--text-muted)", fontSize: 14 }}>{tr("« Votre projet mérite une protection à la hauteur de son ambition. »")}<div className="mt-2 font-display not-italic text-[10px] uppercase tracking-[0.2em]">{tr("— REVONE◈")}</div>
        </blockquote>
      </div>
    </div>
  );
}
