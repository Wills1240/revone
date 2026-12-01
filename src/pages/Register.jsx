import { db } from '@/api/client';
import { safeReturnTo } from '@/lib/authReturnTo';

import { useState } from "react";
import { Link } from "react-router-dom";

import Logo from "@/components/revone/Logo";
import NetworkTreeSVG from "@/components/revone/NetworkTreeSVG";
import CustomSelect from "@/components/revone/CustomSelect";
import { Eye, EyeOff, ArrowRight, ArrowLeft, Check, Circle } from "lucide-react";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";

// ─── Étapes ──────────────────────────────────────────────────────────────────
const STEPS = ["COMPTE", "SÉCURITÉ", "PROFIL", "CONTEXTE", "CONFIRMATION"];
const TOTAL = STEPS.length;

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
  const canGoNext = [null, canNext1, canNext2, canNext3, canNext4, canSubmit][step];
  const goNext = () => { if (step < TOTAL) setStep(step + 1); };
  const goBack = () => { if (step > 1) setStep(step - 1); };

  // ─── Soumission du formulaire — création du compte ────────────────────────
  async function handleRegister() {
    setRegistering(true);
    setRegisterError(null);
    try {
      await db.auth.register({
        email: data.email.trim().toLowerCase(),
        password: data.password,
        first_name: data.first_name.trim(),
        last_name: data.last_name.trim(),
        profile: {
          company: data.company.trim(), role: roleFinal, sector: sectorFinal, company_size: data.company_size, country: countryFinal,
          use_cases: data.use_cases, main_problem: data.main_problem, sharing_frequency: data.sharing_frequency,
          acquisition_source: data.acquisition_source, acquisition_referrer: data.acquisition_referrer,
          previously_used_tools: data.previously_used_tools, accepts_marketing: data.accepts_marketing,
        },
      });
      // Succès → passer à la vérification OTP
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
        setRegisterError(msg || "Une erreur inattendue est survenue. Veuillez réessayer.");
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
      if (!result?.access_token) throw new Error("Vérification impossible.");
      window.location.href = safeReturnTo("/dashboard");
    } catch (err) {
      setOtpError(err?.message ?? "Code invalide. Vérifiez votre e-mail et réessayez.");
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
      setOtpError("Impossible de renvoyer le code. Réessayez dans quelques instants.");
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
      <div className="min-h-screen flex items-center justify-center px-6" style={{ background: "var(--bg-base)" }}>
        <div className="w-full max-w-md">
          <div className="flex justify-center mb-10"><Logo size={26} to="/" /></div>

          <div className="p-8" style={{ background: "var(--bg-elevated)", border: "2px solid var(--border-strong)", borderRadius: 4 }}>
            {/* Badge securité */}
            <div className="flex justify-center mb-6">
              <span className="inline-flex items-center gap-2 px-4 py-1.5 font-display text-[10px] uppercase tracking-[0.2em]"
                style={{ background: "var(--gold-subtle)", color: "var(--gold-dark)", border: "1px solid var(--border-strong)", borderRadius: 2 }}>
                ◈ VÉRIFICATION D'IDENTITÉ
              </span>
            </div>

            <h1 className="text-center font-display text-[22px] mb-1" style={{ color: "var(--text-primary)" }}>
              CODE DE CONFIRMATION
            </h1>
            <p className="text-center font-body text-[13px] mb-1" style={{ color: "var(--text-secondary)" }}>
              Un code à 6 chiffres a été envoyé à
            </p>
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
              <div className="mb-4 p-3 font-body text-[12px]" style={{ color: "var(--crimson)", background: "var(--crimson-bg)", borderRadius: 3 }}>
                ✕ {otpError}
              </div>
            )}

            <button
              onClick={handleVerify}
              disabled={verifying || otpCode.length < 6}
              className="btn-primary w-full inline-flex items-center justify-center gap-2 mb-4"
            >
              <span>{verifying ? "VÉRIFICATION EN COURS…" : "CONFIRMER MON INSCRIPTION ◈"}</span>
            </button>

            {/* Renvoi du code */}
            <div className="text-center font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>
              Code non reçu ?{" "}
              {resendCooldown > 0 ? (
                <span style={{ color: "var(--text-muted)" }}>Renvoyer dans {resendCooldown}s</span>
              ) : (
                <button onClick={handleResend} className="font-display uppercase tracking-[0.08em]" style={{ color: "var(--gold-dark)" }}>
                  RENVOYER LE CODE
                </button>
              )}
            </div>

            {/* Note explicative */}
            <div className="mt-6 p-4" style={{ background: "var(--bg-base)", border: "1px dashed var(--rv-border)", borderRadius: 3 }}>
              <p className="font-display text-[10px] uppercase tracking-[0.15em] mb-2" style={{ color: "var(--text-muted)" }}>◈ COMMENT ÇA MARCHE</p>
              <ol className="space-y-1 font-body text-[12px]" style={{ color: "var(--text-secondary)" }}>
                <li>1. Ouvrez votre boîte e-mail</li>
                <li>2. Copiez le code à 6 chiffres reçu de Revone</li>
                <li>3. Collez-le dans les cases ci-dessus</li>
                <li>4. Cliquez sur « Confirmer »</li>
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
      <div className="flex flex-col items-center justify-center px-5 py-8 md:px-8 md:py-12 overflow-y-auto" style={{ background: "var(--bg-elevated)" }}>
        <div className="w-full max-w-lg">
          <div className="flex justify-center mb-6 md:mb-8"><Logo size={26} to="/" /></div>

          {/* Indicateur d'étapes cliquable */}
          <StepIndicator step={step} total={TOTAL} labels={STEPS} onStepClick={(n) => { if (n < step) setStep(n); }} />

          {/* Contenu de l'étape */}
          <div key={step} className="animate-fade-in mt-8">
            {step === 1 && <StepCompte data={data} set={set} emailValid={emailValid} />}
            {step === 2 && <StepSecurite data={data} set={set} s={s} pwMatch={pwMatch} />}
            {step === 3 && <StepProfil data={data} set={set} />}
            {step === 4 && <StepContexte data={data} set={set} />}
            {step === 5 && (
              <StepConfirmation
                data={data} set={set}
                loading={registering} error={registerError}
                onSubmit={handleRegister}
              />
            )}
          </div>

          {/* Boutons de navigation (sauf étape 5 qui a son propre bouton) */}
          {step < 5 && (
            <div className="flex justify-between mt-8 pt-6" style={{ borderTop: "1px solid var(--rv-border)" }}>
              {step > 1 ? (
                <button className="btn-secondary inline-flex items-center gap-2" onClick={goBack}>
                  <ArrowLeft size={14} /> RETOUR
                </button>
              ) : (
                <Link to="/login" className="btn-secondary inline-flex items-center gap-2">
                  <ArrowLeft size={14} /> J'AI DÉJÀ UN COMPTE
                </Link>
              )}
              <button
                className="btn-primary inline-flex items-center gap-2"
                disabled={!canGoNext}
                onClick={goNext}
              >
                <span>CONTINUER</span>
                <ArrowRight size={14} style={{ position: "relative", zIndex: 1 }} />
              </button>
            </div>
          )}

          {/* Bouton retour pour l'étape 5 */}
          {step === 5 && (
            <div className="mt-4">
              <button className="btn-secondary w-full inline-flex items-center justify-center gap-2" onClick={goBack}>
                <ArrowLeft size={14} /> MODIFIER MES INFORMATIONS
              </button>
            </div>
          )}
        </div>
      </div>

      {/* DROITE */}
      <div className="hidden lg:flex relative items-center justify-center" style={{ background: "var(--bg-base)" }}>
        <div className="absolute inset-12"><NetworkTreeSVG /></div>
        <blockquote className="absolute bottom-12 left-12 right-12 text-center font-body italic" style={{ color: "var(--text-muted)", fontSize: 14 }}>
          « Votre projet mérite une protection à la hauteur de son ambition. »
          <div className="mt-2 font-display not-italic text-[10px] uppercase tracking-[0.2em]">— REVONE◈</div>
        </blockquote>
      </div>
    </div>
  );
}

