// Carte des consultations : fond équirectangulaire dessiné localement, quadrillage fin, un repère par position.
// - Recherche (en haut à droite) : elle porte sur TOUS les documents du compte (importés, protégés, partagés, ouverts
//   ou non). À chaque frappe, la carte affiche les lieux où les documents trouvés ont été ouverts, sur toute la
//   période, à leurs coordonnées GPS ; les autres repères s'effacent, les repères trouvés s'illuminent.
// - Un clic sur un repère (ou sur une provenance) ouvre la fenêtre de détails, avec l'itinéraire jusqu'au point.
// - Navigation clavier : un seul arrêt de tabulation, puis les flèches parcourent les repères du plus récent au plus ancien.
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { LOCALE } from "@/i18n";
import { useQuery } from "@tanstack/react-query";
import { db } from "@/api/client";
import { motion, useReducedMotion } from "framer-motion";
import { Globe2, ChevronRight, SearchX } from "lucide-react";
import { relativeTime } from "@/lib/format";
import { VIEW_W, VIEW_H, LAT_TOP, LAT_BOTTOM, getLandDotsPath, projectX, projectY } from "./worldLand";
import { hasGeo, placeLabel, formatInt, plural } from "./eventMeta";
import { useEventLinks, normalize } from "./useEventLinks";
import LocationDetails from "./LocationDetails";
import MapSearch from "./MapSearch";
import { tr } from "@/i18n";

const RECENT_MS = 5 * 60_000;
const MAX_LOCATIONS = 400;
const locKey = (e) => `${e.lat.toFixed(3)},${e.lng.toFixed(3)}`; // maille d'environ 100 m
const MAX_SEARCH_DOCS = 60;
const asList = (r) => (Array.isArray(r) ? r : r?.items || []);

// Valeur stabilisée après une courte pause de frappe
function useDebounced(value, ms) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = window.setTimeout(() => setV(value), ms); return () => window.clearTimeout(t); }, [value, ms]);
  return v;
}

// Un point par position géolocalisée (les événements au même endroit, à 100 m près, se superposent en un seul repère).
export function groupLocations(events) {
  const map = new Map();
  for (const e of events || []) {
    if (!hasGeo(e)) continue;
    const key = locKey(e);
    const t = new Date(e.created_date).getTime() || 0;
    let loc = map.get(key);
    if (!loc) {
      loc = { key, lat: e.lat, lng: e.lng, place: placeLabel(e) || `${e.lat.toFixed(2)}°, ${e.lng.toFixed(2)}°`, count: 0, blocked: 0, latest: 0, latestBlocked: false, events: [] };
      map.set(key, loc);
    }
    loc.count += 1;
    loc.events.push(e);
    if (e.action_blocked === true) loc.blocked += 1;
    if (t > loc.latest) { loc.latest = t; loc.latestBlocked = e.action_blocked === true; }
  }
  return [...map.values()].sort((a, b) => b.latest - a.latest).slice(0, MAX_LOCATIONS);
}

const MERIDIANS = Array.from({ length: 25 }, (_, i) => -180 + i * 15);
const PARALLELS = [75, 60, 45, 30, 15, 0, -15, -30, -45].filter((l) => l < LAT_TOP && l > LAT_BOTTOM);

function Graticule() {
  return (
    <g fill="none" stroke="var(--rv-border)">
      {MERIDIANS.map((lng) => (
        <line key={`m${lng}`} x1={projectX(lng)} x2={projectX(lng)} y1={0} y2={VIEW_H} strokeWidth={1} strokeOpacity={lng % 30 === 0 ? 1 : 0.5} vectorEffect="non-scaling-stroke" />
      ))}
      {PARALLELS.map((lat) => (
        <line key={`p${lat}`} x1={0} x2={VIEW_W} y1={projectY(lat)} y2={projectY(lat)} strokeWidth={1} vectorEffect="non-scaling-stroke"
          stroke={lat === 0 ? "var(--border-strong)" : undefined} strokeOpacity={lat === 0 ? 0.7 : lat % 30 === 0 ? 1 : 0.5} />
      ))}
    </g>
  );
}

