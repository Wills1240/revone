import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, Bell, Check, CheckCheck, Clock, Eye, Info, ShieldCheck, Trash2, List } from "lucide-react";
import { toast } from "sonner";
import { db } from "@/api/client";
import { useCollaboratorFiles } from "@/hooks/useCollaboratorFiles";
import { isIncident, notifyChanged, timeAgo } from "@/lib/alertTypes";
import { useLiveRefresh } from "@/lib/realtime";
import { confirmAction } from "@/lib/confirmDialog";
import { formatDateTime } from "@/lib/format";
import { TabBar, SlideSwitch } from "@/components/revone/SlideTabs";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/revone/PageState";
import StatTile from "@/components/lists/StatTile";
import StatusChip from "@/components/lists/StatusChip";
import RefreshNotice from "@/components/lists/RefreshNotice";
import { useLoader } from "@/components/lists/useLoader";
import { runBatch, plural } from "@/components/lists/batch";

const FILTERS = ["all", "unread", "critical"];
const SEVERITY = {
  critical: { tone: "crimson", label: "CRITIQUE", color: "var(--crimson)", icon: AlertTriangle },
  warning: { tone: "amber", label: "AVERTISSEMENT", color: "var(--amber)", icon: AlertTriangle },
  info: { tone: "muted", label: "INFORMATION", color: "var(--text-muted)", icon: Info },
};
const severityOf = (a) => SEVERITY[a.severity] || SEVERITY.info;

const fetchIncidents = async () => (await db.entities.Alert.list("-created_date", 200)).filter(isIncident);

