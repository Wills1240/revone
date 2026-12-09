import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity, AlertTriangle, ChevronRight, Clock, FileText, Globe, List, MapPin, Monitor, Share2, Smartphone, Tablet, Users,
} from "lucide-react";
import { db } from "@/api/client";
import { useCollaboratorFiles } from "@/hooks/useCollaboratorFiles";
import { useLiveRefresh } from "@/lib/realtime";
import { frenchCountry } from "@/lib/geoUtils";
import { placeLabel } from "@/components/dashboard/eventMeta";
import { formatDateTime } from "@/lib/format";
import { TabBar, SlideSwitch } from "@/components/revone/SlideTabs";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/revone/PageState";
import TraceDiagram from "@/components/revone/TraceDiagram";
import StatTile from "@/components/lists/StatTile";
import StatusChip from "@/components/lists/StatusChip";
import RefreshNotice from "@/components/lists/RefreshNotice";
import TeamOverview from "@/components/lists/TeamOverview";
import { useLoader } from "@/components/lists/useLoader";
import { plural } from "@/components/lists/batch";
import { tr } from "@/i18n";

const VIEWS = [
  { value: "team", label: tr("ÉQUIPE"), icon: Users },
  { value: "trace", label: tr("TRAÇAGE"), icon: Share2 },
];
const VIEW_ORDER = VIEWS.map((v) => v.value);
const SUB_TABS = [
  { value: "geo", label: tr("GÉOGRAPHIE"), icon: Globe },
  { value: "devices", label: tr("APPAREILS"), icon: Monitor },
  { value: "events", label: tr("ÉVÉNEMENTS"), icon: Activity },
  { value: "journal", label: tr("JOURNAL"), icon: List },
];
const SUB_ORDER = SUB_TABS.map((t) => t.value);

const EVENT_LABELS = {
  view: "Consultation", screenshot_attempt: "Tentative de capture",
  copy_attempt: "Tentative de copie", print_attempt: "Tentative d'impression",
  download_attempt: tr("Tentative de téléchargement"), context_menu_attempt: tr("Clic droit bloqué"), drag_attempt: tr("Glisser-déposer bloqué"), access_denied: tr("Ouverture refusée"),
  devtools_open: tr("Outils de développement ouverts"),
  code_invalid: "Code incorrect saisi", unauthorized_attempt: "Personne non reconnue", geo_violation: tr("Hors zone autorisée"),
  visibility_hidden: tr("Page masquée"), access_request: tr("Demande d'accès"),
};
const eventLabel = (type) => EVENT_LABELS[type] || type;
const isBlockedType = (type) => type.includes("attempt") || type.includes("devtools") || type === "code_invalid" || type === "geo_violation";
const DEVICE_LABELS = { desktop: "Ordinateur", mobile: tr("Téléphone mobile"), tablet: "Tablette" };
const DEVICE_ICONS = { desktop: Monitor, mobile: Smartphone, tablet: Tablet };
const ACTIVE_MS = 5 * 60 * 1000;

const VIEW_PARAM = { equipe: "team", tracage: "trace" };
const PARAM_OF = { team: "equipe", trace: "tracage" };
const viewFromUrl = () => VIEW_PARAM[new URLSearchParams(window.location.search).get("vue")] || null;

