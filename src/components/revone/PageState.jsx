// États d'une page ou d'un bloc : chargement (squelettes), erreur (avec « Réessayer »), vide.
import { AlertTriangle, RefreshCw, Inbox } from "lucide-react";

export function Skeleton({ className = "", style }) {
  return <div className={`rv-skeleton ${className}`} style={style} aria-hidden />;
}

// Squelette générique d'une page de liste : en-tête, indicateurs, lignes.
export function PageSkeleton({ stats = 4, rows = 6, label = "Chargement de la page" }) {
  return (
    <div className="space-y-6" aria-busy="true" aria-label={label} role="status">
      <div className="space-y-3">
        <Skeleton className="h-3 w-40" />
        <Skeleton className="h-8 w-72 max-w-full" />
      </div>
      {stats > 0 && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {Array.from({ length: stats }).map((_, i) => (
            <div key={i} className="rv-card p-5 space-y-3"><Skeleton className="h-3 w-24" /><Skeleton className="h-7 w-16" /></div>
          ))}
        </div>
      )}
      <ListSkeleton rows={rows} />
    </div>
  );
}

export function ListSkeleton({ rows = 5 }) {
  return (
    <div className="rv-card divide-y" style={{ borderColor: "var(--rv-border)" }} aria-hidden>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="p-4 flex items-center gap-4" style={{ borderColor: "var(--rv-border)" }}>
          <Skeleton className="h-9 w-9 rounded-full flex-shrink-0" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3 w-1/3" />
            <Skeleton className="h-3 w-2/3" />
          </div>
          <Skeleton className="h-6 w-20 hidden sm:block" />
        </div>
      ))}
    </div>
  );
}

export function ErrorState({ error, onRetry, title = "CHARGEMENT IMPOSSIBLE", compact = false }) {
  const message = error?.status === 0 || error?.code === "network"
    ? "La connexion au serveur a échoué. Vérifiez votre connexion internet."
    : error?.message || "Une erreur inattendue est survenue.";
  return (
    <div role="alert" className={`rv-card text-center ${compact ? "p-5" : "p-8 md:p-10"}`} style={{ borderColor: "var(--crimson)", background: "var(--crimson-bg)" }}>
      <AlertTriangle size={compact ? 20 : 28} className="mx-auto" style={{ color: "var(--crimson)" }} aria-hidden />
      <div className="mt-3 font-display text-[13px] uppercase tracking-[0.12em]" style={{ color: "var(--text-primary)" }}>{title}</div>
      <p className="mt-2 font-body text-[13px] max-w-md mx-auto" style={{ color: "var(--text-secondary)" }}>{message}</p>
      {onRetry && (
        <button onClick={onRetry} className="btn-secondary mt-5 inline-flex items-center gap-2">
          <RefreshCw size={14} aria-hidden /> RÉESSAYER
        </button>
      )}
    </div>
  );
}

export function EmptyState({ icon: Icon = Inbox, title, text, action }) {
  return (
    <div className="rv-card p-8 md:p-12 text-center">
      <div className="mx-auto inline-flex items-center justify-center w-14 h-14 rounded-full" style={{ background: "var(--gold-subtle)", border: "1px solid var(--border-strong)" }}>
        <Icon size={22} style={{ color: "var(--gold-dark)" }} aria-hidden />
      </div>
      <div className="mt-4 font-display text-[14px] uppercase tracking-[0.12em]" style={{ color: "var(--text-primary)" }}>{title}</div>
      {text && <p className="mt-2 font-body text-[13px] max-w-md mx-auto" style={{ color: "var(--text-secondary)" }}>{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
