import { useId, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Eye, EyeOff, Check, Circle } from "lucide-react";
import CustomSelect from "@/components/revone/CustomSelect";
import GoogleButton from "@/initial/GoogleButton";
import { tr } from "@/i18n";

// Étapes et champs de l'inscription (extraits de Register.jsx pour garder la page lisible)

// ─── Indicateur d'étapes ──────────────────────────────────────────────────────
export function StepIndicator({ step, total, labels, onStepClick }) {
  const dots = useRef([]);
  const [halo, setHalo] = useState(null);
  const [ready, setReady] = useState(false);
  const EASE = "cubic-bezier(0.32, 0.72, 0, 1)";

  useLayoutEffect(() => {
    const measure = () => {
      const el = dots.current[step - 1];
      if (el && el.offsetWidth) setHalo({ left: el.offsetLeft - 5, top: el.offsetTop - 5 });
    };
    measure();
    window.addEventListener("resize", measure);
    document.fonts?.ready?.then(measure).catch(() => {});
    const raf = requestAnimationFrame(() => setReady(true));
    return () => { window.removeEventListener("resize", measure); cancelAnimationFrame(raf); };
  }, [step, labels.length]);

  return (
    <div>
      {/* Mobile : libellé de l'étape en cours */}
      <div className="md:hidden text-center mb-3 font-display text-[11px] uppercase tracking-[0.15em]" style={{ color: "var(--gold-dark)" }}>{tr("ÉTAPE")}{" "}{step}/{total} : {tr(labels[step - 1])}
      </div>
      <div className="relative flex items-center justify-between">
        {halo && (
          <span aria-hidden className="absolute rounded-full pointer-events-none"
            style={{ width: 30, height: 30, left: halo.left, top: halo.top, background: "rgba(201,168,76,0.24)", transition: ready ? `left 560ms ${EASE}, top 560ms ${EASE}` : "none" }} />
        )}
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
                  ref={(el) => { dots.current[i] = el; }}
                  onClick={() => clickable && onStepClick(n)}
                  title={clickable ? tr("Retour à l'étape {p0}", { p0: n }) : undefined}
                  aria-label={tr(label)}
                  aria-current={active ? "step" : undefined}
                  className="relative"
                  style={{
                    width: 20, height: 20, borderRadius: "999px",
                    background: done || active ? "var(--gold)" : "transparent",
                    border: `1px solid ${done || active ? "var(--gold)" : "var(--border-input)"}`,
                    cursor: clickable ? "pointer" : "default",
                    transition: `background 420ms ${EASE}, border-color 420ms ${EASE}`,
                    display: "flex", alignItems: "center", justifyContent: "center",
                  }}
                >
                  <Check size={11} color="white" style={{ opacity: done ? 1 : 0, transform: done ? "scale(1)" : "scale(0.4)", transition: `opacity 300ms ${EASE}, transform 420ms ${EASE}` }} />
                </button>
                <span className="hidden md:block mt-2 font-display text-[9px] uppercase tracking-[0.12em] text-center"
                  style={{ color: active || done ? "var(--text-primary)" : "var(--text-muted)", transition: `color 420ms ${EASE}` }}>
                  {tr(label)}
                </span>
              </div>
              {i < labels.length - 1 && (
                <div className="relative overflow-hidden" style={{ height: 1, flex: 1, background: "var(--rv-border)", marginTop: -20 }}>
                  <div className="absolute inset-0 origin-left" style={{ background: "var(--gold)", transform: done ? "scaleX(1)" : "scaleX(0)", transition: `transform 560ms ${EASE}` }} />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Étape 1 — Compte ─────────────────────────────────────────────────────────
export function StepCompte({ data, set, emailValid, google, googleExpired }) {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-[20px]" style={{ color: "var(--text-primary)" }}>{tr("CRÉER VOTRE ACCÈS")}</h2>
        <p className="mt-1 font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>{google ? tr("Votre identité Google est confirmée. Complétez votre profil pour ouvrir votre espace.") : tr("Rejoignez les entrepreneurs qui protègent leurs projets.")}</p>
      </div>
      {googleExpired && <p role="alert" className="p-3 font-body text-[12px]" style={{ color: "var(--crimson)", background: "var(--crimson-bg)", borderRadius: "var(--r-md)" }}>{tr("La session Google a expiré. Recommencez avec le bouton ci-dessous.")}</p>}
      <div className="grid grid-cols-2 gap-4">
        <Field label={tr("PRÉNOM *")} value={data.first_name} onChange={(v) => set("first_name", v)} />
        <Field label={tr("NOM *")} value={data.last_name} onChange={(v) => set("last_name", v)} />
      </div>
      <Field
        label={tr("ADRESSE E-MAIL PROFESSIONNELLE *")}
        type="email"
        value={data.email}
        onChange={(v) => set("email", v)}
        readOnly={!!google}
        valid={emailValid}
        invalid={data.email.length > 5 && !emailValid}
      />
      <Field label={tr("ENTREPRISE / ORGANISATION (optionnel)")} value={data.company} onChange={(v) => set("company", v)} />
      {!google && <GoogleButton className="pt-2" />}
    </div>
  );
}

// ─── Étape 2 — Sécurité ───────────────────────────────────────────────────────
export function StepSecurite({ data, set, s, pwMatch }) {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-[20px]" style={{ color: "var(--text-primary)" }}>{tr("SÉCURISER VOTRE ACCÈS")}</h2>
        <p className="mt-1 font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>{tr("Choisissez un mot de passe fort pour protéger votre espace.")}</p>
      </div>
      <PasswordField label={tr("MOT DE PASSE *")} value={data.password} onChange={(v) => set("password", v)} />
      {data.password && (
        <div>
          <div className="flex items-center gap-3">
            <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: "var(--bg-surface)" }}>
              <div style={{ width: `${(s / 4) * 100}%`, height: "100%", background: s <= 1 ? "var(--crimson)" : s === 2 ? "var(--amber)" : "var(--emerald)", transition: "width 0.3s" }} />
            </div>
            <span className="font-display text-[10px] uppercase tracking-[0.1em]" style={{ color: s <= 1 ? "var(--crimson)" : s === 2 ? "var(--amber)" : "var(--emerald)" }}>
              {s <= 1 ? tr("FAIBLE") : s === 2 ? tr("MOYEN") : tr("FORT")}
            </span>
          </div>
          <ul className="mt-3 space-y-1.5">
            <Criterion ok={data.password.length >= 8} label={tr("Au moins 8 caractères")} />
            <Criterion ok={/[A-Z]/.test(data.password)} label={tr("Une lettre majuscule")} />
            <Criterion ok={/\d/.test(data.password)} label={tr("Un chiffre")} />
            <Criterion ok={/[^A-Za-z0-9]/.test(data.password)} label={tr("Un caractère spécial")} />
          </ul>
        </div>
      )}
      <PasswordField
        label={tr("CONFIRMER LE MOT DE PASSE *")}
        value={data.password_confirm}
        onChange={(v) => set("password_confirm", v)}
        valid={!!data.password_confirm && pwMatch}
        invalid={!!data.password_confirm && !pwMatch}
      />
      {data.password_confirm && !pwMatch && (
        <p className="font-body text-[12px]" style={{ color: "var(--crimson)" }}>{tr("✕ Les mots de passe ne correspondent pas.")}</p>
      )}
    </div>
  );
}

