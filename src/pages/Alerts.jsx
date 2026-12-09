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
import { tr } from "@/i18n";

const FILTERS = ["all", "unread", "critical"];
const SEVERITY = {
  critical: { tone: "crimson", label: tr("CRITIQUE"), color: "var(--crimson)", icon: AlertTriangle },
  warning: { tone: "amber", label: tr("AVERTISSEMENT"), color: "var(--amber)", icon: AlertTriangle },
  info: { tone: "muted", label: tr("INFORMATION"), color: "var(--text-muted)", icon: Info },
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
      toast.error(err?.message || tr("Impossible de marquer l'incident comme lu."));
    }
  }

  async function markAllRead() {
    setBusy(true);
    const { done, failed, error: err } = await runBatch(visible.filter((a) => !a.is_read), (a) => db.entities.Alert.update(a.id, { is_read: true }));
    const ids = new Set(done.map((a) => a.id));
    setItems((p) => p.map((a) => (ids.has(a.id) ? { ...a, is_read: true } : a)));
    notifyChanged();
    setBusy(false);
    if (failed) toast.error(tr("{p0} être marqué{p1} comme lu{p2}.", { p0: plural(failed, tr("incident n'a pas pu"), tr("incidents n'ont pas pu")), p1: failed > 1 ? "s" : "", p2: failed > 1 ? "s" : "" }), { description: err?.message });
    else toast.success(tr("Tous les incidents sont marqués comme lus."));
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
      one: { title: tr("SUPPRIMER L'INCIDENT"), message: tr("L'incident « {p0} » sera retiré de la liste.", { p0: one?.title || tr("sans titre") }) },
      unread: { title: tr("SUPPRIMER LES INCIDENTS NON LUS"), message: `${plural(list.length, tr("incident non lu sera supprimé"), tr("incidents non lus seront supprimés"))}.` },
      critical: { title: tr("SUPPRIMER LES INCIDENTS CRITIQUES"), message: `${plural(list.length, tr("incident critique sera supprimé"), tr("incidents critiques seront supprimés"))}.` },
      all: { title: tr("SUPPRIMER TOUS LES INCIDENTS"), message: tr("Les {p0} {p1}.", { p0: plural(list.length, tr("incident affiché"), tr("incidents affichés")), p1: list.length > 1 ? tr("seront supprimés") : tr("sera supprimé") }) },
    }[target];
    const ok = await confirmAction({
      ...copy,
      detail: tr("Action irréversible. Le journal de traçabilité des documents n'est pas modifié : seuls les avis d'incident disparaissent."),
      confirmLabel: tr("SUPPRIMER"),
      variant: "danger",
    });
    if (!ok) return;
    setBusy(true);
    const { done, failed, error: err } = await runBatch(list, (a) => db.entities.Alert.delete(a.id));
    const ids = new Set(done.map((a) => a.id));
    setItems((p) => p.filter((a) => !ids.has(a.id)));
    notifyChanged();
    setBusy(false);
    if (failed) toast.error(`${plural(failed, tr("suppression a échoué"), tr("suppressions ont échoué"))}.`, { description: err?.message });
    else toast.success(done.length > 1 ? plural(done.length, tr("incident supprimé"), tr("incidents supprimés")) : tr("Incident supprimé"));
  }

  if (loading) return <PageSkeleton stats={3} rows={6} label={tr("Chargement des incidents")} />;

  const tabs = [
    { value: "all", label: tr("TOUS ({p0})", { p0: visible.length }), icon: List },
    { value: "unread", label: tr("NON LUS ({p0})", { p0: unreadCount }), icon: Eye },
    { value: "critical", label: tr("CRITIQUES ({p0})", { p0: criticalCount }), icon: AlertTriangle },
  ];

  function renderList(f) {
    const list = listFor(f);
    if (!list.length) {
      return f === "all" ? (
        <EmptyState icon={ShieldCheck} title={tr("AUCUN INCIDENT")}
          text={tr("Aucune capture, copie, impression non autorisée ni tentative d'accès suspecte n'a été détectée sur vos documents. Les demandes, invitations et validations de code sont dans les notifications.")}
          action={<Link to="/notifications" className="btn-secondary inline-flex items-center gap-2"><Bell size={14} aria-hidden />{" "}{tr("VOIR LES NOTIFICATIONS")}</Link>} />
      ) : (
        <EmptyState icon={CheckCheck} title={f === "unread" ? tr("TOUT EST LU") : tr("AUCUN INCIDENT CRITIQUE")}
          text={f === "unread" ? tr("Vous avez pris connaissance de tous les incidents.") : tr("Aucun incident n'a été classé critique sur vos documents.")}
          action={<button type="button" onClick={() => setFilter("all")} className="btn-secondary">{tr("AFFICHER TOUS LES INCIDENTS")}</button>} />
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
          <p className="label-tech mb-2">{tr("SÉCURITÉ : FRAUDES ET TENTATIVES BLOQUÉES")}</p>
          <h1 className="font-display text-[24px] md:text-[28px]" style={{ color: "var(--text-primary)" }}>{tr("INCIDENTS")}</h1>
          <p className="font-body text-[13px] mt-1 max-w-2xl" style={{ color: "var(--text-secondary)" }}>{tr("Captures d'écran, copies, impressions sans code et tentatives d'accès suspectes détectées sur vos documents, en temps réel.")}</p>
        </div>
        {!error && visible.length > 0 && (
          <div className="flex items-center gap-2 flex-wrap">
            {unreadCount > 0 && (
              <button type="button" onClick={markAllRead} disabled={busy} className="btn-secondary inline-flex items-center gap-2" style={{ padding: "9px 14px", fontSize: 11 }}>
                <CheckCheck size={14} aria-hidden />{" "}{tr("TOUT MARQUER LU")}</button>
            )}
            {unreadCount > 0 && (
              <button type="button" onClick={() => remove("unread")} disabled={busy} className="btn-secondary inline-flex items-center gap-2" style={{ padding: "9px 14px", fontSize: 11 }}>
                <Trash2 size={13} aria-hidden />{" "}{tr("SUPPRIMER LES NON LUS")}</button>
            )}
            {criticalCount > 0 && (
              <button type="button" onClick={() => remove("critical")} disabled={busy} className="btn-danger inline-flex items-center gap-2" style={{ padding: "9px 14px", fontSize: 11 }}>
                <Trash2 size={13} aria-hidden />{" "}{tr("SUPPRIMER LES CRITIQUES")}</button>
            )}
            <button type="button" onClick={() => remove("all")} disabled={busy} className="btn-danger inline-flex items-center gap-2" style={{ padding: "9px 14px", fontSize: 11 }}>
              <Trash2 size={13} aria-hidden />{" "}{tr("TOUT SUPPRIMER")}</button>
          </div>
        )}
      </div>

      {error ? <ErrorState error={error} onRetry={() => load()} title={tr("INCIDENTS INDISPONIBLES")} /> : (
        <>
          <RefreshNotice error={staleError} onRetry={() => load(true)} />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 md:gap-4">
            <StatTile label={tr("TOTAL")} value={visible.length} icon={Bell} />
            <StatTile label={tr("NON LUS")} value={unreadCount} icon={Eye} tone={unreadCount ? "gold" : undefined} />
            <StatTile label={tr("CRITIQUES")} value={criticalCount} icon={AlertTriangle} tone={criticalCount ? "crimson" : undefined} />
          </div>

          <div className="overflow-x-auto -mx-1 px-1 pb-1" data-no-swipe>
            <TabBar label={tr("Filtrer les incidents")} items={tabs} value={filter} onChange={setFilter} />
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
            <h3 className="font-display text-[13px]" style={{ color: unread ? "var(--text-primary)" : "var(--text-secondary)" }}>{a.title || tr("Incident")}</h3>
            <StatusChip tone={s.tone}>{s.label}</StatusChip>
            {unread && <StatusChip tone="gold">{tr("NON LU")}</StatusChip>}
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
              aria-label={tr("Marquer l'incident « {p0} » comme lu", { p0: a.title || tr("sans titre") })} title={tr("Marquer comme lu")}>
              <Check size={16} aria-hidden />
            </button>
          )}
          <button type="button" onClick={(e) => { e.stopPropagation(); onDelete(a); }} disabled={disabled} className="rv-iconbtn rv-press"
            style={{ color: "var(--crimson)" }} aria-label={tr("Supprimer l'incident « {p0} »", { p0: a.title || tr("sans titre") })} title={tr("Supprimer")}>
            <Trash2 size={15} aria-hidden />
          </button>
        </div>
      </div>
    </li>
  );
}
