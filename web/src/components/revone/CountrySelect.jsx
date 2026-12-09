// Sélecteur de pays : les 245 pays et territoires du plan de numérotation international, avec drapeau vectoriel, nom
// en français et indicatif téléphonique, dans la liste déroulante premium commune (recherche par nom, code ISO ou
// indicatif : « ivoire », « CI », « 225 » ou « +225 »).
//
// La valeur enregistrée reste le nom du pays en français (compatible avec les profils déjà saisis en texte libre) ;
// une ancienne valeur saisie à la main est reconnue (accents, apostrophes et casse ignorés) ou conservée telle quelle.
import { useMemo } from "react";
import * as Flags from "country-flag-icons/react/3x2";
import { Globe2 } from "lucide-react";
import CustomSelect from "./CustomSelect";
import { COUNTRY_DIAL } from "@/data/countries";
import { LANG, tr } from "@/i18n";

let frNames = null;
let localNames = null;
let enNames = null;
try { frNames = new Intl.DisplayNames(["fr"], { type: "region" }); enNames = new Intl.DisplayNames(["en"], { type: "region" }); localNames = new Intl.DisplayNames([LANG], { type: "region" }); } catch { frNames = null; }

const plain = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[’']/g, "'").toLowerCase().trim();

export function Flag({ code, title }) {
  const Svg = Flags[code];
  return (
    <span className="rv-flag" title={title}>
      {Svg ? <Svg aria-hidden /> : <Globe2 size={12} aria-hidden />}
    </span>
  );
}

let cache = null;
export function countryOptions() {
  if (cache) return cache;
  const collator = new Intl.Collator(LANG, { sensitivity: "base" });
  cache = COUNTRY_DIAL.map(([code, dial]) => {
    const name = (frNames?.of(code) || code).replace(/’/g, "'");
    const english = enNames?.of(code) || "";
    const shown = (localNames?.of(code) || name).replace(/’/g, "'");
    return { value: name, label: shown, code, dial, meta: `+${dial}`, keywords: `${code} ${dial} ${english} ${name}`, media: <Flag code={code} /> };
  }).sort((a, b) => collator.compare(a.label, b.label));
  return cache;
}

// Retrouve l'option correspondant à une valeur enregistrée (nom en français, nom approchant ou code ISO)
export function findCountry(value) {
  if (!value) return null;
  const options = countryOptions();
  const v = String(value).trim();
  if (/^[A-Za-z]{2}$/.test(v)) return options.find((o) => o.code === v.toUpperCase()) || null;
  const p = plain(v);
  return options.find((o) => plain(o.value) === p) || options.find((o) => plain(o.keywords.split(" ").slice(2).join(" ")) === p) || null;
}

export default function CountrySelect({ value, onChange, label, id, className, placeholder = tr("Choisir un pays"), disabled }) {
  const match = useMemo(() => findCountry(value), [value]);
  const options = useMemo(() => {
    const base = countryOptions();
    // Valeur historique inconnue : conservée en tête de liste pour ne jamais la perdre
    return value && !match ? [{ value, label: value, media: <Flag code="" /> }, ...base] : base;
  }, [value, match]);
  return (
    <CustomSelect label={label} id={id} className={className} placeholder={placeholder} disabled={disabled}
      value={match ? match.value : value || ""} onChange={onChange} options={options} />
  );
}