// ─── Étape 3 — Profil ─────────────────────────────────────────────────────────
export function StepProfil({ data, set }) {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-[20px]" style={{ color: "var(--text-primary)" }}>{tr("VOTRE PROFIL")}</h2>
        <p className="mt-1 font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>{tr("Quelques informations pour personnaliser votre espace.")}</p>
      </div>
      <CustomSelect label={tr("VOTRE RÔLE *")} value={data.role} onChange={(v) => set("role", v)}
        options={["Fondateur / CEO", "Avocat / Juriste", "Consultant", "Directeur Commercial", "Investisseur", "Designer / Créatif", "Architecte / Ingénieur", "Médecin / Santé", "Autre"]} />
      {data.role === "Autre" && <Field label={tr("PRÉCISEZ VOTRE RÔLE *")} value={data.role_other} onChange={(v) => set("role_other", v)} />}
      <CustomSelect label={tr("SECTEUR D'ACTIVITÉ *")} value={data.sector} onChange={(v) => set("sector", v)}
        options={["Technologie / Startups", "Juridique", "Conseil", "Finance / Investissement", "Architecture / BTP", "Santé", "Éducation", "Industrie", "Autre"]} />
      {data.sector === "Autre" && <Field label={tr("PRÉCISEZ VOTRE SECTEUR *")} value={data.sector_other} onChange={(v) => set("sector_other", v)} />}
      <CustomSelect label={tr("TAILLE D'ENTREPRISE")} value={data.company_size} onChange={(v) => set("company_size", v)}
        options={["Indépendant", "2-10 personnes", "11-50 personnes", "51-200 personnes", "200+"]} />
      <CustomSelect label={tr("PAYS *")} value={data.country} onChange={(v) => set("country", v)}
        options={["Côte d'Ivoire", "Sénégal", "France", "Belgique", "Canada", "Maroc", "Tunisie", "Suisse", "Cameroun", "Autre"]} />
      {data.country === "Autre" && <Field label={tr("PRÉCISEZ VOTRE PAYS *")} value={data.country_other} onChange={(v) => set("country_other", v)} />}
    </div>
  );
}