// ─── Indicateur d'étapes ──────────────────────────────────────────────────────
function StepIndicator({ step, total, labels, onStepClick }) {
  return (
    <div>
      {/* Mobile: current step label */}
      <div className="md:hidden text-center mb-3 font-display text-[11px] uppercase tracking-[0.15em]" style={{ color: "var(--gold-dark)" }}>
        ÉTAPE {step}/{total} — {labels[step - 1]}
      </div>
      <div className="flex items-center justify-between">
        {labels.map((label, i) => {
          const n = i + 1;
          const done = n < step;
          const active = n === step;
          const clickable = n < step;
          return (
            <div key={label} className="flex-1 flex items-center">
              <div className="flex flex-col items-center flex-1">
                <button
                  type="button"
                  onClick={() => clickable && onStepClick(n)}
                  title={clickable ? `Retour à l'étape ${n}` : undefined}
                  style={{
                    width: 20, height: 20, borderRadius: 10,
                    background: done || active ? "var(--gold)" : "transparent",
                    border: done || active ? "none" : "1px solid var(--border-input)",
                    cursor: clickable ? "pointer" : "default",
                    transition: "all 0.25s",
                    boxShadow: active ? "0 0 0 4px rgba(201,168,76,0.25)" : "none",
                    display: "flex", alignItems: "center", justifyContent: "center",
                  }}
                >
                  {done && <Check size={11} color="white" />}
                </button>
                <span className="hidden md:block mt-2 font-display text-[9px] uppercase tracking-[0.12em] text-center"
                  style={{ color: active || done ? "var(--text-primary)" : "var(--text-muted)" }}>
                  {label}
                </span>
              </div>
              {i < labels.length - 1 && (
                <div style={{ height: 1, flex: 1, background: done ? "var(--gold)" : "var(--rv-border)", marginTop: -20, transition: "background 0.3s" }} />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Étape 1 — Compte ─────────────────────────────────────────────────────────
function StepCompte({ data, set, emailValid }) {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-[20px]" style={{ color: "var(--text-primary)" }}>CRÉER VOTRE ACCÈS</h2>
        <p className="mt-1 font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>Rejoignez les entrepreneurs qui protègent leurs projets.</p>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Field label="PRÉNOM *" value={data.first_name} onChange={(v) => set("first_name", v)} />
        <Field label="NOM *" value={data.last_name} onChange={(v) => set("last_name", v)} />
      </div>
      <Field
        label="ADRESSE E-MAIL PROFESSIONNELLE *"
        type="email"
        value={data.email}
        onChange={(v) => set("email", v)}
        valid={emailValid}
        invalid={data.email.length > 5 && !emailValid}
      />
      <Field label="ENTREPRISE / ORGANISATION (optionnel)" value={data.company} onChange={(v) => set("company", v)} />
    </div>
  );
}

// ─── Étape 2 — Sécurité ───────────────────────────────────────────────────────
function StepSecurite({ data, set, s, pwMatch }) {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-[20px]" style={{ color: "var(--text-primary)" }}>SÉCURISER VOTRE ACCÈS</h2>
        <p className="mt-1 font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>Choisissez un mot de passe fort pour protéger votre espace.</p>
      </div>
      <PasswordField label="MOT DE PASSE *" value={data.password} onChange={(v) => set("password", v)} />
      {data.password && (
        <div>
          <div className="flex items-center gap-3">
            <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: "var(--bg-surface)" }}>
              <div style={{ width: `${(s / 4) * 100}%`, height: "100%", background: s <= 1 ? "var(--crimson)" : s === 2 ? "var(--amber)" : "var(--emerald)", transition: "width 0.3s" }} />
            </div>
            <span className="font-display text-[10px] uppercase tracking-[0.1em]" style={{ color: s <= 1 ? "var(--crimson)" : s === 2 ? "var(--amber)" : "var(--emerald)" }}>
              {s <= 1 ? "FAIBLE" : s === 2 ? "MOYEN" : "FORT"}
            </span>
          </div>
          <ul className="mt-3 space-y-1.5">
            <Criterion ok={data.password.length >= 8} label="Au moins 8 caractères" />
            <Criterion ok={/[A-Z]/.test(data.password)} label="Une lettre majuscule" />
            <Criterion ok={/\d/.test(data.password)} label="Un chiffre" />
            <Criterion ok={/[^A-Za-z0-9]/.test(data.password)} label="Un caractère spécial" />
          </ul>
        </div>
      )}
      <PasswordField
        label="CONFIRMER LE MOT DE PASSE *"
        value={data.password_confirm}
        onChange={(v) => set("password_confirm", v)}
        valid={!!data.password_confirm && pwMatch}
        invalid={!!data.password_confirm && !pwMatch}
      />
      {data.password_confirm && !pwMatch && (
        <p className="font-body text-[12px]" style={{ color: "var(--crimson)" }}>✕ Les mots de passe ne correspondent pas.</p>
      )}
    </div>
  );
}

// ─── Étape 3 — Profil ─────────────────────────────────────────────────────────
function StepProfil({ data, set }) {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-[20px]" style={{ color: "var(--text-primary)" }}>VOTRE PROFIL</h2>
        <p className="mt-1 font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>Quelques informations pour personnaliser votre espace.</p>
      </div>
      <CustomSelect label="VOTRE RÔLE *" value={data.role} onChange={(v) => set("role", v)}
        options={["Fondateur / CEO", "Avocat / Juriste", "Consultant", "Directeur Commercial", "Investisseur", "Designer / Créatif", "Architecte / Ingénieur", "Médecin / Santé", "Autre"]} />
      {data.role === "Autre" && <Field label="PRÉCISEZ VOTRE RÔLE *" value={data.role_other} onChange={(v) => set("role_other", v)} />}
      <CustomSelect label="SECTEUR D'ACTIVITÉ *" value={data.sector} onChange={(v) => set("sector", v)}
        options={["Technologie / Startups", "Juridique", "Conseil", "Finance / Investissement", "Architecture / BTP", "Santé", "Éducation", "Industrie", "Autre"]} />
      {data.sector === "Autre" && <Field label="PRÉCISEZ VOTRE SECTEUR *" value={data.sector_other} onChange={(v) => set("sector_other", v)} />}
      <CustomSelect label="TAILLE D'ENTREPRISE" value={data.company_size} onChange={(v) => set("company_size", v)}
        options={["Indépendant", "2-10 personnes", "11-50 personnes", "51-200 personnes", "200+"]} />
      <CustomSelect label="PAYS *" value={data.country} onChange={(v) => set("country", v)}
        options={["Côte d'Ivoire", "Sénégal", "France", "Belgique", "Canada", "Maroc", "Tunisie", "Suisse", "Cameroun", "Autre"]} />
      {data.country === "Autre" && <Field label="PRÉCISEZ VOTRE PAYS *" value={data.country_other} onChange={(v) => set("country_other", v)} />}
    </div>
  );
}

// ─── Étape 4 — Contexte ───────────────────────────────────────────────────────
const USE_CASES = ["Lever des fonds", "Partager des NDA", "Protéger un prototype", "Échanger avec clients", "Documents juridiques", "Recherche & innovation"];

function StepContexte({ data, set }) {
  const toggle = (u) => {
    if (data.use_cases.includes(u)) set("use_cases", data.use_cases.filter((x) => x !== u));
    else set("use_cases", [...data.use_cases, u]);
  };
  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-[20px]" style={{ color: "var(--text-primary)" }}>CONTEXTE D'USAGE</h2>
        <p className="mt-1 font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>Pour adapter Revone à vos besoins réels.</p>
      </div>
      <div>
        <div className="label-tech mb-2">CAS D'USAGE PRINCIPAUX * (plusieurs choix)</div>
        <div className="grid grid-cols-2 gap-2">
          {USE_CASES.map((u) => {
            const checked = data.use_cases.includes(u);
            return (
              <label key={u} className="flex items-center gap-2 px-3 py-2 cursor-pointer font-body text-[13px]"
                style={{ background: checked ? "var(--gold-subtle)" : "var(--bg-input)", border: `1px solid ${checked ? "var(--border-strong)" : "var(--border-input)"}`, borderRadius: 3, color: "var(--text-primary)" }}>
                <input type="checkbox" className="sr-only" checked={checked} onChange={() => toggle(u)} />
                <span className="inline-flex items-center justify-center flex-shrink-0"
                  style={{ width: 14, height: 14, background: checked ? "var(--gold)" : "transparent", border: checked ? "none" : "1px solid var(--border-input)", borderRadius: 2 }}>
                  {checked && <Check size={10} color="white" />}
                </span>
                {u}
              </label>
            );
          })}
        </div>
      </div>
      <CustomSelect label="PROBLÈME PRINCIPAL *" value={data.main_problem} onChange={(v) => set("main_problem", v)}
        options={["Mes fichiers fuient après envoi", "Je ne sais pas qui lit mes documents", "Je cherche des preuves légales en cas de fuite", "Je découvre Revone par curiosité"]} />
      <CustomSelect label="FRÉQUENCE DE PARTAGE *" value={data.sharing_frequency} onChange={(v) => set("sharing_frequency", v)}
        options={["Quotidiennement", "Plusieurs fois par semaine", "Plusieurs fois par mois", "Occasionnellement"]} />
      <CustomSelect label="COMMENT NOUS AVEZ-VOUS CONNU ? *" value={data.acquisition_source} onChange={(v) => set("acquisition_source", v)}
        options={["Recommandation d'un ami / collègue", "LinkedIn", "Twitter / X", "Instagram", "Google (recherche)", "YouTube", "Article de blog / presse", "Événement / salon", "Newsletter", "Podcast", "Autre"]} />
      {data.acquisition_source === "Recommandation d'un ami / collègue" && (
        <Field label="PAR QUI ? (optionnel)" value={data.acquisition_referrer} onChange={(v) => set("acquisition_referrer", v)} />
      )}
      <Field label="OUTILS DÉJÀ UTILISÉS (optionnel)" value={data.previously_used_tools} onChange={(v) => set("previously_used_tools", v)} />
    </div>
  );
}

// ─── Étape 5 — Confirmation + soumission ──────────────────────────────────────
function StepConfirmation({ data, set, loading, error, onSubmit }) {
  const roleFinal = data.role === "Autre" ? data.role_other : data.role;
  const sectorFinal = data.sector === "Autre" ? data.sector_other : data.sector;
  const countryFinal = data.country === "Autre" ? data.country_other : data.country;

  const recap = [
    ["Nom complet", `${data.first_name} ${data.last_name}`],
    ["E-mail", data.email],
    data.company && ["Entreprise", data.company],
    ["Rôle", roleFinal],
    ["Secteur", sectorFinal],
    ["Pays", countryFinal],
    ["Plan", "STARTER — Gratuit"],
  ].filter(Boolean);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-[20px]" style={{ color: "var(--text-primary)" }}>RÉCAPITULATIF</h2>
        <p className="mt-1 font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>Vérifiez vos informations avant de créer votre espace.</p>
      </div>

      {/* Récapitulatif */}
      <div className="p-4" style={{ background: "var(--bg-base)", border: "1px solid var(--rv-border)", borderRadius: 4 }}>
        {recap.map(([l, v]) => (
          <div key={l} className="flex justify-between py-2 font-display text-[12px]" style={{ borderBottom: "1px dashed var(--border-subtle)" }}>
            <span style={{ color: "var(--text-muted)" }}>{l}</span>
            <span style={{ color: "var(--text-primary)" }}>{v}</span>
          </div>
        ))}
      </div>

      {/* Checkboxes légales */}
      <div className="space-y-3 font-body text-[13px]" style={{ color: "var(--text-primary)" }}>
        <Check2 checked={data.accepts_terms} onChange={(v) => set("accepts_terms", v)}>
          J'accepte les <a className="underline" href="/cgu" target="_blank" rel="noreferrer" style={{ color: "var(--gold-dark)" }}>Conditions Générales d'Utilisation</a> *
        </Check2>
        <Check2 checked={data.accepts_privacy} onChange={(v) => set("accepts_privacy", v)}>
          J'accepte la <a className="underline" href="/privacy" target="_blank" rel="noreferrer" style={{ color: "var(--gold-dark)" }}>Politique de Confidentialité</a> *
        </Check2>
        <Check2 checked={data.accepts_marketing} onChange={(v) => set("accepts_marketing", v)}>
          J'accepte de recevoir des communications Revone (optionnel)
        </Check2>
      </div>

      {/* Erreur */}
      {error && (
        <div className="p-4 font-body text-[13px]" style={{ color: "var(--crimson)", background: "var(--crimson-bg)", border: "1px solid var(--crimson)", borderRadius: 3 }}>
          ✕ {error}
          {error.includes("existe déjà") && (
            <div className="mt-2">
              <Link to="/login" className="font-display text-[11px] uppercase tracking-[0.1em] underline" style={{ color: "var(--crimson)" }}>
                → Se connecter avec cet e-mail
              </Link>
              {" · "}
              <Link to="/forgot-password" className="font-display text-[11px] uppercase tracking-[0.1em] underline" style={{ color: "var(--crimson)" }}>
                → Mot de passe oublié
              </Link>
            </div>
          )}
        </div>
      )}

      {/* Bouton de soumission */}
      <button
        className="btn-primary w-full inline-flex items-center justify-center gap-2"
        disabled={!data.accepts_terms || !data.accepts_privacy || loading}
        onClick={onSubmit}
      >
        <span>{loading ? "CRÉATION EN COURS… ◈" : "CRÉER MON ESPACE DE CONTRÔLE ◈"}</span>
      </button>
    </div>
  );
}

// ─── Composants helpers ───────────────────────────────────────────────────────
function Field({ label, value, onChange, type = "text", valid, invalid }) {
  return (
    <div>
      <label className="label-tech block mb-2">{label}</label>
      <input type={type} value={value} onChange={(e) => onChange(e.target.value)}
        className={`rv-input ${valid ? "is-valid" : ""} ${invalid ? "is-invalid" : ""}`} />
    </div>
  );
}

function PasswordField({ label, value, onChange, valid, invalid }) {
  const [show, setShow] = useState(false);
  return (
    <div>
      <label className="label-tech block mb-2">{label}</label>
      <div className="relative">
        <input type={show ? "text" : "password"} value={value} onChange={(e) => onChange(e.target.value)}
          className={`rv-input pr-11 ${valid ? "is-valid" : ""} ${invalid ? "is-invalid" : ""}`} />
        <button type="button" onClick={() => setShow(!show)} className="absolute right-3 top-1/2 -translate-y-1/2" style={{ color: "var(--text-muted)" }}>
          {show ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </div>
    </div>
  );
}

function Criterion({ ok, label }) {
  return (
    <li className="flex items-center gap-2 font-body text-[12px]" style={{ color: ok ? "var(--emerald)" : "var(--text-muted)" }}>
      {ok ? <Check size={12} /> : <Circle size={12} />} {label}
    </li>
  );
}

function Check2({ checked, onChange, children }) {
  return (
    <label className="flex items-start gap-3 cursor-pointer">
      <input type="checkbox" className="sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="inline-flex items-center justify-center mt-0.5 flex-shrink-0"
        style={{ width: 16, height: 16, background: checked ? "var(--gold)" : "transparent", border: checked ? "none" : "1px solid var(--border-input)", borderRadius: 2 }}>
        {checked && <Check size={11} color="white" />}
      </span>
      <span>{children}</span>
    </label>
  );
}