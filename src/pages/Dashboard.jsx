// Salle de contrôle : vue d'ensemble en temps réel (flux SSE, aucun sondage), activité sur 7 jours, carte des
// consultations, journal en direct et parcours de premiers pas.
import { db } from '@/api/client';

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, FileText, Link2, Eye, AlertTriangle, Activity } from "lucide-react";

import { useAuth } from "@/lib/AuthContext";
import { useLiveRefresh } from "@/lib/realtime";
import { confirmAction } from "@/lib/confirmDialog";
import { PageSkeleton, ErrorState, EmptyState } from "@/components/revone/PageState";
import KpiTile from "@/components/dashboard/KpiTile";
import LiveBadge from "@/components/dashboard/LiveBadge";
import ActivityChart, { CHART_DAYS } from "@/components/dashboard/ActivityChart";
import GeoMap from "@/components/dashboard/GeoMap";
import LiveJournal from "@/components/dashboard/LiveJournal";
import IncidentsPanel from "@/components/dashboard/IncidentsPanel";
import Onboarding from "@/components/dashboard/Onboarding";
import { useClock } from "@/components/dashboard/hooks";
import { eventMeta, placeLabel, readerOf, formatInt } from "@/components/dashboard/eventMeta";
import { tr } from "@/i18n";

const LIVE_ENTITIES = ["TrackingEvent", "Alert", "TrackedFile", "ProtectedLink", "AccessRequest"];
const JOURNAL_SIZE = 12;
const WEEK_LIMIT = 5000;
const INCIDENTS_SHOWN = 3;

const asList = (r) => (Array.isArray(r) ? r : r?.items || []);
// Début du premier des 7 jours calendaires affichés (minuit, heure locale)
function weekStartIso() {
  const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (CHART_DAYS - 1));
  return d.toISOString();
}

function announceFor(fresh, linksById) {
  if (!fresh.length) return "";
  if (fresh.length > 1) return tr("{p0} nouveaux événements dans le journal.", { p0: fresh.length });
  const e = fresh[0];
  const who = readerOf(linksById.get(e.link_id)).label;
  const where = placeLabel(e);
  return tr("Nouvel événement : {p0}{p1}{p2}.", { p0: eventMeta(e).label, p1: who ? `, ${who}` : "", p2: where ? `, ${where}` : "" });
}