// ─── Étape 4 — Contexte ───────────────────────────────────────────────────────
const USE_CASES = ["Lever des fonds", "Partager des NDA", "Protéger un prototype", "Échanger avec clients", "Documents juridiques", "Recherche & innovation"];

export function StepContexte({ data, set }) {
  const toggle = (u) => {
    if (data.use_cases.includes(u)) set("use_cases", data.use_cases.filter((x) => x !== u));
    else set("use_cases", [...data.use_cases, u]);
  };
  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-[20px]" style={{ color: "var(--text-primary)" }}>{tr("CONTEXTE D'USAGE")}</h2>
        <p className="mt-1 font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>{tr("Pour adapter Revone à vos besoins réels.")}</p>
      </div>
      <div>
        <div className="label-tech mb-2">{tr("CAS D'USAGE PRINCIPAUX * (plusieurs choix)")}</div>
        <div className="grid grid-cols-2 gap-2">
          {USE_CASES.map((u) => {
            const checked = data.use_cases.includes(u);
            return (
              <label key={u} className="flex items-center gap-2 px-3 py-2 cursor-pointer font-body text-[13px]"
                style={{ background: checked ? "var(--gold-subtle)" : "var(--bg-input)", border: `1px solid ${checked ? "var(--border-strong)" : "transparent"}`, boxShadow: "0 0 0 1px rgba(26, 26, 26, 0.045), 0 1px 3px rgba(26, 26, 26, 0.07)", borderRadius: "var(--r-sm)", color: "var(--text-primary)" }}>
                <input type="checkbox" className="sr-only" checked={checked} onChange={() => toggle(u)} />
                <span className="inline-flex items-center justify-center flex-shrink-0"
                  style={{ width: 14, height: 14, background: checked ? "var(--gold)" : "transparent", border: checked ? "none" : "1px solid var(--border-input)", borderRadius: "var(--r-xs)" }}>
                  {checked && <Check size={10} color="white" />}
                </span>
                {u}
              </label>
            );
          })}
        </div>
      </div>
      <CustomSelect label={tr("PROBLÈME PRINCIPAL *")} value={data.main_problem} onChange={(v) => set("main_problem", v)}
        options={["Mes fichiers fuient après envoi", "Je ne sais pas qui lit mes documents", "Je cherche des preuves légales en cas de fuite", "Je découvre Revone par curiosité"]} />
      <CustomSelect label={tr("FRÉQUENCE DE PARTAGE *")} value={data.sharing_frequency} onChange={(v) => set("sharing_frequency", v)}
        options={["Quotidiennement", "Plusieurs fois par semaine", "Plusieurs fois par mois", "Occasionnellement"]} />
      <CustomSelect label={tr("COMMENT NOUS AVEZ-VOUS CONNU ? *")} value={data.acquisition_source} onChange={(v) => set("acquisition_source", v)}
        options={["Recommandation d'un ami / collègue", "LinkedIn", "Twitter / X", "Instagram", "Google (recherche)", "YouTube", "Article de blog / presse", "Événement / salon", "Newsletter", "Podcast", "Autre"]} />
      {data.acquisition_source === "Recommandation d'un ami / collègue" && (
        <Field label={tr("PAR QUI ? (optionnel)")} value={data.acquisition_referrer} onChange={(v) => set("acquisition_referrer", v)} />
      )}
      <Field label={tr("OUTILS DÉJÀ UTILISÉS (optionnel)")} value={data.previously_used_tools} onChange={(v) => set("previously_used_tools", v)} />
    </div>
  );
}