// Repère : « dim » quand une recherche l'exclut (effacé, inactif), « found » quand il correspond à la recherche.
function Marker({ loc, index, active, now, reduced, dim, found, onFocus, onKeyDown, onOpen, buttonRef }) {
  const x = (projectX(loc.lng) / VIEW_W) * 100;
  const y = (projectY(loc.lat) / VIEW_H) * 100;
  const recent = now - loc.latest < RECENT_MS;
  const color = loc.latestBlocked ? "var(--crimson)" : "var(--gold)";
  const size = Math.round(8 + Math.min(6, Math.log2(loc.count) * 1.5));
  const when = relativeTime(loc.latest, now);
  const detail = `${plural(loc.count, tr("événement"), tr("événements"))}${loc.blocked ? `, dont ${plural(loc.blocked, tr("bloqué"), tr("bloqués"))}` : ""}`;
  // Étiquette placée pour rester dans le cadre de la carte
  const horizontal = x < 14 ? "start-0" : x > 86 ? "end-0" : "start-1/2 -translate-x-1/2";
  const vertical = y < 24 ? "top-full mt-1" : "bottom-full mb-1";
  return (
    <button
      ref={buttonRef}
      type="button"
      tabIndex={!dim && active ? 0 : -1}
      aria-hidden={dim || undefined}
      onFocus={() => onFocus(index)}
      onKeyDown={onKeyDown}
      onClick={() => onOpen(loc.key)}
      aria-haspopup="dialog"
      aria-label={tr("{p0} : {p1}, dernier {p2}. Ouvrir le détail", { p0: loc.place, p1: detail, p2: when })}
      data-dim={dim ? "" : undefined}
      data-found={found ? "" : undefined}
      className={`rv-marker group absolute flex items-center justify-center w-6 h-6 -ms-3 -mt-3 rounded-full ${found ? "z-30" : recent ? "z-20" : "z-10"} hover:z-40 focus:z-40`}
      style={{ left: `${x}%`, top: `${y}%`, "--rv-marker-color": color }}
    >
      {found && <span aria-hidden className="rv-marker__halo absolute rounded-full" style={{ width: size + 14, height: size + 14 }} />}
      {found && !reduced && <span aria-hidden className="rv-marker__ring absolute rounded-full" style={{ width: size + 6, height: size + 6 }} />}
      {recent && !reduced && !found && (
        <motion.span aria-hidden className="absolute rounded-full" style={{ width: size, height: size, background: color }}
          initial={{ scale: 1, opacity: 0.55 }} animate={{ scale: 3.4, opacity: 0 }}
          transition={{ duration: 1.9, repeat: Infinity, ease: "easeOut" }} />
      )}
      {recent && reduced && !found && (
        <span aria-hidden className="absolute rounded-full" style={{ width: size + 10, height: size + 10, background: loc.latestBlocked ? "var(--crimson-bg)" : "var(--gold-glow)" }} />
      )}
      <span aria-hidden className="rv-marker__dot relative block rounded-full" style={{ width: size, height: size, background: color, boxShadow: "0 0 0 2px var(--bg-base)" }} />
      <span aria-hidden className={`pointer-events-none absolute ${horizontal} ${vertical} whitespace-nowrap px-3 py-2 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-200`}
        style={{ background: "var(--bg-popover)", borderRadius: "var(--r-sm)", boxShadow: "var(--shadow-float)" }}>
        <span className="block font-display text-[10px] uppercase tracking-[0.12em]" style={{ color: "var(--text-primary)" }}>{loc.place}</span>
        <span className="block font-body text-[11px] mt-0.5" style={{ color: "var(--text-secondary)" }}>{detail}, {when}</span>
      </span>
    </button>
  );
}

