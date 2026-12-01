// Sessions de lecture ouvertes sur un lien protégé : qui lit en ce moment, depuis quel appareil, et fermeture
// à distance (une session ou toutes). Le lecteur concerné est déconnecté immédiatement.
import { useEffect, useState } from "react";
import { Globe, LogOut, MonitorSmartphone, Clock, Users, Hourglass } from "lucide-react";
import { toast } from "sonner";
import { db } from "@/api/client";
import { useLiveRefresh } from "@/lib/realtime";
import { confirmAction } from "@/lib/confirmDialog";
import { formatDateTime, relativeTime } from "@/lib/format";
import { ErrorState, Skeleton } from "@/components/revone/PageState";
import Dialog from "./Dialog";
import StatusChip from "./StatusChip";
import RefreshNotice from "./RefreshNotice";
import { useLoader } from "./useLoader";
import { plural } from "./batch";

const ACTIVE_MS = 2 * 60 * 1000; // une session vue dans les deux dernières minutes est « en lecture »

export default function LinkSessionsDialog({ open, link, documentName, recipient, onClose }) {
  const { data: sessions = [], loading, error, staleError, load, setData } = useLoader(() => db.links.sessions(link.id), { initial: [] });
  const [busy, setBusy] = useState(null); // id de la session en cours de fermeture, ou « all »
  useEffect(() => { load(); }, [load, link.id]);
  useLiveRefresh(load, ["TrackingEvent", "ProtectedLink"], { enabled: open !== false });

  const list = Array.isArray(sessions) ? sessions : [];
  const who = (s) => s.name || s.email || "Lecteur";

  async function closeOne(s) {
    setBusy(s.id);
    try {
      await db.links.revokeSession(link.id, s.id);
      setData((prev) => (prev || []).filter((x) => x.id !== s.id));
      toast.success(`Session de ${who(s)} fermée : le lecteur est déconnecté.`);
    } catch (err) {
      toast.error(err?.message || "Fermeture de la session impossible.");
    } finally {
      setBusy(null);
    }
  }

  async function closeAll() {
    const ok = await confirmAction({
      title: "FERMER TOUTES LES SESSIONS",
      message: `${plural(list.length, "session de lecture ouverte", "sessions de lecture ouvertes")} sur ce lien ${list.length > 1 ? "seront fermées" : "sera fermée"}.`,
      detail: "Chaque lecteur est déconnecté immédiatement et devra s'identifier de nouveau pour rouvrir le document. Le lien lui-même reste actif : révoquez-le pour bloquer tout nouvel accès.",
      confirmLabel: "FERMER LES SESSIONS",
      variant: "danger",
    });
    if (!ok) return;
    setBusy("all");
    try {
      const r = await db.links.revokeAllSessions(link.id);
      const n = Number(r?.revoked) || 0;
      setData([]);
      toast.success(n > 0 ? `${plural(n, "session fermée", "sessions fermées")} : les lecteurs sont déconnectés.` : "Aucune session n'était encore ouverte.");
      load(true);
    } catch (err) {
      toast.error(err?.message || "Fermeture des sessions impossible.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="lg"
      eyebrow="◈ SESSIONS DE LECTURE"
      title={documentName || "Document protégé"}
      description="Fermer une session déconnecte immédiatement le lecteur : le document se referme sur son écran et il devra s'identifier de nouveau pour le rouvrir."
      footer={(
        <>
          <button type="button" onClick={onClose} className="btn-secondary" style={{ padding: "10px 16px" }}>TERMINER</button>
          <button type="button" onClick={closeAll} disabled={!list.length || busy !== null} className="btn-danger inline-flex items-center justify-center gap-2" style={{ padding: "10px 16px", opacity: !list.length || busy !== null ? 0.5 : 1 }}>
            <LogOut size={14} aria-hidden /> {busy === "all" ? "FERMETURE EN COURS" : "FERMER TOUTES LES SESSIONS"}
          </button>
        </>
      )}
    >
      {recipient && (
        <p className="label-tech mb-3">Destinataire du lien : <span style={{ color: "var(--text-primary)" }}>{recipient}</span></p>
      )}

      {loading ? (
        <ul className="space-y-2" aria-hidden>
          {[0, 1].map((i) => (
            <li key={i} className="p-3 flex items-center gap-3" style={{ border: "1px solid var(--rv-border)", borderRadius: 4 }}>
              <Skeleton className="h-9 w-9 rounded-full flex-shrink-0" />
              <div className="flex-1 space-y-2"><Skeleton className="h-3 w-1/3" /><Skeleton className="h-3 w-2/3" /></div>
              <Skeleton className="h-8 w-20" />
            </li>
          ))}
        </ul>
      ) : error ? (
        <ErrorState compact error={error} onRetry={() => load()} title="SESSIONS INDISPONIBLES" />
      ) : (
        <div className="space-y-3">
          <RefreshNotice error={staleError} onRetry={() => load(true)} />
          {list.length === 0 ? (
            <div className="p-6 text-center" style={{ background: "var(--bg-base)", border: "1px solid var(--rv-border)", borderRadius: 4 }}>
              <Users size={22} aria-hidden className="mx-auto" style={{ color: "var(--text-muted)" }} />
              <p className="font-display text-[12px] uppercase tracking-[0.12em] mt-3" style={{ color: "var(--text-primary)" }}>Aucune session ouverte</p>
              <p className="font-body text-[13px] mt-1" style={{ color: "var(--text-secondary)" }}>
                Personne ne lit ce document en ce moment. Les sessions apparaissent ici dès qu'un lecteur ouvre le lien.
              </p>
            </div>
          ) : (
            <ul className="space-y-2" aria-label="Sessions ouvertes">
              {list.map((s) => {
                const active = Date.now() - new Date(s.last_seen_at).getTime() < ACTIVE_MS;
                return (
                  <li key={s.id} className="p-3 md:p-4" style={{ background: "var(--bg-card)", border: "1px solid var(--rv-border)", borderRadius: 4 }}>
                    <div className="flex items-start gap-3 flex-wrap sm:flex-nowrap">
                      <span className="flex items-center justify-center flex-shrink-0 font-display text-[13px]" aria-hidden
                        style={{ width: 36, height: 36, borderRadius: 18, background: "var(--gold-subtle)", border: "1px solid var(--border-strong)", color: "var(--gold-dark)" }}>
                        {who(s)[0]?.toUpperCase() || "?"}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-body text-[14px] truncate" style={{ color: "var(--text-primary)" }}>{who(s)}</span>
                          <StatusChip tone={active ? "emerald" : "muted"}>{active ? "EN LECTURE" : "INACTIVE"}</StatusChip>
                        </div>
                        {s.email && s.name && <div className="font-body text-[12px] truncate" style={{ color: "var(--text-secondary)" }}>{s.email}</div>}
                        <dl className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 font-body text-[12px]" style={{ color: "var(--text-secondary)" }}>
                          <div className="flex items-center gap-1.5 min-w-0">
                            <dt><MonitorSmartphone size={12} aria-hidden /><span className="sr-only">Appareil</span></dt>
                            <dd className="truncate">{s.device || "Appareil non identifié"}</dd>
                          </div>
                          <div className="flex items-center gap-1.5 min-w-0">
                            <dt><Globe size={12} aria-hidden /><span className="sr-only">Adresse IP</span></dt>
                            <dd className="truncate font-mono">{s.ip || "IP non disponible"}</dd>
                          </div>
                          <div className="flex items-center gap-1.5 min-w-0">
                            <dt><Clock size={12} aria-hidden /><span className="sr-only">Ouverture</span></dt>
                            <dd className="truncate">Ouverte le {formatDateTime(s.created_at)}, active {relativeTime(s.last_seen_at)}</dd>
                          </div>
                          <div className="flex items-center gap-1.5 min-w-0">
                            <dt><Hourglass size={12} aria-hidden /><span className="sr-only">Expiration</span></dt>
                            <dd className="truncate">Expire {relativeTime(s.expires_at)}</dd>
                          </div>
                        </dl>
                      </div>
                      <button type="button" onClick={() => closeOne(s)} disabled={busy !== null}
                        className="btn-danger inline-flex items-center gap-1.5 w-full sm:w-auto justify-center"
                        style={{ padding: "7px 12px", fontSize: 11, opacity: busy !== null && busy !== s.id ? 0.5 : 1 }}
                        aria-label={`Fermer la session de ${who(s)}`}>
                        <LogOut size={13} aria-hidden /> {busy === s.id ? "FERMETURE" : "FERMER"}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </Dialog>
  );
}