export default function NetworkPage() {
  const { me, allFileIds, ownedFiles, loading: collabLoading, error: collabError, reload: reloadCollab } = useCollaboratorFiles();
  const fileKey = allFileIds.join(",");
  const { data, loading, error, staleError, load } = useLoader(async () => {
    const ids = fileKey ? fileKey.split(",") : [];
    const [events, links, collaborators] = await Promise.all([
      db.entities.TrackingEvent.list("-created_date", 500),
      ids.length ? db.entities.ProtectedLink.filter({ file_id: { $in: ids } }, { sort: "-created_date", limit: 500 }) : [],
      db.entities.DocumentCollaborator.list("-created_date", 500),
    ]);
    return { events, links: Array.isArray(links) ? links : links?.items || [], collaborators };
  }, { initial: { events: [], links: [], collaborators: [] } });

  useEffect(() => { if (!collabLoading) load(true); }, [collabLoading, fileKey, load]);
  useLiveRefresh(load, ["DocumentCollaborator", "ProtectedLink", "TrackingEvent"], { enabled: !collabLoading });

  const [view, setView] = useState(viewFromUrl);
  const collaborators = useMemo(() => data?.collaborators || [], [data]);
  // Vue par défaut, choisie une fois : l'équipe si elle existe, sinon le traçage
  useEffect(() => {
    if (view === null && !loading) setView(collaborators.length ? "team" : "trace");
  }, [view, loading, collaborators.length]);
  const selectView = (v) => {
    setView(v);
    const url = new URL(window.location.href); url.searchParams.set("vue", PARAM_OF[v]);
    window.history.replaceState(window.history.state, "", url.pathname + url.search);
  };

  // Nom lisible d'un document : fichier possédé, invitation reçue, ou configuration du lien
  const names = useMemo(() => {
    const m = new Map();
    for (const l of data?.links || []) { const n = l.config?.display_name || l.config?.original_name; if (n) m.set(l.file_id, n); }
    for (const c of collaborators) if (c.file_display_name) m.set(c.file_id, c.file_display_name);
    for (const f of ownedFiles || []) if (f.display_name) m.set(f.id, f.display_name);
    return m;
  }, [data, collaborators, ownedFiles]);
  const fileName = useMemo(() => (id, row) => names.get(id) || row?.file_display_name || "Document", [names]);

  if (collabError && !(data?.links || []).length) {
    return (
      <div className="space-y-6">
        <PageTitle />
        <ErrorState error={collabError} title={tr("RÉSEAU INDISPONIBLE")} onRetry={async () => { await reloadCollab(); load(); }} />
      </div>
    );
  }
  if (loading || view === null) return <PageSkeleton stats={4} rows={4} label={tr("Chargement du réseau")} />;

  return (
    <div className="space-y-6">
      <PageTitle />
      {error ? <ErrorState error={error} onRetry={() => load()} title={tr("RÉSEAU INDISPONIBLE")} /> : (
        <>
          <RefreshNotice error={staleError} onRetry={() => load(true)} />
          <div className="overflow-x-auto -mx-1 px-1 pb-1" data-no-swipe>
            <TabBar label={tr("Vues du réseau")} items={VIEWS} value={view} onChange={selectView} />
          </div>
          <SlideSwitch value={view} order={VIEW_ORDER} render={(v) => (
            <div role="tabpanel" aria-label={VIEWS.find((x) => x.value === v)?.label}>
              {v === "team"
                ? <TeamOverview me={me} rows={collaborators} fileName={fileName} onChanged={() => load(true)} />
                : <TraceView me={me} events={data?.events || []} links={data?.links || []} allFileIds={allFileIds} collaborators={collaborators} fileName={fileName} />}
            </div>
          )} />
        </>
      )}
    </div>
  );
}

function PageTitle() {
  return (
    <div>
      <p className="label-tech mb-2">{tr("RÉSEAU : ÉQUIPE ET DIFFUSION")}</p>
      <h1 className="font-display text-[24px] md:text-[28px]" style={{ color: "var(--text-primary)" }}>{tr("RÉSEAU")}</h1>
      <p className="font-body text-[13px] mt-1 max-w-2xl" style={{ color: "var(--text-secondary)" }}>{tr("Les associés de chaque document et leurs permissions, puis le schéma de diffusion de chaque document en temps réel.")}</p>
    </div>
  );
}

