import { useId } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { Upload, Link2, Eye, Lock, Check, ArrowRight, EyeOff, Clock, PartyPopper, Loader2 } from "lucide-react";
import { EASE_IOS } from "@/lib/motion";
import { tr } from "@/i18n";

export const ONBOARDING_STEPS = [
  { key: "files", icon: Upload, title: tr("Importer un document"), text: tr("Ajoutez le premier fichier que vous souhaitez protéger et tracer."), cta: tr("IMPORTER"), to: "/files?action=upload" },
  { key: "links", icon: Link2, title: tr("Créer une protection et la partager"), text: tr("Générez un lien sécurisé et envoyez-le à votre destinataire."), cta: tr("PROTÉGER"), to: "/files?action=protect" },
  { key: "views", icon: Eye, title: tr("Recevoir une première consultation"), text: tr("Dès que votre destinataire ouvre le lien, la consultation apparaît ici en direct.") },
  { key: "mfa", icon: Lock, title: tr("Activer la double authentification"), text: tr("Protégez l'accès à votre compte par un code à usage unique."), cta: tr("ACTIVER"), to: "/settings?section=security" },
];

function Step({ step, index, done, next }) {
  const Icon = step.icon;
  return (
    <li className="relative flex flex-col p-4 rounded-rv-md"
      style={{ background: next ? "var(--bg-card)" : "var(--bg-surface)", boxShadow: next ? "inset 0 0 0 1.5px var(--gold)" : "none" }}>
      <div className="flex items-center gap-2.5">
        <span aria-hidden className="inline-flex items-center justify-center w-8 h-8 rounded-full flex-shrink-0"
          style={{ background: done ? "var(--emerald-bg)" : "var(--gold-subtle)", color: done ? "var(--emerald)" : "var(--gold-dark)" }}>
          {done ? <Check size={15} strokeWidth={2.5} /> : <Icon size={14} />}
        </span>
        <span className="label-tech">{tr("ÉTAPE")}{" "}{index + 1}</span>
        {done && <span className="ms-auto font-display text-[10px] uppercase tracking-[0.14em]" style={{ color: "var(--emerald)" }}>{tr("TERMINÉ")}</span>}
        {!done && next && <span className="ms-auto font-display text-[10px] uppercase tracking-[0.14em]" style={{ color: "var(--gold-dark)" }}>{tr("À SUIVRE")}</span>}
      </div>
      <h3 className="mt-3 font-body text-[14px] font-medium leading-snug" style={{ color: done ? "var(--text-secondary)" : "var(--text-primary)", letterSpacing: 0 }}>
        {step.title}
        <span className="sr-only">{done ? tr(" : terminé.") : tr(" : à faire.")}</span>
      </h3>
      <p className="mt-1 font-body text-[12px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>{step.text}</p>
      <div className="mt-auto pt-3">
        {!done && step.to && (
          <Link to={step.to} className={`${next ? "btn-primary" : "btn-secondary"} inline-flex items-center`} style={{ padding: "8px 12px", fontSize: 11 }}>
            <span className="inline-flex items-center gap-2">{step.cta} <ArrowRight size={12} aria-hidden /></span>
          </Link>
        )}
        {!done && !step.to && (
          <span className="inline-flex items-center gap-1.5 font-display text-[10px] uppercase tracking-[0.14em]" style={{ color: "var(--text-muted)" }}>
            <Clock size={12} aria-hidden />{" "}{tr("EN ATTENTE")}</span>
        )}
      </div>
    </li>
  );
}