export default function GeoMap({ events, now, className = "" }) {
  const reduced = useReducedMotion();
  const uid = useId().replace(/:/g, "");
  const landPath = useMemo(() => getLandDotsPath(), []);
  // Tous les documents du compte : la recherche porte sur l'ensemble, consultés ou non
  const { data: files } = useQuery({
    queryKey: ["map-files"],
    queryFn: () => db.entities.TrackedFile.list("-created_date", 1000).then(asList),
    staleTime: 30_000,
  });
  const docs = useMemo(() => (files || []).map((f) => ({
    key: f.id, name: f.display_name || f.original_name || tr("Document sans nom"), original: f.original_name || "", created: f.created_date,
  })), [files]);

  // Recherche : texte saisi, ou document choisi dans la liste
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(null);
  const q = normalize(query);
  const matchKeys = useMemo(() => {
    if (selected) return new Set([selected.key]);
    if (!q) return null;
    return new Set(docs.filter((d) => normalize(`${d.name} ${d.original}`).includes(q)).map((d) => d.key));
  }, [selected, q, docs]);
  const filtering = !!matchKeys;

  // Ouvertures géolocalisées des documents trouvés, sur toute la période (chargées après une courte pause de frappe)
  const searchIds = useDebounced(matchKeys ? [...matchKeys].slice(0, MAX_SEARCH_DOCS).sort().join(",") : "", 220);
  const { data: docEvents, isFetching: docEventsLoading, refetch: refetchDocEvents } = useQuery({
    queryKey: ["map-doc-events", searchIds],
    queryFn: () => db.entities.TrackingEvent.filter({ file_id: { $in: searchIds.split(",") } }, { sort: "-created_date", limit: 5000 }).then(asList),
    enabled: !!searchIds,
    staleTime: 15_000,
    placeholderData: (previous) => previous,
  });
  // Temps réel : un nouvel événement relance la recherche en cours
  useEffect(() => { if (searchIds) refetchDocEvents(); }, [events, searchIds, refetchDocEvents]);

  const shownEvents = useMemo(() => (matchKeys
    ? (docEvents || []).filter((e) => matchKeys.has(e.file_id) && hasGeo(e))
    : events), [events, matchKeys, docEvents]);
  const { linksById } = useEventLinks(shownEvents);

  // Lieux et ouvertures par document trouvé (pour la liste de résultats)
  const statsByKey = useMemo(() => {
    const m = new Map();
    for (const e of docEvents || []) {
      if (!hasGeo(e)) continue;
      let st = m.get(e.file_id);
      if (!st) { st = { count: 0, places: new Map() }; m.set(e.file_id, st); }
      st.count += 1;
      st.places.set(locKey(e), placeLabel(e) || `${e.lat.toFixed(2)}°, ${e.lng.toFixed(2)}°`);
    }
    return m;
  }, [docEvents]);
  const statsReady = !!searchIds && !docEventsLoading;

  const allLocations = useMemo(() => groupLocations(events), [events]);
  const locations = useMemo(() => groupLocations(shownEvents), [shownEvents]);
  const visible = useMemo(() => new Map(locations.map((l, i) => [l.key, { loc: l, index: i }])), [locations]);

  const [active, setActive] = useState(0);
  const [detail, setDetail] = useState({ key: null, open: false });
  const lastLoc = useRef(null);
  const refs = useRef([]);
  const openDetail = (key) => setDetail({ key, open: true });
  const closeDetail = () => setDetail((d) => ({ ...d, open: false }));
  const detailLoc = detail.key ? (visible.get(detail.key)?.loc || (lastLoc.current?.key === detail.key ? lastLoc.current : null)) : null;
  if (detailLoc) lastLoc.current = detailLoc;
  const activeIdx = Math.min(active, Math.max(0, locations.length - 1));
  const located = locations.reduce((n, l) => n + l.count, 0);
  const total = (events || []).length;
  const top = useMemo(() => [...locations].sort((a, b) => b.count - a.count || b.latest - a.latest).slice(0, 4), [locations]);
  const empty = allLocations.length === 0;
  const noDoc = filtering && matchKeys.size === 0;
  const noPlace = filtering && !noDoc && statsReady && locations.length === 0;
  const noMatch = noDoc || noPlace;
  const markers = useMemo(() => {
    if (!filtering) return [...allLocations].reverse().map((loc) => ({ loc, hit: visible.get(loc.key) }));
    const dims = allLocations.filter((l) => !visible.has(l.key)).reverse().map((loc) => ({ loc, hit: null }));
    const found = [...locations].reverse().map((loc) => ({ loc, hit: visible.get(loc.key) }));
    return [...dims, ...found];
  }, [filtering, allLocations, locations, visible]);
  const foundName = selected ? selected.name : matchKeys?.size === 1 ? docs.find((d) => matchKeys.has(d.key))?.name : null;

  const move = (to) => {
    if (!locations.length) return;
    const next = (to + locations.length) % locations.length;
    setActive(next);
    refs.current[next]?.focus();
  };
  const onKeyDown = (e) => {
    const keys = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    if (keys[e.key]) { e.preventDefault(); move(activeIdx + keys[e.key]); }
    else if (e.key === "Home") { e.preventDefault(); move(0); }
    else if (e.key === "End") { e.preventDefault(); move(locations.length - 1); }
  };
  const clearSearch = () => { setQuery(""); setSelected(null); };

  let summary;
  if (noDoc) summary = tr("Aucun de vos documents ne correspond à « {p0} ».", { p0: query.trim() });
  else if (filtering) {
    const found = foundName ? `« ${foundName} »` : plural(matchKeys.size, tr("document trouvé"), tr("documents trouvés"));
    if (!statsReady && !locations.length) summary = tr("{p0} : recherche des lieux d'ouverture.", { p0: found });
    else if (noPlace) summary = tr("{p0} : aucune ouverture localisée pour l'instant.", { p0: found });
    else summary = tr("{p0} : {p1} en {p2}, sur toute la période.", { p0: found, p1: plural(located, tr("événement localisé"), tr("événements localisés")), p2: plural(locations.length, tr("lieu"), tr("lieux")) });
  } else if (empty) summary = tr("Aucun événement géolocalisé sur les 7 derniers jours.");
  else summary = tr("{p0} en {p1} sur les 7 derniers jours.", { p0: plural(located, tr("événement géolocalisé"), tr("événements géolocalisés")), p1: plural(locations.length, tr("lieu"), tr("lieux")) });

  return (
    <section className={`rv-card p-4 md:p-6 flex flex-col min-w-0 ${className}`} aria-labelledby={`rvd-map-title-${uid}`}>
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="min-w-0 flex-1">
          <h2 id={`rvd-map-title-${uid}`} className="label-tech">{tr("CARTE DES CONSULTATIONS")}</h2>
          <p id={`rvd-map-summary-${uid}`} className="mt-2 font-body text-[13px]" style={{ color: "var(--text-secondary)" }} aria-live="polite">
            {summary}
            {!empty && !filtering && total > located && <> {plural(total - located, tr("autre événement n'a"), tr("autres événements n'ont"))}{" "}{tr("pas de position précise.")}</>}
          </p>
        </div>
        {docs.length > 0 && (
          <MapSearch docs={docs} stats={statsByKey} statsReady={statsReady} value={query} onChange={setQuery}
            selectedKey={selected?.key || null} onSelect={setSelected} />
        )}
      </div>

      <div className="relative mt-4 w-full overflow-hidden" data-filtering={filtering ? "" : undefined}
        style={{ aspectRatio: `${VIEW_W} / ${VIEW_H}`, background: "var(--bg-base)", borderRadius: "var(--r-md)" }}>
        <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} className="absolute inset-0 w-full h-full" aria-hidden focusable="false">
          <Graticule />
          <path d={landPath} fill="none" stroke="var(--text-muted)" strokeOpacity={empty ? 0.22 : 0.3} strokeWidth={2.3} strokeLinecap="round" />
        </svg>
        {markers.length > 0 && (
          <div role="group" aria-label={tr("Repères de la carte, du plus récent au plus ancien. Utilisez les flèches pour les parcourir.")} aria-describedby={`rvd-map-summary-${uid}`} className="absolute inset-0">
            {/* Les plus anciens d'abord : les repères récents se dessinent au-dessus ; les lieux trouvés passent devant */}
            {markers.map(({ loc, hit }) => (
              <Marker key={loc.key} loc={hit ? hit.loc : loc} index={hit ? hit.index : -1} active={!!hit && hit.index === activeIdx} now={now} reduced={reduced}
                dim={!hit} found={filtering && !!hit}
                onFocus={setActive} onKeyDown={onKeyDown} onOpen={openDetail}
                buttonRef={hit ? (el) => { refs.current[hit.index] = el; } : undefined} />
            ))}
          </div>
        )}
        {empty && !filtering && (
          <div className="absolute inset-0 flex items-center justify-center p-4">
            <div className="text-center px-5 py-4 max-w-xs" style={{ background: "var(--bg-card)", borderRadius: "var(--r-lg)", boxShadow: "var(--shadow-card)" }}>
              <span className="mx-auto inline-flex items-center justify-center w-9 h-9 rounded-full" style={{ background: "var(--gold-subtle)" }}>
                <Globe2 size={16} aria-hidden style={{ color: "var(--gold-dark)" }} />
              </span>
              <div className="mt-2 font-display text-[11px] uppercase tracking-[0.14em]" style={{ color: "var(--text-primary)" }}>{tr("EN ATTENTE DE CONSULTATIONS")}</div>
              <p className="mt-1 font-body text-[12px]" style={{ color: "var(--text-secondary)" }}>{tr("Chaque ouverture localisée d'un document protégé apparaîtra ici, à la seconde.")}</p>
            </div>
          </div>
        )}
        {noMatch && (
          <div className="rv-map-nomatch absolute inset-0 flex items-center justify-center p-4 pointer-events-none">
            <div className="text-center px-5 py-4 max-w-xs pointer-events-auto" style={{ background: "var(--bg-popover)", borderRadius: "var(--r-lg)", boxShadow: "var(--shadow-float)" }}>
              <span className="mx-auto inline-flex items-center justify-center w-9 h-9 rounded-full" style={{ background: "var(--gold-subtle)" }}>
                <SearchX size={16} aria-hidden style={{ color: "var(--gold-dark)" }} />
              </span>
              <div className="mt-2 font-display text-[11px] uppercase tracking-[0.14em]" style={{ color: "var(--text-primary)" }}>{noDoc ? tr("AUCUN DOCUMENT TROUVÉ") : tr("AUCUN LIEU POUR L'INSTANT")}</div>
              <p className="mt-1 font-body text-[12px]" style={{ color: "var(--text-secondary)" }}>
                {noDoc
                  ? tr("Aucun de vos documents ne porte ce nom. Vérifiez l'orthographe ou essayez une partie du nom.")
                  : tr("{p0} n'{p1} encore été ouvert{p2} depuis aucun lieu localisé. Chaque ouverture apparaîtra ici, à ses coordonnées.", { p0: foundName ? `« ${foundName} »` : tr("Ces documents"), p1: foundName ? "a" : "ont", p2: foundName ? "" : "s" })}
              </p>
              <button type="button" onClick={clearSearch} className="btn-secondary mt-3" style={{ padding: "8px 14px", fontSize: 11 }}>{tr("EFFACER LA RECHERCHE")}</button>
            </div>
          </div>
        )}
      </div>

      <div className="mt-3 flex items-center justify-between gap-4 flex-wrap">
        <ul className="flex items-center gap-4 flex-wrap font-body text-[11px]" style={{ color: "var(--text-secondary)" }} aria-label={tr("Légende de la carte")}>
          <li className="flex items-center gap-1.5"><span aria-hidden className="w-2 h-2 rounded-full" style={{ background: "var(--gold)" }} />{tr("Consultation")}</li>
          <li className="flex items-center gap-1.5"><span aria-hidden className="w-2 h-2 rounded-full" style={{ background: "var(--crimson)" }} />{tr("Incident bloqué")}</li>
          <li className="flex items-center gap-1.5">
            <span aria-hidden className="relative inline-flex items-center justify-center w-3.5 h-3.5 rounded-full" style={{ background: "var(--gold-glow)" }}>
              <span className="w-1.5 h-1.5 rounded-full" style={{ background: "var(--gold)" }} />
            </span>{tr("Moins de 5 min")}</li>
        </ul>
        {!empty && !filtering && <span className="font-body text-[11px]" style={{ color: "var(--text-muted)" }}>{tr("Cliquez sur un repère pour voir le détail et l'itinéraire")}</span>}
        {filtering && !noDoc && <span className="font-body text-[11px]" style={{ color: "var(--text-muted)" }}>{tr("Lieux des documents trouvés, sur toute la période")}</span>}
      </div>

      {top.length > 0 && (
        <div className="mt-4">
          <h3 className="label-tech mb-2">{filtering ? tr("LIEUX DES DOCUMENTS TROUVÉS") : tr("PRINCIPALES PROVENANCES")}</h3>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6">
            {top.map((loc) => (
              <li key={loc.key} style={{ borderTop: "1px solid var(--separator)" }}>
                <button type="button" onClick={() => openDetail(loc.key)} aria-haspopup="dialog"
                  className="rv-provenance w-full flex items-center gap-2 px-2 py-1.5 -mx-2 font-body text-[12px] text-start">
                  <span aria-hidden className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: loc.latestBlocked ? "var(--crimson)" : "var(--gold)" }} />
                  <span className="truncate flex-1" style={{ color: "var(--text-primary)" }}>{loc.place}</span>
                  <span className="font-display text-[11px] tabular-nums" style={{ color: "var(--text-primary)" }}>{formatInt(loc.count)}</span>
                  <span className="font-body text-[11px] w-[92px] text-end truncate" style={{ color: "var(--text-muted)" }}>{relativeTime(loc.latest, now)}</span>
                  <ChevronRight size={13} aria-hidden className="flex-shrink-0" style={{ color: "var(--text-muted)" }} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <LocationDetails loc={detailLoc} open={detail.open && !!detailLoc} onClose={closeDetail} now={now} linksById={linksById}
        scope={selected ? selected.name.toLocaleUpperCase(LOCALE) : null} />
    </section>
  );
}
