import { useEffect, useState } from "react";
import { LOCALE } from "@/i18n";
import { Link, useNavigate } from "react-router-dom";
import { Bell, BellDot, CheckCheck, ChevronRight, Eye, Mail, Settings, ShieldAlert, ShieldCheck, Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { db } from "@/api/client";
import { isNotification, groupOf, routeFor, notifyChanged } from "@/lib/alertTypes";
import { useLiveRefresh } from "@/lib/realtime";
import { confirmAction } from "@/lib/confirmDialog";
import { TabBar, SlideSwitch } from "@/components/revone/SlideTabs";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/revone/PageState";
import NotificationItem from "@/components/revone/NotificationItem";
import StatTile from "@/components/lists/StatTile";
import RefreshNotice from "@/components/lists/RefreshNotice";
import { useLoader } from "@/components/lists/useLoader";
import { runBatch, plural } from "@/components/lists/batch";
import { tr } from "@/i18n";

const FILTERS = [
  { value: "all", label: tr("TOUTES"), icon: Bell },
  { value: "unread", label: tr("NON LUES"), icon: BellDot },
  { value: "request", label: tr("DEMANDES"), icon: Mail },
  { value: "collaboration", label: tr("COLLABORATION"), icon: UserPlus },
  { value: "authorization", label: tr("AUTORISATIONS"), icon: ShieldCheck },
  { value: "activity", label: tr("ACTIVITÉ"), icon: Eye },
];
const ORDER = FILTERS.map((f) => f.value);

function dayLabel(d) {
  const t = new Date(d); const today = new Date(); const y = new Date(Date.now() - 86400000);
  if (t.toDateString() === today.toDateString()) return "AUJOURD'HUI";
  if (t.toDateString() === y.toDateString()) return "HIER";
  return t.toLocaleDateString(LOCALE, { weekday: "long", day: "numeric", month: "long" }).toUpperCase();
}

const fetchNotifications = async () => (await db.entities.Alert.list("-created_date", 500)).filter(isNotification);

// Centre de notifications : tout ce qui n'est PAS un incident de sécurité (ceux-ci sont dans « Incidents »).
export default function Notifications() {
  const navigate = useNavigate();
  const [filter, setFilter] = useState("all");
  const [busy, setBusy] = useState(false);
  const { data: items = [], loading, error, staleError, load, setData: setItems } = useLoader(fetchNotifications, { initial: [] });
  useEffect(() => { load(); }, [load]);
  useLiveRefresh(load, ["Alert"]);

  const unread = items.filter((a) => !a.is_read).length;
  const count = (g) => items.filter((a) => groupOf(a) === g).length;
  const countFor = (f) => (f === "all" ? items.length : f === "unread" ? unread : count(f));
  const listFor = (f) => items.filter((a) => (f === "all" ? true : f === "unread" ? !a.is_read : groupOf(a) === f));

  async function open(a) {
    if (!a.is_read) {
      try {
        await db.entities.Alert.update(a.id, { is_read: true });
        setItems((p) => p.map((x) => (x.id === a.id ? { ...x, is_read: true } : x)));
        notifyChanged();
      } catch (err) {
        toast.error(err?.message || tr("Impossible de marquer la notification comme lue."));
      }
    }
    const to = routeFor(a);
    if (to) navigate(to);
  }

  async function readAll() {
    setBusy(true);
    const { done, failed, error: err } = await runBatch(items.filter((a) => !a.is_read), (a) => db.entities.Alert.update(a.id, { is_read: true }));
    const ids = new Set(done.map((a) => a.id));
    setItems((p) => p.map((a) => (ids.has(a.id) ? { ...a, is_read: true } : a)));
    notifyChanged();
    setBusy(false);
    if (failed) toast.error(tr("{p0} être marquée{p1} comme lue{p2}.", { p0: plural(failed, tr("notification n'a pas pu"), tr("notifications n'ont pas pu")), p1: failed > 1 ? "s" : "", p2: failed > 1 ? "s" : "" }), { description: err?.message });
    else toast.success(tr("Toutes les notifications sont lues."));
  }

  async function remove(a) {
    try {
      await db.entities.Alert.delete(a.id);
      setItems((p) => p.filter((x) => x.id !== a.id));
      notifyChanged();
      toast.success(tr("Notification supprimée."));
    } catch (err) {
      toast.error(err?.message || tr("Suppression impossible."));
    }
  }

  async function clearRead() {
    const read = items.filter((a) => a.is_read);
    if (!read.length) return;
    const ok = await confirmAction({
      title: tr("SUPPRIMER LES NOTIFICATIONS LUES"),
      message: `${plural(read.length, tr("notification déjà lue sera supprimée"), tr("notifications déjà lues seront supprimées"))}.`,
      detail: tr("Action irréversible. Les notifications non lues sont conservées."),
      confirmLabel: tr("SUPPRIMER"),
      variant: "danger",
    });
    if (!ok) return;
    setBusy(true);
    const { done, failed, error: err } = await runBatch(read, (a) => db.entities.Alert.delete(a.id));
    const ids = new Set(done.map((a) => a.id));
    setItems((p) => p.filter((a) => !ids.has(a.id)));
    notifyChanged();
    setBusy(false);
    if (failed) toast.error(`${plural(failed, tr("suppression a échoué"), tr("suppressions ont échoué"))}.`, { description: err?.message });
    else toast.success(`${plural(done.length, tr("notification supprimée"), tr("notifications supprimées"))}.`);
  }

  if (loading) return <PageSkeleton stats={4} rows={6} label={tr("Chargement des notifications")} />;

  const tabs = FILTERS.map((f) => ({ ...f, label: `${f.label} (${countFor(f.value)})` }));

  function renderList(f) {
    const list = listFor(f);
    if (!list.length) {
      if (f === "all") {
        return (
          <EmptyState icon={Bell} title={tr("AUCUNE NOTIFICATION")}
            text={tr("Vous serez prévenu ici des demandes d'accès, des validations de code, des invitations à collaborer et des premières lectures de vos documents.")}
            action={<Link to="/settings?section=notifications" className="btn-secondary inline-flex items-center gap-2"><Settings size={14} aria-hidden />{" "}{tr("RÉGLER LES NOTIFICATIONS")}</Link>} />
        );
      }
      const label = FILTERS.find((x) => x.value === f)?.label || "";
      return (
        <EmptyState icon={f === "unread" ? CheckCheck : Bell} title={f === "unread" ? tr("TOUT EST LU") : tr("RIEN DANS « {p0} »", { p0: label })}
          text={f === "unread" ? tr("Vous avez pris connaissance de toutes vos notifications.") : tr("Aucune notification de ce type pour le moment.")}
          action={<button type="button" onClick={() => setFilter("all")} className="btn-secondary">{tr("AFFICHER TOUTES LES NOTIFICATIONS")}</button>} />
      );
    }
    const groups = new Map();
    for (const a of list) {
      const k = dayLabel(a.created_date);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(a);
    }
    return (
      <div role="tabpanel" aria-label={FILTERS.find((x) => x.value === f)?.label} className="space-y-5">
        {[...groups.entries()].map(([day, rows]) => (
          <section key={day} aria-label={day}>
            <h2 className="label-tech mb-2 px-1">{day}</h2>
            <div className="rv-card overflow-hidden">
              {rows.map((a) => (
                <NotificationItem key={a.id} a={a} onClick={() => open(a)}
                  right={(
                    <button type="button" onClick={() => remove(a)} className="rv-iconbtn rv-press md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 focus-visible:opacity-100"
                      style={{ color: "var(--crimson)" }} aria-label={tr("Supprimer la notification « {p0} »", { p0: a.title })} title={tr("Supprimer")}>
                      <Trash2 size={14} aria-hidden />
                    </button>
                  )} />
              ))}
            </div>
          </section>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between flex-wrap gap-3">
        <div>
          <p className="label-tech mb-2">{tr("VIE DU COMPTE")}</p>
          <h1 className="font-display text-[24px] md:text-[28px]" style={{ color: "var(--text-primary)" }}>{tr("NOTIFICATIONS")}</h1>
          <p className="font-body text-[13px] mt-1" style={{ color: "var(--text-secondary)" }}>{tr("Demandes, validations de code, collaboration et activité de lecture.")}</p>
        </div>
        {!error && (
          <div className="flex gap-2 flex-wrap">
            {unread > 0 && (
              <button type="button" onClick={readAll} disabled={busy} className="btn-secondary inline-flex items-center gap-2" style={{ padding: "9px 14px", fontSize: 11 }}>
                <CheckCheck size={14} aria-hidden />{" "}{tr("TOUT MARQUER LU")}</button>
            )}
            {items.some((a) => a.is_read) && (
              <button type="button" onClick={clearRead} disabled={busy} className="btn-danger inline-flex items-center gap-2" style={{ padding: "9px 14px", fontSize: 11 }}>
                <Trash2 size={13} aria-hidden />{" "}{tr("SUPPRIMER LES LUES")}</button>
            )}
          </div>
        )}
      </div>

      <Link to="/alerts" className="rv-card rv-card-press flex items-center gap-3 p-4">
        <ShieldAlert size={18} aria-hidden style={{ color: "var(--crimson)", flexShrink: 0 }} />
        <div className="flex-1 min-w-0">
          <div className="font-display text-[12px]" style={{ color: "var(--text-primary)" }}>{tr("INCIDENTS DE SÉCURITÉ")}</div>
          <div className="font-body text-[12px]" style={{ color: "var(--text-secondary)" }}>{tr("Captures d'écran, copies, impressions sans code et tentatives d'accès suspectes sont regroupées dans l'espace Incidents.")}</div>
        </div>
        <ChevronRight size={18} aria-hidden style={{ color: "var(--crimson)", flexShrink: 0 }} />
      </Link>

      {error ? <ErrorState error={error} onRetry={() => load()} title={tr("NOTIFICATIONS INDISPONIBLES")} /> : (
        <>
          <RefreshNotice error={staleError} onRetry={() => load(true)} />

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
            <StatTile label={tr("TOTAL")} value={items.length} icon={Bell} />
            <StatTile label={tr("NON LUES")} value={unread} icon={BellDot} tone={unread ? "gold" : undefined} />
            <StatTile label={tr("DEMANDES")} value={count("request")} icon={Mail} />
            <StatTile label={tr("COLLABORATION")} value={count("collaboration")} icon={UserPlus} />
          </div>

          <div className="overflow-x-auto -mx-1 px-1 pb-1" data-no-swipe>
            <TabBar label={tr("Filtrer les notifications")} items={tabs} value={filter} onChange={setFilter} />
          </div>

          <SlideSwitch value={filter} order={ORDER} render={renderList} />
        </>
      )}
    </div>
  );
}
