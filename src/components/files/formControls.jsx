import { useId } from "react";
import { Check } from "lucide-react";
import { tr } from "@/i18n";

// Case à cocher présentée en ligne : bouton à bascule (aria-pressed). « controls » : id du dépliant qu'elle ouvre.
export function Toggle({ icon, label, value, onChange, controls }) {
  return (
    <button type="button" onClick={() => onChange(!value)} aria-pressed={!!value} aria-controls={controls} className="w-full flex items-center gap-3 px-4 py-3 text-start transition-colors"
      style={{ background: value ? "var(--gold-subtle)" : "var(--fill-input)", boxShadow: value ? "inset 0 0 0 1.5px var(--gold)" : "none", borderRadius: "var(--r-md)" }}>
      <span style={{ color: value ? "var(--gold-dark)" : "var(--text-muted)" }} aria-hidden>{icon}</span>
      <span className="flex-1 font-body text-[13px]" style={{ color: "var(--text-primary)" }}>{label}</span>
      <span className="inline-flex items-center justify-center flex-shrink-0" aria-hidden
        style={{ width: 18, height: 18, background: value ? "var(--gold)" : "transparent", boxShadow: value ? "none" : "inset 0 0 0 1.5px var(--border-input)", borderRadius: "var(--r-xs)" }}>
        {value && <Check size={12} style={{ color: "var(--on-gold)" }} />}
      </span>
    </button>
  );
}

export function TextField({ label, value, onChange, type = "text", required = false, autoComplete, placeholder, maxLength }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="label-tech block mb-2">{label}</label>
      <input id={id} type={type} value={value} onChange={(e) => onChange(e.target.value)} className="rv-input"
        required={required} aria-required={required || undefined} autoComplete={autoComplete} placeholder={placeholder} maxLength={maxLength} />
    </div>
  );
}

// Choix exclusif sous forme de boutons segmentés
export function ChoiceGroup({ label, options, value, onChange, uppercase = true }) {
  const id = useId();
  return (
    <div>
      <div id={id} className="label-tech block mb-2">{label}</div>
      <div className="flex gap-1" role="group" aria-labelledby={id}>
        {options.map((o) => {
          const active = value === o.v;
          return (
            <button key={String(o.v)} type="button" onClick={() => onChange(o.v)} aria-pressed={active}
              className={`flex-1 py-2 font-display text-[10px] transition-colors ${uppercase ? "uppercase tracking-[0.05em]" : ""}`}
              style={{ background: active ? "var(--gold)" : "var(--fill-input)", color: active ? "var(--on-gold)" : "var(--text-secondary)", borderRadius: "var(--r-sm)" }}>
              {o.l}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const STEPS = [
  { n: 1, label: tr("DESTINATAIRE") },
  { n: 2, label: tr("PROTECTIONS") },
  { n: 3, label: tr("DURÉE") },
];

export function StepIndicator({ step }) {
  return (
    <ol className="flex items-center gap-2 mb-6 font-display text-[10px] uppercase tracking-[0.15em]" style={{ color: "var(--text-muted)" }} aria-label={tr("Étapes")}>
      {STEPS.map((s, i) => {
        const done = step > s.n;
        const active = step >= s.n;
        return (
          <li key={s.n} className={`flex items-center gap-2 ${i < STEPS.length - 1 ? "flex-1" : ""}`} aria-current={step === s.n ? "step" : undefined}>
            <span className="inline-flex items-center justify-center flex-shrink-0"
              style={{ width: 18, height: 18, borderRadius: 9, background: active ? "var(--gold)" : "transparent", boxShadow: active ? "none" : "inset 0 0 0 1px var(--border-input)", fontSize: 9, color: active ? "var(--on-gold)" : "var(--text-muted)", fontFamily: "var(--font-display)" }}>
              {done ? <Check size={10} aria-hidden /> : s.n}
            </span>
            <span style={{ color: step === s.n ? "var(--text-primary)" : undefined }}>{s.label}</span>
            {done && <span className="sr-only">{tr("(terminée)")}</span>}
            {i < STEPS.length - 1 && <span aria-hidden style={{ flex: 1, height: 1, background: done ? "var(--gold)" : "var(--rv-border)" }} />}
          </li>
        );
      })}
    </ol>
  );
}
