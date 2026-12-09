import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { FormAlert, PasswordField, SubmitButton, TextField } from "./fields";
import PasswordStrength, { passwordError } from "./PasswordStrength";
import { tr } from "@/i18n";

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const FIELD_ORDER = ["first_name", "last_name", "email", "password", "accept"];

export function validateRegistration(data) {
  const errors = {};
  if (!data.first_name.trim()) errors.first_name = tr("Indiquez votre prénom.");
  if (!data.last_name.trim()) errors.last_name = tr("Indiquez votre nom.");
  if (!data.email.trim()) errors.email = tr("Indiquez votre adresse e-mail.");
  else if (!EMAIL_RE.test(data.email.trim())) errors.email = "Adresse e-mail invalide. Exemple : prenom.nom@entreprise.com";
  const pw = passwordError(data.password);
  if (pw) errors.password = pw;
  if (!data.accept) errors.accept = tr("Vous devez accepter les conditions d'utilisation et la politique de confidentialité.");
  return errors;
}

const INPUT_IDS = { first_name: "reg-prenom", last_name: "reg-nom", email: "reg-email", password: "reg-password", accept: "reg-accept" };

// Formulaire d'inscription en une seule étape. Les questions de profil se remplissent plus tard (Configuration, Profil).
export default function RegisterForm({ data, onChange, onSubmit, loading, serverError }) {
  const [submitted, setSubmitted] = useState(false);
  const errors = submitted ? validateRegistration(data) : {};
  const set = (k) => (e) => onChange(k, e.target.type === "checkbox" ? e.target.checked : e.target.value);

  function handleSubmit(e) {
    e.preventDefault();
    setSubmitted(true);
    const errs = validateRegistration(data);
    const first = FIELD_ORDER.find((k) => errs[k]);
    if (first) { document.getElementById(INPUT_IDS[first])?.focus(); return; }
    onSubmit();
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      <div className="grid grid-cols-2 gap-3">
        <TextField id={INPUT_IDS.first_name} label={tr("Prénom")} autoComplete="given-name" required value={data.first_name} onChange={set("first_name")} error={errors.first_name} />
        <TextField id={INPUT_IDS.last_name} label={tr("Nom")} autoComplete="family-name" required value={data.last_name} onChange={set("last_name")} error={errors.last_name} />
      </div>

      <TextField id={INPUT_IDS.email} label={tr("E-mail professionnel")} type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} required
        value={data.email} onChange={set("email")} error={errors.email} hint={tr("Un code de vérification vous sera envoyé à cette adresse.")} />

      <PasswordField id={INPUT_IDS.password} label={tr("Mot de passe")} autoComplete="new-password" required value={data.password} onChange={set("password")}
        error={errors.password} describedBy="reg-password-regles">
        <PasswordStrength id="reg-password-regles" password={data.password} />
      </PasswordField>

      <TextField id="reg-entreprise" label={tr("Entreprise")} optional autoComplete="organization" value={data.company} onChange={set("company")} />

      <div>
        <div className="flex items-start gap-3">
          <input id={INPUT_IDS.accept} type="checkbox" checked={data.accept} onChange={set("accept")} required
            aria-invalid={errors.accept ? true : undefined} aria-describedby={errors.accept ? "reg-accept-erreur" : undefined}
            className="mt-0.5 w-[18px] h-[18px] flex-shrink-0 cursor-pointer accent-[var(--gold)]" />
          <label htmlFor={INPUT_IDS.accept} className="font-body text-[14px] leading-relaxed cursor-pointer" style={{ color: "var(--text-primary)", letterSpacing: 0 }}>{tr("J'accepte les")}{" "}
            <Link to="/cgu" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2" style={{ color: "var(--gold-dark)" }}>{tr("conditions générales d'utilisation")}</Link>
            {" "}{tr("et la")}{" "}
            <Link to="/privacy" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2" style={{ color: "var(--gold-dark)" }}>{tr("politique de confidentialité")}</Link>
            <span className="sr-only">{" "}{tr("(liens ouverts dans un nouvel onglet)")}</span>.
          </label>
        </div>
        {errors.accept && (
          <p id="reg-accept-erreur" className="mt-1.5 ms-[30px] font-body text-[12px]" style={{ color: "var(--crimson)" }}>{errors.accept}</p>
        )}
      </div>

      {serverError && (
        <FormAlert title={serverError.title}>
          {serverError.message}
          {serverError.code === "already_exists" && (
            <span className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
              <Link to={`/login?email=${encodeURIComponent(data.email.trim())}`} className="font-medium underline underline-offset-4" style={{ color: "var(--gold-dark)" }}>{tr("Se connecter")}</Link>
              <Link to="/forgot-password" className="font-medium underline underline-offset-4" style={{ color: "var(--gold-dark)" }}>{tr("Mot de passe oublié")}</Link>
            </span>
          )}
        </FormAlert>
      )}

      <SubmitButton loading={loading} loadingLabel={tr("Création du compte")} icon={ArrowRight}>{tr("Créer mon compte")}</SubmitButton>

      <p className="font-body text-[12px] leading-relaxed" style={{ color: "var(--text-muted)" }}>{tr("Vous préciserez votre fonction et votre secteur plus tard, si vous le souhaitez, depuis Configuration, Profil.")}</p>
    </form>
  );
}
