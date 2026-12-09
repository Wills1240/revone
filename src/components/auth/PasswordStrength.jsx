import { Check, Circle } from "lucide-react";
import { tr } from "@/i18n";

// Règle du serveur : 8 caractères minimum et au moins 3 types parmi minuscules, majuscules, chiffres, symboles.
export const PASSWORD_TYPES = [
  { key: "lower", label: tr("minuscules"), test: (s) => /[a-z]/.test(s) },
  { key: "upper", label: tr("majuscules"), test: (s) => /[A-Z]/.test(s) },
  { key: "digit", label: tr("chiffres"), test: (s) => /\d/.test(s) },
  { key: "symbol", label: tr("symboles"), test: (s) => /[^A-Za-z0-9]/.test(s) },
];

// level : 0 vide, 1 insuffisant, 2 correct, 3 robuste, 4 excellent
export function passwordReport(pw = "") {
  const present = PASSWORD_TYPES.filter((t) => t.test(pw)).map((t) => t.key);
  const longEnough = pw.length >= 8;
  const valid = longEnough && present.length >= 3 && pw.length <= 200;
  let level = 0;
  if (pw) level = !valid ? 1 : pw.length >= 14 && present.length === 4 ? 4 : pw.length >= 12 ? 3 : 2;
  return { present, longEnough, valid, level };
}

export function passwordError(pw) {
  if (!pw) return tr("Choisissez un mot de passe.");
  if (pw.length > 200) return tr("Mot de passe trop long (200 caractères au maximum).");
  const r = passwordReport(pw);
  if (!r.longEnough) return tr("Le mot de passe doit contenir au moins 8 caractères.");
  if (!r.valid) return tr("Utilisez au moins 3 types de caractères parmi minuscules, majuscules, chiffres et symboles.");
  return null;
}

const LEVELS = [
  null,
  { label: tr("Insuffisante"), color: "var(--crimson)" },
  { label: tr("Correcte"), color: "var(--amber)" },
  { label: tr("Robuste"), color: "var(--emerald)" },
  { label: tr("Excellente"), color: "var(--emerald)" },
];

export default function PasswordStrength({ id, password }) {
  const r = passwordReport(password);
  const lvl = LEVELS[r.level];
  return (
    <div id={id} className="mt-3">
      <div className="flex items-center gap-3">
        <div className="flex-1 grid grid-cols-4 gap-1" aria-hidden="true">
          {[1, 2, 3, 4].map((n) => (
            <span key={n} className="h-1.5 rounded-full transition-colors duration-300"
              style={{ background: r.level >= n && lvl ? lvl.color : "var(--bg-hover)" }} />
          ))}
        </div>
        <span className="text-[12px] font-medium min-w-[84px] text-end" aria-live="polite"
          style={{ color: lvl ? lvl.color : "var(--text-muted)" }}>
          {lvl ? <><span className="sr-only">{tr("Robustesse :")}{" "}</span>{lvl.label}</> : <span className="sr-only">{tr("Robustesse non évaluée")}</span>}
        </span>
      </div>
      <ul className="mt-3 space-y-1.5 font-body text-[12px]">
        <Rule ok={r.longEnough}>{tr("8 caractères minimum")}</Rule>
        <Rule ok={r.present.length >= 3}>{tr("Au moins 3 types parmi :")}{" "}
          {PASSWORD_TYPES.map((t, i) => (
            <span key={t.key}>
              <span style={{ color: r.present.includes(t.key) ? "var(--emerald)" : "inherit", fontWeight: r.present.includes(t.key) ? 600 : 400 }}>{t.label}</span>
              {i < PASSWORD_TYPES.length - 2 ? ", " : i === PASSWORD_TYPES.length - 2 ? tr(" et ") : ""}
            </span>
          ))}
        </Rule>
      </ul>
    </div>
  );
}

function Rule({ ok, children }) {
  return (
    <li className="flex items-start gap-2" style={{ color: ok ? "var(--emerald)" : "var(--text-muted)" }}>
      {ok ? <Check size={13} aria-hidden className="mt-[2px] flex-shrink-0" /> : <Circle size={13} aria-hidden className="mt-[2px] flex-shrink-0" />}
      <span>
        <span className="sr-only">{ok ? tr("Respecté : ") : tr("Non respecté : ")}</span>
        {children}
      </span>
    </li>
  );
}
