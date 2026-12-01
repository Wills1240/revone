import { forwardRef, useState } from "react";
import { AlertCircle, CheckCircle2, Eye, EyeOff, Info, Loader2 } from "lucide-react";

const labelStyle = { fontSize: 11, color: "var(--text-secondary)" };

// Libellé + champ + aide ou erreur, reliés pour les lecteurs d'écran
export const TextField = forwardRef(function TextField({ id, label, optional, hint, error, className = "", ...props }, ref) {
  const describedBy = [hint && `${id}-aide`, error && `${id}-erreur`].filter(Boolean).join(" ") || undefined;
  return (
    <div className={className}>
      <label htmlFor={id} className="label-tech flex items-baseline justify-between gap-2 mb-2" style={labelStyle}>
        <span>{label}</span>
        {optional && <span className="font-body normal-case tracking-normal text-[12px]" style={{ color: "var(--text-muted)" }}>facultatif</span>}
      </label>
      <input
        ref={ref}
        id={id}
        className={`rv-input ${error ? "is-invalid" : ""}`}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        {...props}
      />
      {hint && !error && <p id={`${id}-aide`} className="mt-1.5 font-body text-[12px]" style={{ color: "var(--text-muted)" }}>{hint}</p>}
      {error && <FieldError id={`${id}-erreur`}>{error}</FieldError>}
    </div>
  );
});

// Mot de passe avec bouton d'affichage ; `aside` permet d'ajouter un lien à droite du libellé
export function PasswordField({ id, label, error, aside, describedBy, children, className = "", ...props }) {
  const [show, setShow] = useState(false);
  const ids = [describedBy, error && `${id}-erreur`].filter(Boolean).join(" ") || undefined;
  return (
    <div className={className}>
      <div className="flex items-baseline justify-between gap-2 mb-2">
        <label htmlFor={id} className="label-tech" style={labelStyle}>{label}</label>
        {aside}
      </div>
      <div className="relative">
        <input
          id={id}
          type={show ? "text" : "password"}
          className={`rv-input pr-12 ${error ? "is-invalid" : ""}`}
          aria-invalid={error ? true : undefined}
          aria-describedby={ids}
          autoCapitalize="none"
          spellCheck={false}
          {...props}
        />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-label="Afficher le mot de passe"
          aria-pressed={show}
          title={show ? "Masquer le mot de passe" : "Afficher le mot de passe"}
          aria-controls={id}
          className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-9 h-9 rounded-md transition-colors hover:text-[var(--text-primary)]"
          style={{ color: "var(--text-muted)" }}
        >
          {show ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />}
        </button>
      </div>
      {children}
      {error && <FieldError id={`${id}-erreur`}>{error}</FieldError>}
    </div>
  );
}

export function FieldError({ id, children }) {
  return (
    <p id={id} className="mt-1.5 flex items-start gap-1.5 font-body text-[12px]" style={{ color: "var(--crimson)" }}>
      <AlertCircle size={13} aria-hidden className="mt-[2px] flex-shrink-0" />
      <span>{children}</span>
    </p>
  );
}

// Encadré de message : erreur (annoncé immédiatement), succès ou information (annoncés poliment)
const TONES = {
  error: { color: "var(--crimson)", bg: "var(--crimson-bg)", icon: AlertCircle },
  success: { color: "var(--emerald)", bg: "var(--emerald-bg)", icon: CheckCircle2 },
  info: { color: "var(--gold-dark)", bg: "var(--gold-subtle)", icon: Info },
};
export function FormAlert({ tone = "error", title, children, className = "" }) {
  const t = TONES[tone] || TONES.error;
  const Icon = t.icon;
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`flex gap-3 p-3.5 font-body text-[13px] leading-relaxed ${className}`}
      style={{ background: t.bg, borderLeft: `3px solid ${t.color}`, borderRadius: 4, color: "var(--text-primary)" }}>
      <Icon size={16} aria-hidden className="mt-[2px] flex-shrink-0" style={{ color: t.color }} />
      <div className="min-w-0">
        {title && <div className="font-display text-[11px] uppercase tracking-[0.1em] mb-0.5" style={{ color: t.color }}>{title}</div>}
        <div>{children}</div>
      </div>
    </div>
  );
}

// Bouton principal avec état de chargement annoncé
export function SubmitButton({ loading, loadingLabel, children, icon: Icon, className = "", ...props }) {
  return (
    <button type="submit" className={`btn-primary w-full inline-flex items-center justify-center gap-2 ${className}`} disabled={loading} aria-busy={loading || undefined} {...props}>
      {loading && <Loader2 size={15} aria-hidden className="animate-spin" style={{ position: "relative", zIndex: 1 }} />}
      <span>{loading ? loadingLabel : children}</span>
      {!loading && Icon && <Icon size={15} aria-hidden style={{ position: "relative", zIndex: 1 }} />}
    </button>
  );
}

// Lien textuel doré (bas de formulaire)
export const goldLink = "font-display text-[11px] uppercase tracking-[0.1em] underline-offset-4 hover:underline";
