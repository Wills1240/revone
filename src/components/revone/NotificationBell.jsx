import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Bell, BellDot, CheckCheck, ChevronRight, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { db } from "@/api/client";
import { isNotification, routeFor, notifyChanged } from "@/lib/alertTypes";
import { useLiveRefresh } from "@/lib/realtime";
import { TabBar, SlideSwitch } from "./SlideTabs";
import { ErrorState, Skeleton } from "./PageState";
import NotificationItem from "./NotificationItem";
import { HeaderPopover, GlideList } from "./HeaderPopover";
import { useLoader } from "@/components/lists/useLoader";
import { runBatch } from "@/components/lists/batch";
import { tr } from "@/i18n";

const TABS = [{ value: "all", label: tr("TOUTES"), icon: Bell }, { value: "unread", label: tr("NON LUES"), icon: BellDot }];
const fetchNotifications = async () => (await db.entities.Alert.list("-created_date", 100)).filter(isNotification);

// Cloche : notifications de la vie du compte (hors incidents de sécurité, qui ont leur propre espace).
// Chargée à l'ouverture, puis tenue à jour en temps réel tant que le panneau reste ouvert.
export default function NotificationBell({ unread = 0 }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState("all");
  const { data: items = [], loading, error, staleError, load, setData: setItems } = useLoader(fetchNotifications, { initial: [] });
  const buttonRef = useRef(null);
  const panelId = `bell-${useId().replace(/:/g, "")}`;

  useEffect(() => { if (open) load(true); }, [open, load]);
  useLiveRefresh(load, ["Alert"], { enabled: open });

  const close = useCallback(() => setOpen(false), []);
  // Le focus entre dans le panneau à l'ouverture (Échap et clic extérieur sont gérés par HeaderPopover)
  useEffect(() => { if (open) window.setTimeout(() => document.getElementById(panelId)?.querySelector("button, a")?.focus({ preventScroll: true }), 60); }, [open, panelId]);

  async function openItem(a) {
    if (!a.is_read) {
      try {
        await db.entities.Alert.update(a.id, { is_read: true });
        setItems((p) => p.map((x) => (x.id === a.id ? { ...x, is_read: true } : x)));
        notifyChanged();
      } catch (err) {
        toast.error(err?.message || tr("Impossible de marquer la notification comme lue."));
      }
    }
    setOpen(false);
    const to = routeFor(a);
    if (to) navigate(to);
  }

  async function readAll() {
    const { done, failed, error: err } = await runBatch(items.filter((a) => !a.is_read), (a) => db.entities.Alert.update(a.id, { is_read: true }));
    const ids = new Set(done.map((a) => a.id));
    setItems((p) => p.map((a) => (ids.has(a.id) ? { ...a, is_read: true } : a)));
    notifyChanged();
    if (failed) toast.error(tr("Certaines notifications n'ont pas pu être marquées comme lues."), { description: err?.message });
  }

  function renderList(t) {
    const shown = (t === "unread" ? items.filter((a) => !a.is_read) : items).slice(0, 8);
    if (!shown.length) {
      return (
        <div className="p-8 text-center">
          <Bell size={24} aria-hidden className="mx-auto mb-2" style={{ color: "var(--text-muted)" }} />
          <p className="font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>
            {t === "unread" ? tr("Aucune notification non lue.") : tr("Aucune notification pour le moment. Les demandes, validations et invitations apparaîtront ici.")}
          </p>
        </div>
      );
    }
    return <GlideList role="tabpanel" aria-label={t === "unread" ? tr("Notifications non lues") : tr("Toutes les notifications")} activeKey={`${t}-${shown.length}`}>{shown.map((a) => <NotificationItem key={a.id} a={a} compact onClick={() => openItem(a)} />)}</GlideList>;
  }

  return (
    <div>
      <button ref={buttonRef} type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls={open ? panelId : undefined} aria-haspopup="dialog"
        aria-label={tr("Notifications{p0}", { p0: unread ? ` (${unread} non lue${unread > 1 ? "s" : ""})` : "" })}
        className="rv-iconbtn rv-press relative">
        <Bell size={19} aria-hidden />
        {unread > 0 && (
          <span aria-hidden className="absolute font-display" style={{ top: 0, right: -2, minWidth: 16, height: 16, borderRadius: 8, padding: "0 4px", background: "var(--gold)", color: "var(--on-gold)", fontSize: 9, fontWeight: 700, lineHeight: "16px", textAlign: "center" }}>
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>
      {/* Panneau fondu dans l'en-tête : apparaît réduit à son titre puis s'agrandit jusqu'à la taille des notifications */}
      <HeaderPopover open={open} onClose={close} anchorRef={buttonRef} id={panelId} label={tr("Notifications récentes")} width={400}>
        <div className="flex items-center justify-between gap-3 px-4 py-3" style={{ borderBottom: "1px solid var(--separator)" }}>
          <div>
            <div className="label-tech" style={{ color: "var(--gold-dark)" }}>{tr("NOTIFICATIONS")}</div>
            <div className="font-body text-[12px] mt-0.5" style={{ color: "var(--text-secondary)" }}>{unread > 0 ? tr("{p0} non lue{p1}", { p0: unread, p1: unread > 1 ? "s" : "" }) : tr("Tout est à jour")}</div>
          </div>
          {items.some((a) => !a.is_read) && (
            <button type="button" onClick={readAll} className="rv-press inline-flex items-center gap-1.5 px-2.5 py-1.5 font-display text-[10px] uppercase tracking-[0.1em]" style={{ color: "var(--gold-dark)", borderRadius: "var(--r-sm)" }}>
              <CheckCheck size={13} aria-hidden />{" "}{tr("TOUT LIRE")}</button>
          )}
        </div>
        <div className="px-3 pt-3 pb-2">
          <TabBar label={tr("Filtrer les notifications")} items={TABS} value={tab} onChange={setTab} className="w-full [&>button]:flex-1 [&>button]:justify-center" />
        </div>
        <div className="max-h-[min(420px,58vh)] overflow-y-auto overscroll-contain px-2 pb-2">
          {loading ? (
            <div aria-busy="true" aria-label={tr("Chargement des notifications")} role="status">
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex items-center gap-3 px-3 py-3">
                  <Skeleton className="h-8 w-8 rounded-full flex-shrink-0" />
                  <div className="flex-1 space-y-2"><Skeleton className="h-3 w-1/2" /><Skeleton className="h-3 w-4/5" /></div>
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="p-2"><ErrorState compact error={error} onRetry={() => load()} title={tr("NOTIFICATIONS INDISPONIBLES")} /></div>
          ) : (
            <>
              {staleError && (
                <div role="status" className="flex items-center gap-2 px-3 py-2 mb-1 font-body text-[12px]" style={{ background: "var(--amber-bg)", color: "var(--text-primary)", borderRadius: "var(--r-md)" }}>
                  <span className="flex-1">{tr("Actualisation impossible : liste peut-être incomplète.")}</span>
                  <button type="button" onClick={() => load(true)} className="rv-iconbtn" style={{ width: 28, height: 28 }} aria-label={tr("Réessayer l'actualisation")}><RefreshCw size={13} aria-hidden /></button>
                </div>
              )}
              <SlideSwitch value={tab} order={TABS.map((t) => t.value)} render={renderList} />
            </>
          )}
        </div>
        <Link to="/notifications" onClick={close} className="rv-press flex items-center justify-center gap-1.5 py-3 font-display text-[11px] uppercase tracking-[0.12em] focus-visible:[outline-offset:-2px]"
          style={{ color: "var(--gold-dark)", borderTop: "1px solid var(--separator)" }}>{tr("VOIR TOUTES LES NOTIFICATIONS")}{" "}<ChevronRight size={14} aria-hidden />
        </Link>
      </HeaderPopover>
    </div>
  );
}
