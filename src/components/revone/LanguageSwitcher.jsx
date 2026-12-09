// Choix de la langue : liste déroulante premium commune, chaque langue avec le drapeau de son pays
// (France, Royaume-Uni, Espagne, Allemagne, Arabie saoudite, Chine).
import { useMemo } from "react";
import { DE, ES, FR, GB, SA, CN } from "country-flag-icons/react/3x2";
import CustomSelect from "./CustomSelect";
import { LANGUAGES, LANG, setLanguage, t } from "@/i18n";

const FLAGS = { FR, GB, ES, DE, SA, CN };

function FlagIcon({ code }) {
  const Svg = FLAGS[code];
  return <span className="rv-flag" aria-hidden>{Svg ? <Svg /> : null}</span>;
}

export default function LanguageSwitcher({ className = "", id = "language-switcher" }) {
  const options = useMemo(() => LANGUAGES.map((l) => ({ value: l.code, label: l.label, media: <FlagIcon code={l.flag} />, keywords: l.code })), []);
  return (
    <div className={`rv-lang ${className}`} dir="ltr">
      <CustomSelect id={id} ariaLabel={t("Langue")} value={LANG} onChange={setLanguage} options={options} searchable={false} className="" />
    </div>
  );
}
