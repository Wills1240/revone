import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Check, Copy } from "lucide-react";
import { tr } from "@/i18n";

// Bouton de copie : confirme visuellement, signale un refus du presse-papiers au lieu de l'ignorer.
export default function CopyButton({ text, label = tr("COPIER"), successLabel = tr("COPIÉ"), ariaLabel, iconOnly = false, className = "" }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  async function doCopy() {
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Presse-papiers indisponible");
      await navigator.clipboard.writeText(text);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(tr("Copie impossible : sélectionnez le texte et copiez-le manuellement."));
    }
  }

  const style = copied ? { background: "var(--emerald-bg)", color: "var(--emerald)" } : undefined;
  if (iconOnly) {
    return (
      <button type="button" onClick={doCopy} aria-label={copied ? successLabel : ariaLabel || label} title={ariaLabel || label}
        className={`rv-press inline-flex items-center justify-center flex-shrink-0 ${className}`}
        style={{ width: 28, height: 28, borderRadius: "var(--r-sm)", background: "var(--gold-subtle)", color: "var(--gold-dark)", ...style }}>
        {copied ? <Check size={13} aria-hidden /> : <Copy size={13} aria-hidden />}
        <span className="sr-only" aria-live="polite">{copied ? successLabel : ""}</span>
      </button>
    );
  }
  return (
    <button type="button" onClick={doCopy} aria-label={ariaLabel ? (copied ? successLabel : ariaLabel) : undefined} className={`btn-secondary inline-flex items-center gap-1.5 flex-shrink-0 ${className}`} style={style}>
      {copied ? <Check size={12} aria-hidden /> : <Copy size={12} aria-hidden />} {copied ? successLabel : label}
    </button>
  );
}