// Traçage par document
function TraceView({ me, events, links, allFileIds, collaborators, fileName }) {
  const [selectedId, setSelectedId] = useState(null);
  const [tab, setTab] = useState("geo");

  const visibleEvents = useMemo(() => {
    const set = new Set(allFileIds);
    return me ? events.filter((e) => set.has(e.file_id) || e.owner_id === me.id) : events;
  }, [events, allFileIds, me]);

  const docs = useMemo(() => {
    const set = new Set(allFileIds);
    const m = new Map();
    for (const l of links) {
      if (!set.has(l.file_id) && l.created_by_id !== me?.id) continue;
      if (!m.has(l.file_id)) m.set(l.file_id, { id: l.file_id, name: fileName(l.file_id), linkCount: 0, eventCount: 0, activeReaders: new Set(), team: 0 });
      m.get(l.file_id).linkCount++;
    }
    const now = Date.now();
    for (const e of visibleEvents) {
      const d = m.get(e.file_id); if (!d) continue;
      d.eventCount++;
      if (now - new Date(e.created_date).getTime() < ACTIVE_MS && e.link_id) d.activeReaders.add(e.link_id);
    }
    for (const c of collaborators) { const d = m.get(c.file_id); if (d && c.status === "accepted") d.team++; }
    return [...m.values()].map((d) => ({ ...d, activeReaders: d.activeReaders.size })).sort((a, b) => b.eventCount - a.eventCount);
  }, [links, visibleEvents, collaborators, allFileIds, me, fileName]);

  // Sélection : premier document par défaut, ou de nouveau le premier si le document choisi disparaît
  const selected = docs.find((d) => d.id === selectedId) || docs[0] || null;
  const fileEvents = useMemo(() => (selected ? visibleEvents.filter((e) => e.file_id === selected.id) : []), [visibleEvents, selected]);
  const fileLinks = useMemo(() => (selected ? links.filter((l) => l.file_id === selected.id) : []), [links, selected]);

  const stats = useMemo(() => {
    const count = (keyFn, limit) => {
      const m = new Map();
      for (const e of fileEvents) { const k = keyFn(e); if (k) m.set(k, (m.get(k) || 0) + 1); }
      const arr = [...m.entries()].sort((a, b) => b[1] - a[1]);
      return limit ? arr.slice(0, limit) : arr;
    };
    return {
      byCountry: count((e) => (e.country ? frenchCountry(e.country) : null)),
      byCity: count((e) => e.city, 10),
      byType: count((e) => e.event_type),
      byDevice: count((e) => e.device_fp?.deviceType || "desktop"),
      byBrand: count((e) => e.device_fp?.brand, 8),
    };
  }, [fileEvents]);

  if (!docs.length) {
    return (
      <EmptyState icon={FileText} title={tr("AUCUN DOCUMENT DIFFUSÉ")}
        text={tr("Le schéma de traçage apparaît dès qu'un document protégé a été partagé avec au moins un destinataire.")}
        action={<Link to="/files" className="btn-primary inline-flex items-center gap-2"><Share2 size={14} aria-hidden style={{ position: "relative", zIndex: 1 }} /><span>{tr("PROTÉGER ET PARTAGER")}</span></Link>} />
    );
  }

  return (
    <div className="space-y-6">
      <section className="rv-card" aria-labelledby="trace-docs">
        <div className="px-4 py-3" style={{ borderBottom: "1px solid var(--separator)" }}>
          <h2 id="trace-docs" className="label-tech">{tr("Vos documents diffusés (")}{plural(docs.length, "fichier", "fichiers")})</h2>
        </div>
        <ul>
          {docs.map((f, i) => {
            const isSelected = f.id === selected?.id;
            return (
              <li key={f.id} style={{ borderTop: i ? "1px solid var(--separator)" : "none" }}>
                <button type="button" onClick={() => setSelectedId(f.id)} aria-pressed={isSelected}
                  className="w-full flex items-center gap-3 px-4 py-3.5 text-start transition-colors hover:bg-[var(--bg-hover)] focus-visible:[outline-offset:-2px]"
                  style={{ background: isSelected ? "var(--gold-subtle)" : "transparent", boxShadow: isSelected ? "inset 3px 0 0 var(--gold)" : "none" }}>
                  <span className="rv-icon-tile" aria-hidden
                    style={{ width: 32, height: 32, background: isSelected ? "var(--bg-card)" : "var(--bg-elevated)", color: "var(--gold-dark)" }}>
                    <FileText size={15} />
                  </span>
                  <span className="flex-1 min-w-0 block">
                    <span className="block font-body text-[14px] truncate" style={{ color: "var(--text-primary)", fontWeight: isSelected ? 600 : 400 }}>{f.name}</span>
                    <span className="flex items-center gap-x-2 gap-y-0.5 mt-0.5 font-body text-[12px] flex-wrap" style={{ color: "var(--text-secondary)" }}>
                      <span>{plural(f.linkCount, "destinataire")}</span>
                      <Dot />
                      <span>{plural(f.eventCount, tr("événement"))}</span>
                      {f.team > 0 && (<><Dot /><span>{plural(f.team, tr("associé"))}</span></>)}
                      {f.activeReaders > 0 && (
                        <>
                          <Dot />
                          <span className="inline-flex items-center gap-1" style={{ color: "var(--emerald)" }}>
                            <span className="animate-dot-pulse" aria-hidden style={{ width: 6, height: 6, borderRadius: "50%", background: "var(--emerald)", display: "inline-block" }} />
                            {plural(f.activeReaders, tr("lecteur actif"), "lecteurs actifs")}
                          </span>
                        </>
                      )}
                    </span>
                  </span>
                  <ChevronRight size={16} aria-hidden style={{ color: isSelected ? "var(--gold-dark)" : "var(--text-muted)", flexShrink: 0 }} />
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      {selected && (
        <>
          <TraceDiagram events={fileEvents} links={fileLinks} ownerName={me?.full_name || me?.email || "VOUS"} fileName={selected.name} />

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
            <StatTile label={tr("ÉVÉNEMENTS")} value={fileEvents.length} icon={Activity} />
            <StatTile label={tr("PAYS")} value={stats.byCountry.length} icon={Globe} />
            <StatTile label={tr("VILLES")} value={new Set(fileEvents.map((e) => e.city).filter(Boolean)).size} icon={MapPin} />
            <StatTile label={tr("DESTINATAIRES")} value={fileLinks.length} icon={Users} />
          </div>

          <div className="overflow-x-auto -mx-1 px-1 pb-1" data-no-swipe>
            <TabBar label={tr("Analyse de {p0}", { p0: selected.name })} items={SUB_TABS} value={tab} onChange={setTab} />
          </div>

          <SlideSwitch value={tab} order={SUB_ORDER} render={(t) => (
            <div role="tabpanel" aria-label={SUB_TABS.find((x) => x.value === t)?.label}>
              {t === "geo" && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <BarList title={tr("Répartition par pays")} rows={stats.byCountry.slice(0, 12)} unit={tr("accès")} empty={tr("Aucun accès localisé pour ce document.")} />
                  <BarList title={tr("Dix premières villes")} rows={stats.byCity} icon={MapPin} color="var(--gold-dim)" empty={tr("Aucune ville enregistrée.")} />
                </div>
              )}
              {t === "devices" && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <BarList title={tr("Type d'appareil")} rows={stats.byDevice.map(([k, n]) => [DEVICE_LABELS[k] || k, n, DEVICE_ICONS[k] || Monitor])} total={fileEvents.length} empty={tr("Aucun appareil enregistré.")} />
                  <BarList title={tr("Marques d'appareils")} rows={stats.byBrand} color="var(--emerald)" empty={tr("Marques non disponibles pour ces lectures.")} />
                </div>
              )}
              {t === "events" && (
                <BarList title={tr("Répartition par type d'événement")} empty={tr("Aucun événement enregistré.")}
                  rows={stats.byType.map(([k, n]) => [eventLabel(k), n, null, isBlockedType(k)])} />
              )}
              {t === "journal" && <Journal events={fileEvents} />}
            </div>
          )} />
        </>
      )}
    </div>
  );
}

// Petit point de séparation entre deux informations
function Dot() {
  return <span aria-hidden className="inline-block w-1 h-1 rounded-full flex-shrink-0" style={{ background: "var(--text-muted)" }} />;
}

// Liste à barres : libellé, nombre, barre proportionnelle (or, ou rouge pour une action bloquée)
function BarList({ title, rows, unit, icon: RowIcon, color = "var(--gold)", total, empty }) {
  const max = total || rows[0]?.[1] || 1;
  return (
    <section className="rv-card" aria-label={title}>
      <div className="px-4 py-3" style={{ borderBottom: "1px solid var(--separator)" }}>
        <h3 className="label-tech">{title}</h3>
      </div>
      {rows.length === 0 ? (
        <p className="p-8 text-center font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>{empty}</p>
      ) : (
        <ul className="p-4 space-y-3.5">
          {rows.map(([label, n, Icon, blocked]) => {
            const LeadIcon = Icon || RowIcon;
            return (
              <li key={label}>
                <div className="flex items-center justify-between gap-3 mb-1.5">
                  <span className="inline-flex items-center gap-2 font-body text-[13px] min-w-0" style={{ color: "var(--text-primary)" }}>
                    {LeadIcon && <LeadIcon size={13} aria-hidden style={{ color: "var(--gold-dark)", flexShrink: 0 }} />}
                    <span className="truncate">{label}</span>
                  </span>
                  <span className="flex items-center gap-2 flex-shrink-0">
                    {blocked !== undefined && <StatusChip tone={blocked ? "crimson" : "muted"}>{blocked ? tr("BLOQUÉ") : tr("NORMAL")}</StatusChip>}
                    <span className="font-display text-[12px]" style={{ color: "var(--text-secondary)" }}>{n}{unit ? ` ${unit}` : ""}</span>
                  </span>
                </div>
                <div style={{ height: 5, background: "var(--bg-elevated)", borderRadius: "var(--r-pill)", overflow: "hidden" }} aria-hidden>
                  <div style={{ width: `${Math.max(2, (n / max) * 100)}%`, height: "100%", background: blocked ? "var(--crimson)" : color, borderRadius: "var(--r-pill)" }} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function Journal({ events }) {
  const recent = events.slice(0, 20);
  return (
    <section className="rv-card" aria-label={tr("Journal des accès récents")}>
      <div className="px-4 py-3 flex items-center justify-between gap-3 flex-wrap" style={{ borderBottom: "1px solid var(--separator)" }}>
        <h3 className="label-tech">{tr("Journal des accès récents (20 derniers)")}</h3>
        <span className="label-tech">{plural(events.length, tr("événement"))}{" "}{tr("au total")}</span>
      </div>
      {recent.length === 0 ? (
        <p className="p-8 text-center font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>{tr("Aucun accès enregistré.")}</p>
      ) : (
        <ul>
          {recent.map((e, i) => {
            const fp = e.device_fp || {};
            const blocked = !!e.action_blocked;
            const DevIcon = DEVICE_ICONS[fp.deviceType] || Monitor;
            return (
              <li key={e.id} className="p-4" style={{ borderTop: i ? "1px solid var(--separator)" : "none" }}>
                <div className="flex items-start gap-3 flex-wrap">
                  <div className="flex-1 min-w-0">
                    <div className="mb-1.5">
                      <StatusChip tone={blocked ? "crimson" : "muted"} icon={blocked ? AlertTriangle : undefined}>{eventLabel(e.event_type)}</StatusChip>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap mb-1 font-body text-[12px]" style={{ color: "var(--text-secondary)" }}>
                      <DevIcon size={12} aria-hidden style={{ color: "var(--gold-dark)" }} />
                      {fp.brand && <span style={{ color: "var(--text-primary)" }}>{fp.brand}{fp.model ? ` ${fp.model}` : ""}</span>}
                      {fp.os && <><Dot /><span>{fp.os}</span></>}
                      {fp.browser && <><Dot /><span>{fp.browser}</span></>}
                      {!fp.brand && !fp.os && !fp.browser && <span>{DEVICE_LABELS[fp.deviceType] || tr("Appareil")}</span>}
                    </div>
                    <div className="flex items-center gap-3 flex-wrap font-body text-[12px]" style={{ color: "var(--text-muted)" }}>
                      {(e.city || e.country) && (
                        <span className="inline-flex items-center gap-1"><MapPin size={11} aria-hidden /> {placeLabel(e) || [e.city, e.country && frenchCountry(e.country)].filter(Boolean).join(", ")}</span>
                      )}
                      {e.ip_address && <span className="font-mono">{tr("IP :")}{" "}{e.ip_address}</span>}
                    </div>
                  </div>
                  <div className="inline-flex items-center gap-1 label-tech w-full md:w-auto">
                    <Clock size={11} aria-hidden /> {formatDateTime(e.created_date, { dateStyle: "short", timeStyle: "medium" })}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