// Célébration courte : le sceau apparaît, deux ondes or s'élargissent et un reflet traverse la carte, une seule fois.
function Celebration({ onFinish, busy }) {
  const reduced = useReducedMotion();
  return (
    <div role="status" className="relative flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-5">
      <div className="relative w-14 h-14 flex-shrink-0 flex items-center justify-center">
        {!reduced && [0, 0.35].map((delay) => (
          <motion.span key={delay} aria-hidden className="absolute inset-0 rounded-full" style={{ boxShadow: "inset 0 0 0 2px var(--gold)" }}
            initial={{ scale: 1, opacity: 0.7 }} animate={{ scale: 2.1, opacity: 0 }} transition={{ duration: 1.4, delay: 0.25 + delay, ease: "easeOut" }} />
        ))}
        <motion.span aria-hidden className="relative inline-flex items-center justify-center w-14 h-14 rounded-full"
          style={{ background: "var(--gold)", color: "var(--on-gold)", boxShadow: "0 0 0 6px var(--gold-glow)" }}
          initial={reduced ? false : { scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 380, damping: 18 }}>
          <PartyPopper size={22} />
        </motion.span>
      </div>
      <div className="flex-1 min-w-0">
        <div className="font-display text-[15px] md:text-[17px] uppercase tracking-[0.08em]" style={{ color: "var(--text-primary)" }}>{tr("VOTRE ESPACE EST PRÊT")}</div>
        <p className="mt-1 font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>{tr("Documents protégés et tracés, première consultation enregistrée, compte sécurisé par double authentification : tout est en place.")}</p>
      </div>
      <button type="button" onClick={onFinish} disabled={busy} className="btn-primary inline-flex items-center self-start sm:self-auto" style={{ padding: "10px 16px" }}>
        <span className="inline-flex items-center gap-2">{busy ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Check size={14} aria-hidden />}{" "}{tr("TERMINER")}</span>
      </button>
    </div>
  );
}

// Carte « Premiers pas » : étapes détectées automatiquement, progression, masquage définitif.
export default function Onboarding({ status, onDismiss, busy }) {
  const reduced = useReducedMotion();
  const uid = useId().replace(/:/g, "");
  const done = ONBOARDING_STEPS.filter((s) => status[s.key]).length;
  const total = ONBOARDING_STEPS.length;
  const allDone = done === total;
  const nextKey = ONBOARDING_STEPS.find((s) => !status[s.key])?.key;

  return (
    <section aria-labelledby={`rvd-onb-${uid}`} className="rv-card relative overflow-hidden p-4 md:p-6"
      style={{ background: "linear-gradient(120deg, var(--gold-subtle) 0%, transparent 55%), var(--bg-card)" }}>
      {allDone && !reduced && (
        <motion.span aria-hidden className="pointer-events-none absolute inset-y-0 start-0 w-1/3"
          style={{ background: "linear-gradient(90deg, transparent, var(--gold-glow), transparent)" }}
          initial={{ x: "-100%" }} animate={{ x: "320%" }} transition={{ duration: 1.6, delay: 0.3, ease: EASE_IOS }} />
      )}
      <div className="relative flex items-start justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <p className="label-tech" style={{ color: "var(--gold-dark)" }}>{tr("PREMIERS PAS")}</p>
          <h2 id={`rvd-onb-${uid}`} className="mt-1 font-display text-[16px] md:text-[19px]" style={{ color: "var(--text-primary)" }}>
            {allDone ? tr("MISE EN SERVICE TERMINÉE") : tr("METTEZ VOTRE ESPACE EN SERVICE")}
          </h2>
        </div>
        {!allDone && (
          <button type="button" onClick={() => onDismiss(false)} disabled={busy} className="btn-secondary inline-flex items-center gap-2" style={{ padding: "7px 12px", fontSize: 11 }}
            aria-label={tr("Masquer les premiers pas")}>
            {busy ? <Loader2 size={13} className="animate-spin" aria-hidden /> : <EyeOff size={13} aria-hidden />}{" "}{tr("MASQUER")}</button>
        )}
      </div>

      <div className="relative mt-4 flex items-center gap-3">
        <div role="progressbar" aria-label={tr("Progression des premiers pas")} aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}
          aria-valuetext={tr("{p0} étape{p1} sur {p2} terminée{p3}", { p0: done, p1: done > 1 ? "s" : "", p2: total, p3: done > 1 ? "s" : "" })}
          className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: "var(--bg-hover)" }}>
          <motion.div className="h-full rounded-full origin-left" style={{ background: allDone ? "var(--emerald)" : "var(--gold)" }}
            initial={{ scaleX: 0 }} animate={{ scaleX: done / total }} transition={{ duration: 0.8, ease: EASE_IOS }} />
        </div>
        <span className="font-display text-[11px] tracking-[0.1em] flex-shrink-0" style={{ color: "var(--text-secondary)" }} aria-hidden>{done} / {total}</span>
      </div>

      <div className="relative mt-5">
        {allDone ? (
          <Celebration onFinish={() => onDismiss(true)} busy={busy} />
        ) : (
          <ol className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
            {ONBOARDING_STEPS.map((s, i) => <Step key={s.key} step={s} index={i} done={!!status[s.key]} next={s.key === nextKey} />)}
          </ol>
        )}
      </div>
    </section>
  );
}