function Header({ updatedAt }) {
  return (
    <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <p className="label-tech mb-2">{tr("SALLE DE CONTRÔLE EN TEMPS RÉEL")}</p>
        <h1 className="font-display text-[20px] md:text-[28px]" style={{ color: "var(--text-primary)" }}>{tr("VUE D'ENSEMBLE")}</h1>
      </div>
      <div className="flex items-center gap-3 flex-wrap">
        <LiveBadge updatedAt={updatedAt} />
        <Link to="/files?action=protect" className="btn-primary inline-flex items-center flex-shrink-0" style={{ padding: "10px 14px" }}>
          <span className="inline-flex items-center gap-2"><Plus size={14} aria-hidden />{" "}{tr("PROTÉGER")}<span className="hidden sm:inline">{" "}{tr("UN DOCUMENT")}</span></span>
        </Link>
      </div>
    </header>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const userId = user?.id;
  const userMfa = !!user?.mfa_enabled;
  const queryClient = useQueryClient();
  const now = useClock(30_000);

  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [freshIds, setFreshIds] = useState(() => new Set());
  const [announce, setAnnounce] = useState("");
  const [onboarding, setOnboarding] = useState({ ok: false, profile: null, mfa: false });
  const [dismissing, setDismissing] = useState(false);

  const prevIdsRef = useRef(null);   // identifiants du journal au chargement précédent
  const busyRef = useRef(false);
  const pendingRef = useRef(false);  // un changement est arrivé pendant un chargement : on recharge juste après
  const hasDataRef = useRef(false);
  const dismissedRef = useRef(false);
  const mountedRef = useRef(true);
  const loadRef = useRef(null);
  useEffect(() => { mountedRef.current = true; return () => { mountedRef.current = false; }; }, []);

  // load(true) : rechargement silencieux (temps réel), sans squelette ; les données affichées restent en place.
  const load = useCallback(async (silent = false) => {
    if (!userId) return;
    if (busyRef.current) { pendingRef.current = true; return; }
    busyRef.current = true;
    if (!silent) setError(null);
    try {
      const [week, recent, files, links, activeLinks, views, incidentCount, incidents, profileRes] = await Promise.all([
        db.entities.TrackingEvent.filter({ created_date: { $gte: weekStartIso() } }, { sort: "-created_date", limit: WEEK_LIMIT }),
        db.entities.TrackingEvent.list("-created_date", JOURNAL_SIZE),
        db.entities.TrackedFile.count({}),
        db.entities.ProtectedLink.count({ kind: { $ne: "owner" } }),
        db.entities.ProtectedLink.count({ kind: { $ne: "owner" }, is_revoked: { $ne: true } }),
        db.entities.TrackingEvent.count({ event_type: "view" }),
        db.entities.Alert.count({ is_read: false, category: "incident" }),
        db.entities.Alert.filter({ is_read: false, category: "incident" }, { sort: "-created_date", limit: INCIDENTS_SHOWN }),
        db.entities.Profile.filter({ created_by_id: userId }).then((r) => ({ ok: true, profile: asList(r)[0] || null })).catch(() => ({ ok: false, profile: null })),
      ]);
      const weekList = asList(week);
      const recentList = asList(recent);

      // Lecteurs du journal : destinataires déclarés sur les liens concernés
      const linkIds = [...new Set(recentList.map((e) => e.link_id).filter(Boolean))];
      const linkRows = linkIds.length
        ? asList(await db.entities.ProtectedLink.filter({ id: { $in: linkIds } }, { limit: linkIds.length }).catch(() => []))
        : [];
      const linksById = new Map(linkRows.map((l) => [l.id, l]));

      // Premiers pas : la double authentification activée depuis cette session n'est pas encore dans le contexte
      // (un masquage déjà enregistré dans cette page prime sur une réponse plus ancienne)
      const profile = dismissedRef.current ? { ...(profileRes.profile || {}), onboarding_done: true } : profileRes.profile;
      let mfa = userMfa;
      if (profileRes.ok && !mfa && profile?.onboarding_done !== true) {
        mfa = !!(await db.auth.mfa.status().catch(() => null))?.enabled;
      }
      if (!mountedRef.current) return;

      // Nouveaux événements : absents du chargement précédent
      const prev = prevIdsRef.current;
      const fresh = prev ? recentList.filter((e) => !prev.has(e.id)) : [];
      prevIdsRef.current = new Set(recentList.map((e) => e.id));

      setData({
        week: weekList,
        recent: recentList,
        linksById,
        incidents: asList(incidents),
        counts: { files, links, activeLinks, views, incidents: incidentCount },
        truncated: weekList.length >= WEEK_LIMIT,
        updatedAt: Date.now(),
      });
      hasDataRef.current = true;
      setFreshIds(new Set(fresh.map((e) => e.id)));
      if (fresh.length) setAnnounce(announceFor(fresh, linksById));
      setOnboarding({ ok: profileRes.ok || dismissedRef.current, profile, mfa });
      setError(null);
    } catch (err) {
      // Un rechargement silencieux qui échoue garde l'affichage en place ; l'écran d'erreur n'apparaît que sans données.
      if (mountedRef.current && (!silent || !hasDataRef.current)) setError(err);
    } finally {
      busyRef.current = false;
      if (pendingRef.current && mountedRef.current) {
        pendingRef.current = false;
        loadRef.current?.(true);
      }
    }
  }, [userId, userMfa]);
  loadRef.current = load;

  useEffect(() => { load(); }, [load]);
  useLiveRefresh(load, LIVE_ENTITIES, { enabled: !!userId });

  const weekViews = useMemo(() => (data?.week || []).filter((e) => e.event_type === "view").length, [data?.week]);

  async function dismissOnboarding(allDone) {
    if (!allDone) {
      const ok = await confirmAction({
        title: tr("MASQUER LES PREMIERS PAS"),
        message: tr("Le guide de démarrage ne s'affichera plus dans la salle de contrôle."),
        detail: tr("Vous pourrez toujours importer, protéger et sécuriser votre compte depuis les pages Fichiers et Configuration."),
        confirmLabel: tr("MASQUER"),
      });
      if (!ok) return;
    }
    setDismissing(true);
    try {
      const current = onboarding.profile;
      const saved = current?.id
        ? await db.entities.Profile.update(current.id, { onboarding_done: true })
        : await db.entities.Profile.create({ onboarding_done: true });
      dismissedRef.current = true;
      setOnboarding((s) => ({ ...s, profile: { ...(s.profile || {}), ...(saved || {}), onboarding_done: true } }));
      queryClient.invalidateQueries({ queryKey: ["my-profile"] });
      toast.success(allDone ? tr("Mise en service terminée. Bonne protection.") : tr("Premiers pas masqués."));
    } catch (err) {
      toast.error(err?.message || tr("Impossible d'enregistrer ce choix. Réessayez."));
    } finally {
      if (mountedRef.current) setDismissing(false);
    }
  }

  if (!data) {
    if (error) {
      return (
        <div className="space-y-6">
          <Header />
          <ErrorState error={error} onRetry={() => load()} />
        </div>
      );
    }
    return <PageSkeleton stats={4} rows={6} label={tr("Chargement de la salle de contrôle")} />;
  }

  const c = data.counts;
  const showOnboarding = onboarding.ok && onboarding.profile?.onboarding_done !== true;
  const steps = { files: c.files > 0, links: c.links > 0, views: c.views > 0, mfa: onboarding.mfa };

  return (
    <div className="space-y-5 md:space-y-6">
      <Header updatedAt={data.updatedAt} />
      <p className="sr-only" role="status" aria-live="polite">{announce}</p>

      <AnimatePresence initial={false}>
        {showOnboarding && (
          <motion.div key="onboarding" exit={{ opacity: 0, transition: { duration: 0.25 } }}>
            <Onboarding status={steps} onDismiss={dismissOnboarding} busy={dismissing} />
          </motion.div>
        )}
      </AnimatePresence>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        <KpiTile icon={FileText} label={tr("FICHIERS TRACÉS")} value={c.files} sub={c.files ? tr("sous protection") : tr("aucun pour l'instant")} to="/files" />
        <KpiTile icon={Link2} label={tr("LIENS ACTIFS")} value={c.activeLinks} sub={tr("{p0} créé{p1} au total", { p0: formatInt(c.links), p1: c.links > 1 ? "s" : "" })} to="/history" />
        <KpiTile icon={Eye} label={tr("CONSULTATIONS")} value={c.views} sub={tr("dont {p0} sur 7 jours", { p0: formatInt(weekViews) })} to="/history" />
        <KpiTile icon={AlertTriangle} label={tr("INCIDENTS")} value={c.incidents} sub={c.incidents ? tr("non lus, à examiner") : tr("aucun en attente")} tone={c.incidents ? "crimson" : "gold"} to="/alerts" />
      </div>

      <IncidentsPanel incidents={data.incidents} total={c.incidents} now={now} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 flex flex-col gap-4 min-w-0">
          <ActivityChart events={data.week} now={now} truncated={data.truncated} />
          <GeoMap className="flex-1" events={data.week} now={now} />
        </div>
        <div className="lg:col-span-4 flex flex-col min-w-0">
          {data.recent.length > 0 ? (
            <LiveJournal className="flex-1" events={data.recent} linksById={data.linksById} freshIds={freshIds} now={now} />
          ) : (
            <div className="flex-1 flex flex-col [&>*]:flex-1">
              <EmptyState icon={Activity} title={tr("JOURNAL VIDE")}
                text={tr("Les consultations et tentatives bloquées sur vos documents protégés s'afficheront ici, à la seconde.")}
                action={(
                  <Link to="/files?action=protect" className="btn-secondary inline-flex items-center gap-2" style={{ padding: "9px 14px", fontSize: 12 }}>
                    <Link2 size={13} aria-hidden />{" "}{tr("CRÉER UN LIEN PROTÉGÉ")}</Link>
                )} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
