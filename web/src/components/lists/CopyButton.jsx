import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { tr } from "@/i18n";

// Bouton « copier » : retour visuel bref, erreur signalée si le navigateur refuse l'accès au presse-papiers.
export default function CopyButton({ value, label = tr("Copier"), successMessage = tr("Copié dans le presse-papiers"), showLabel = false, className = "" }) {
  const [done, setDone] = useState(false);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  async function copy(e) {
    e?.stopPropagation();
    try {
      await navigator.clipboard.writeText(String(value ?? ""));
      setDone(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setDone(false), 1800);
      if (successMessage) toast.success(successMessage);
    } catch {
      toast.error(tr("Copie impossible : le navigateur a refusé l'accès au presse-papiers."));
    }
  }

  const Icon = done ? Check : Copy;
  return (
    <button type="button" onClick={copy} aria-label={showLabel ? undefined : label} title={label}
      className={`rv-press inline-flex items-center justify-center gap-1.5 flex-shrink-0 ${showLabel ? "px-2.5 py-1.5 font-display text-[10px] uppercase tracking-[0.1em]" : "w-8 h-8"} ${className}`}
      style={{ color: done ? "var(--emerald)" : "var(--gold-dark)", borderRadius: "var(--r-sm)", background: done ? "var(--emerald-bg)" : "var(--gold-subtle)" }}>
      <Icon size={13} aria-hidden />
      {showLabel && <span>{done ? tr("COPIÉ") : label}</span>}
    </button>
  );
}