export default function Alerts() {
  const [filter, setFilter] = useState("all");
  const [busy, setBusy] = useState(false);
  const { me, collaboratedFileIds } = useCollaboratorFiles();
  // Les notifications (demandes, invitations, validations) ont leur propre espace : seuls les incidents sont chargés.
  const { data: items = [], loading, error, staleError, load, setData: setItems } = useLoader(fetchIncidents, { initial: [] });
  useEffect(() => { load(); }, [load]);
  useLiveRefresh(load, ["Alert"]);

  // Incidents des documents possédés ou suivis en tant qu'associé
  const visible = useMemo(() => (me
    ? items.filter((a) => a.owner_id === me.id || (a.file_id && collaboratedFileIds.includes(a.file_id)))
    : items), [items, me, collaboratedFileIds]);
  const unreadCount = visible.filter((a) => !a.is_read).length;
  const criticalCount = visible.filter((a) => a.severity === "critical").length;
  const listFor = (f) => visible.filter((a) => (f === "unread" ? !a.is_read : f === "critical" ? a.severity === "critical" : true));

  async function markRead(a) {
    try {
      await db.entities.Alert.update(a.id, { is_read: true });
      setItems((p) => p.map((x) => (x.id === a.id ? { ...x, is_read: true } : x)));
      notifyChanged();
    } catch (err) {
      toast.error(err?.message || "Impossible de marquer l'incident comme lu.");
    }
  }

  async function markAllRead() {
    setBusy(true);
    const { done, failed, error: err } = await runBatch(visible.filter((a) => !a.is_read), (a) => db.entities.Alert.update(a.id, { is_read: true }));
    const ids = new Set(done.map((a) => a.id));
    setItems((p) => p.map((a) => (ids.has(a.id) ? { ...a, is_read: true } : a)));
    notifyChanged();
    setBusy(false);
    if (failed) toast.error(`${plural(failed, "incident n'a pas pu", "incidents n'ont pas pu")} être marqué${failed > 1 ? "s" : ""} comme lu${failed > 1 ? "s" : ""}.`, { description: err?.message });
    else toast.success("Tous les incidents sont marqués comme lus.");
  }

  async function remove(target, one) {
    const sets = {
      one: one ? [one] : [],
      unread: visible.filter((a) => !a.is_read),
      critical: visible.filter((a) => a.severity === "critical"),
      all: visible,
    };
    const list = sets[target] || [];
    if (!list.length) return;
    const copy = {
      one: { title: "SUPPRIMER L'INCIDENT", message: `L'incident « ${one?.title || "sans titre"} » sera retiré de la liste.` },
      unread: { title: "SUPPRIMER LES INCIDENTS NON LUS", message: `${plural(list.length, "incident non lu sera supprimé", "incidents non lus seront supprimés")}.` },
      critical: { title: "SUPPRIMER LES INCIDENTS CRITIQUES", message: `${plural(list.length, "incident critique sera supprimé", "incidents critiques seront supprimés")}.` },
      all: { title: "SUPPRIMER TOUS LES INCIDENTS", message: `Les ${plural(list.length, "incident affiché", "incidents affichés")} ${list.length > 1 ? "seront supprimés" : "sera supprimé"}.` },
    }[target];
    const ok = await confirmAction({
      ...copy,
      detail: "Action irréversible. Le journal de traçabilité des documents n'est pas modifié : seuls les avis d'incident disparaissent.",
      confirmLabel: "SUPPRIMER",
      variant: "danger",
    });
    if (!ok) return;
    setBusy(true);
    const { done, failed, error: err } = await runBatch(list, (a) => db.entities.Alert.delete(a.id));
    const ids = new Set(done.map((a) => a.id));
    setItems((p) => p.filter((a) => !ids.has(a.id)));
    notifyChanged();
    setBusy(false);
    if (failed) toast.error(`${plural(failed, "suppression a échoué", "suppressions ont échoué")}.`, { description: err?.message });
    else toast.success(done.length > 1 ? plural(done.length, "incident supprimé", "incidents supprimés") : "Incident supprimé");
  }

  if (loading) return <PageSkeleton stats={3} rows={6} label="Chargement des incidents" />;

  const tabs = [
    { value: "all", label: `TOUS (${visible.length})`, icon: List },
    { value: "unread", label: `NON LUS (${unreadCount})`, icon: Eye },
    { value: "critical", label: `CRITIQUES (${criticalCount})`, icon: AlertTriangle },
  ];

  function renderList(f) {
    const list = listFor(f);
    if (!list.length) {
      return f === "all" ? (
        <EmptyState icon={ShieldCheck} title="AUCUN INCIDENT"
          text="Aucune capture, copie, impression non autorisée ni tentative d'accès suspecte n'a été détectée sur vos documents. Les demandes, invitations et validations de code sont dans les notifications."
          action={<Link to="/notifications" className="btn-secondary inline-flex items-center gap-2"><Bell size={14} aria-hidden /> VOIR LES NOTIFICATIONS</Link>} />
      ) : (
        <EmptyState icon={CheckCheck} title={f === "unread" ? "TOUT EST LU" : "AUCUN INCIDENT CRITIQUE"}
          text={f === "unread" ? "Vous avez pris connaissance de tous les incidents." : "Aucun incident n'a été classé critique sur vos documents."}
          action={<button type="button" onClick={() => setFilter("all")} className="btn-secondary">AFFICHER TOUS LES INCIDENTS</button>} />
      );
    }
    return (
      <div role="tabpanel" aria-label={tabs.find((t) => t.value === f)?.label}>
        <ul className="rv-card overflow-hidden">
          {list.map((a) => <IncidentRow key={a.id} a={a} onRead={markRead} onDelete={(x) => remove("one", x)} disabled={busy} />)}
        </ul>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between flex-wrap gap-3">
        <div>
          <p className="label-tech mb-2">SÉCURITÉ : FRAUDES ET TENTATIVES BLOQUÉES</p>
          <h1 className="font-display text-[24px] md:text-[28px]" style={{ color: "var(--text-primary)" }}>INCIDENTS</h1>
          <p className="font-body text-[13px] mt-1 max-w-2xl" style={{ color: "var(--text-secondary)" }}>
            Captures d'écran, copies, impressions sans code et tentatives d'accès suspectes détectées sur vos documents, en temps réel.
          </p>
        </div>
        {!error && visible.length > 0 && (
          <div className="flex items-center gap-2 flex-wrap">
            {unreadCount > 0 && (
              <button type="button" onClick={markAllRead} disabled={busy} className="btn-secondary inline-flex items-center gap-2" style={{ padding: "9px 14px", fontSize: 11 }}>
                <CheckCheck size={14} aria-hidden /> TOUT MARQUER LU
              </button>
            )}
            {unreadCount > 0 && (
              <button type="button" onClick={() => remove("unread")} disabled={busy} className="btn-secondary inline-flex items-center gap-2" style={{ padding: "9px 14px", fontSize: 11 }}>
                <Trash2 size={13} aria-hidden /> SUPPRIMER LES NON LUS
              </button>
            )}
            {criticalCount > 0 && (
              <button type="button" onClick={() => remove("critical")} disabled={busy} className="btn-danger inline-flex items-center gap-2" style={{ padding: "9px 14px", fontSize: 11 }}>
                <Trash2 size={13} aria-hidden /> SUPPRIMER LES CRITIQUES
              </button>
            )}
            <button type="button" onClick={() => remove("all")} disabled={busy} className="btn-danger inline-flex items-center gap-2" style={{ padding: "9px 14px", fontSize: 11 }}>
              <Trash2 size={13} aria-hidden /> TOUT SUPPRIMER
            </button>
          </div>
        )}
      </div>

      {error ? <ErrorState error={error} onRetry={() => load()} title="INCIDENTS INDISPONIBLES" /> : (
        <>
          <RefreshNotice error={staleError} onRetry={() => load(true)} />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 md:gap-4">
            <StatTile label="TOTAL" value={visible.length} icon={Bell} />
            <StatTile label="NON LUS" value={unreadCount} icon={Eye} tone={unreadCount ? "gold" : undefined} />
            <StatTile label="CRITIQUES" value={criticalCount} icon={AlertTriangle} tone={criticalCount ? "crimson" : undefined} />
          </div>

          <div className="overflow-x-auto -mx-1 px-1 pb-1" data-no-swipe>
            <TabBar label="Filtrer les incidents" items={tabs} value={filter} onChange={setFilter} />
          </div>

          <SlideSwitch value={filter} order={FILTERS} render={renderList} />
        </>
      )}
    </div>
  );
}

function IncidentRow({ a, onRead, onDelete, disabled }) {
  const s = severityOf(a);
  const unread = !a.is_read;
  const Icon = s.icon;
  return (
    // Un clic sur la ligne la marque comme lue (raccourci souris) ; le bouton dédié reste l'accès clavier.
    <li onClick={() => { if (unread) onRead(a); }} className={`group p-4 md:p-5 transition-colors hover:bg-[var(--bg-hover)] ${unread ? "cursor-pointer" : ""}`}
      style={{ borderBottom: "1px solid var(--separator)" }}>
      <div className="flex items-start gap-3 md:gap-4">
        <Icon size={18} aria-hidden style={{ color: s.color, marginTop: 2, flexShrink: 0 }} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap mb-1">
            <h3 className="font-display text-[13px]" style={{ color: unread ? "var(--text-primary)" : "var(--text-secondary)" }}>{a.title || "Incident"}</h3>
            <StatusChip tone={s.tone}>{s.label}</StatusChip>
            {unread && <StatusChip tone="gold">NON LU</StatusChip>}
          </div>
          {a.message && <p className="font-body text-[13px] mb-2 break-words" style={{ color: "var(--text-secondary)" }}>{a.message}</p>}
          <p className="label-tech inline-flex items-center gap-1.5">
            <Clock size={11} aria-hidden />
            <time dateTime={a.created_date}>{formatDateTime(a.created_date)}</time>
            <span aria-hidden className="inline-block w-1 h-1 rounded-full" style={{ background: "var(--text-muted)" }} /> {timeAgo(a.created_date)}
          </p>
        </div>
        <div className="flex items-center gap-1 flex-shrink-0">
          {unread && (
            <button type="button" onClick={(e) => { e.stopPropagation(); onRead(a); }} disabled={disabled} className="rv-iconbtn rv-press"
              aria-label={`Marquer l'incident « ${a.title || "sans titre"} » comme lu`} title="Marquer comme lu">
              <Check size={16} aria-hidden />
            </button>
          )}
          <button type="button" onClick={(e) => { e.stopPropagation(); onDelete(a); }} disabled={disabled} className="rv-iconbtn rv-press"
            style={{ color: "var(--crimson)" }} aria-label={`Supprimer l'incident « ${a.title || "sans titre"} »`} title="Supprimer">
            <Trash2 size={15} aria-hidden />
          </button>
        </div>
      </div>
    </li>
  );
}