// ─── Étape 5 — Confirmation + soumission ──────────────────────────────────────
export function StepConfirmation({ data, set, loading, error, onSubmit }) {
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
        <h2 className="font-display text-[20px]" style={{ color: "var(--text-primary)" }}>{tr("RÉCAPITULATIF")}</h2>
        <p className="mt-1 font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>{tr("Vérifiez vos informations avant de créer votre espace.")}</p>
      </div>

      {/* Récapitulatif */}
      <div className="p-4" style={{ background: "var(--bg-base)", boxShadow: "var(--shadow-card)", borderRadius: "var(--r-lg)" }}>
        {recap.map(([l, v]) => (
          <div key={l} className="flex justify-between py-2 font-display text-[12px]" style={{ borderBottom: "1px dashed var(--border-subtle)" }}>
            <span style={{ color: "var(--text-muted)" }}>{l}</span>
            <span style={{ color: "var(--text-primary)" }}>{v}</span>
          </div>
        ))}
      </div>

      {/* Checkboxes légales */}
      <div className="space-y-3 font-body text-[13px]" style={{ color: "var(--text-primary)" }}>
        <Check2 checked={data.accepts_terms} onChange={(v) => set("accepts_terms", v)}>{tr("J'accepte les")}{" "}<a className="underline" href="/cgu" target="_blank" rel="noreferrer" style={{ color: "var(--gold-dark)" }}>{tr("Conditions Générales d'Utilisation")}</a> *
        </Check2>
        <Check2 checked={data.accepts_privacy} onChange={(v) => set("accepts_privacy", v)}>{tr("J'accepte la")}{" "}<a className="underline" href="/privacy" target="_blank" rel="noreferrer" style={{ color: "var(--gold-dark)" }}>{tr("Politique de Confidentialité")}</a> *
        </Check2>
        <Check2 checked={data.accepts_marketing} onChange={(v) => set("accepts_marketing", v)}>{tr("J'accepte de recevoir des communications Revone (optionnel)")}</Check2>
      </div>

      {/* Erreur */}
      {error && (
        <div className="p-4 font-body text-[13px]" style={{ color: "var(--crimson)", background: "var(--crimson-bg)", borderRadius: "var(--r-md)" }}>
          ✕ {error}
          {error.includes("existe déjà") && (
            <div className="mt-2">
              <Link to="/login" className="font-display text-[11px] uppercase tracking-[0.1em] underline" style={{ color: "var(--crimson)" }}>{tr("→ Se connecter avec cet e-mail")}</Link>
              {" · "}
              <Link to="/forgot-password" className="font-display text-[11px] uppercase tracking-[0.1em] underline" style={{ color: "var(--crimson)" }}>{tr("→ Mot de passe oublié")}</Link>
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
        <span>{loading ? tr("CRÉATION EN COURS… ◈") : tr("CRÉER MON ESPACE DE CONTRÔLE ◈")}</span>
      </button>
    </div>
  );
}

// ─── Composants helpers ───────────────────────────────────────────────────────
function Field({ label, value, onChange, type = "text", valid, invalid, readOnly }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="label-tech block mb-2">{label}</label>
      <input id={id} type={type} value={value} readOnly={readOnly} onChange={(e) => onChange(e.target.value)}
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
          className={`rv-input pe-11 ${valid ? "is-valid" : ""} ${invalid ? "is-invalid" : ""}`} />
        <button type="button" onClick={() => setShow(!show)} className="absolute end-3 top-1/2 -translate-y-1/2" style={{ color: "var(--text-muted)" }}>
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
        style={{ width: 16, height: 16, background: checked ? "var(--gold)" : "transparent", border: checked ? "none" : "1px solid var(--border-input)", borderRadius: "var(--r-xs)" }}>
        {checked && <Check size={11} color="white" />}
      </span>
      <span>{children}</span>
    </label>
  );
}