// Fenêtre de détails d'une provenance de la carte des consultations (grammaire des fenêtres d'Assurcare) : le repère
// cliqué s'envole jusqu'à l'en-tête, la fenêtre se pose puis s'agrandit jusqu'à ses données. Elle reste vivante : un
// nouvel événement au même endroit s'y ajoute en temps réel. Elle propose l'itinéraire jusqu'au point exact de l'action
// dans Google Maps ou l'application de navigation de l'appareil.
import { useMemo, useState } from "react";
import { LOCALE } from "@/i18n";
import { Link } from "react-router-dom";
import { MapPin, Search, ChevronLeft, ChevronRight, ArrowRight, User, FileText, Monitor, Navigation } from "lucide-react";
import Modal from "@/components/revone/Modal";
import { relativeTime, formatDateTime } from "@/lib/format";
import { eventMeta, readerOf, TONES, formatInt, plural, placeLevels } from "./eventMeta";
import { normalize } from "./useEventLinks";
import { tr } from "@/i18n";

const PAGE_SIZE = 6;

function precisionOf(e) {
  if (!e) return "";
  if (e.geo_source === "gps") return e.geo_accuracy_m ? tr("position GPS, à {p0} m près", { p0: formatInt(Math.round(e.geo_accuracy_m)) }) : "position GPS";
  if (e.geo_source === "edge") return tr("position estimée par le réseau");
  return tr("position approximative, d'après l'adresse IP");
}

function deviceOf(e) {
  const fp = e?.device_fp && typeof e.device_fp === "object" ? e.device_fp : {};
  const browser = fp.browser || "";
  const os = fp.os || "";
  if (browser && os) return tr("{p0} sur {p1}", { p0: browser, p1: os });
  return browser || os || "";
}

// Point de l'itinéraire : la position GPS la plus récente, à défaut la plus récente tout court
function routePoint(events) {
  const sorted = [...(events || [])].sort((a, b) => new Date(b.created_date) - new Date(a.created_date));
  return sorted.find((e) => e.geo_source === "gps") || sorted[0] || null;
}

// Un seul bouton : Google Maps par défaut (ordinateur, et Android où le lien officiel ouvre l'application Google
// Maps) ; sur iPhone et iPad, l'application de navigation de l'appareil (Plans), qu'une page web peut ouvrir sans
// erreur alors qu'elle ne peut pas savoir si Google Maps y est installé.
const isAppleMobile = () => typeof navigator !== "undefined"
  && (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

function routeUrl(lat, lng) {
  if (isAppleMobile()) return `https://maps.apple.com/?daddr=${lat},${lng}&dirflg=d`;
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}

function Itinerary({ point }) {
  if (!point) return null;
  const lat = point.lat.toFixed(6);
  const lng = point.lng.toFixed(6);
  const approximate = point.geo_source !== "gps";
  return (
    <section className="rv-inset p-4" aria-labelledby="rv-route-title">
      <div className="flex flex-col sm:flex-row sm:items-center gap-4">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <span aria-hidden className="rv-icon-tile w-9 h-9" style={{ background: "var(--gold-subtle)", color: "var(--gold-dark)" }}><Navigation size={16} /></span>
          <div className="min-w-0">
            <h3 id="rv-route-title" className="label-tech" style={{ color: "var(--text-primary)" }}>{tr("ITINÉRAIRE VERS CE POINT")}</h3>
            <p className="mt-1 font-body text-[12px]" style={{ color: "var(--text-secondary)" }}>
              {approximate
                ? tr("Position approximative : l'itinéraire mène au centre de la zone estimée.")
                : tr("Itinéraire jusqu'à la position exacte de l'action, dans Google Maps ou l'application de navigation de l'appareil.")}
            </p>
          </div>
        </div>
        <a href={routeUrl(lat, lng)} target="_blank" rel="noopener noreferrer" className="rv-route-btn rv-route-btn--main"
          aria-label={tr("Tracer l'itinéraire, ouvre l'application de navigation dans un nouvel onglet")}>
          <Navigation size={14} aria-hidden />{" "}{tr("TRACER L'ITINÉRAIRE")}</a>
      </div>
    </section>
  );
}

// Lieu exact, niveau par niveau (pays, région, ville, commune, quartier, rue), tel que déterminé par le serveur
function PlaceDetail({ point }) {
  const levels = placeLevels(point);
  if (!levels.length) return null;
  return (
    <section className="rv-inset p-4" aria-labelledby="rv-place-title">
      <h3 id="rv-place-title" className="label-tech" style={{ color: "var(--text-primary)" }}>{tr("LIEU EXACT")}</h3>
      <dl className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3">
        {levels.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="label-tech">{label}</dt>
            <dd className="mt-1 font-body text-[14px] break-words" style={{ color: "var(--text-primary)" }}>{value}</dd>
          </div>
        ))}
      </dl>
      {point?.address && <p className="mt-3 font-body text-[12px]" style={{ color: "var(--text-secondary)" }}>{point.address}</p>}
    </section>
  );
}

function Stat({ label, value, tone }) {
  return (
    <div className="rv-inset px-4 py-3 min-w-0">
      <div className="label-tech truncate">{label}</div>
      <div className="mt-1 font-display text-[22px] tabular-nums" style={{ color: tone || "var(--text-primary)" }}>{formatInt(value)}</div>
    </div>
  );
}

function Body({ loc, now, linksById }) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const events = useMemo(() => [...(loc.events || [])].sort((a, b) => new Date(b.created_date) - new Date(a.created_date)), [loc.events]);
  const linkIds = useMemo(() => [...new Set(events.map((e) => e.link_id).filter(Boolean))], [events]);

  const rows = useMemo(() => events.map((e) => {
    const meta = eventMeta(e);
    const reader = readerOf(linksById?.get(e.link_id));
    return { e, meta, reader, device: deviceOf(e) };
  }), [events, linksById]);

  const q = normalize(query);
  const filtered = q
    ? rows.filter((r) => normalize([r.meta.label, r.reader.label, r.reader.email, r.reader.document, r.device].join(" ")).includes(q))
    : rows;
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const shown = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  const views = events.filter((e) => e.event_type === "view").length;
  const readers = new Set(rows.map((r) => r.reader.email || r.reader.label).filter(Boolean)).size;
  const first = events[events.length - 1];
  const last = events[0];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Stat label={tr("ÉVÉNEMENTS")} value={loc.count} />
        <Stat label={tr("CONSULTATIONS")} value={views} />
        <Stat label={tr("BLOQUÉS")} value={loc.blocked} tone={loc.blocked ? "var(--crimson)" : undefined} />
        <Stat label={tr("DOCUMENTS")} value={linkIds.length} />
      </div>

      <dl className="grid grid-cols-1 sm:grid-cols-3 gap-x-6 gap-y-2 font-body text-[13px]">
        <div>
          <dt className="label-tech">{tr("PREMIÈRE ACTIVITÉ")}</dt>
          <dd className="mt-1" style={{ color: "var(--text-primary)" }}>{first ? formatDateTime(first.created_date, { dateStyle: "medium", timeStyle: "short" }) : tr("Aucune")}</dd>
        </div>
        <div>
          <dt className="label-tech">{tr("DERNIÈRE ACTIVITÉ")}</dt>
          <dd className="mt-1" style={{ color: "var(--text-primary)" }}>{last ? relativeTime(last.created_date, now) : tr("Aucune")}</dd>
        </div>
        <div>
          <dt className="label-tech">{tr("LECTEURS IDENTIFIÉS")}</dt>
          <dd className="mt-1" style={{ color: "var(--text-primary)" }}>{readers ? plural(readers, "personne", "personnes") : tr("Aucun pour l'instant")}</dd>
        </div>
      </dl>

      <PlaceDetail point={routePoint(events)} />

      <Itinerary point={routePoint(events)} />

      <div>
        <div className="flex items-center justify-between gap-3 flex-wrap mb-3">
          <h3 className="label-tech">{tr("JOURNAL DE CETTE PROVENANCE")}</h3>
          <label className="relative w-full sm:w-64">
            <span className="sr-only">{tr("Filtrer les événements")}</span>
            <Search size={14} aria-hidden className="absolute start-3 top-1/2 -translate-y-1/2" style={{ color: "var(--text-muted)" }} />
            <input type="search" value={query} onChange={(e) => { setQuery(e.target.value); setPage(1); }} placeholder={tr("Filtrer")}
              className="rv-input rv-select-search" style={{ paddingLeft: 34, paddingTop: 8, paddingBottom: 8, fontSize: 13 }} />
          </label>
        </div>

        <div className="rv-inset overflow-hidden">
          {shown.length === 0 ? (
            <p className="px-4 py-6 text-center font-body text-[13px]" style={{ color: "var(--text-muted)" }}>{tr("Aucun événement ne correspond à ce filtre.")}</p>
          ) : (
            <ul key={`${current}-${q}`} aria-label={tr("Événements de cette provenance, du plus récent au plus ancien")}>
              {shown.map(({ e, meta, reader, device }, i) => {
                const tone = TONES[meta.tone] || TONES.muted;
                const Icon = meta.icon;
                return (
                  <li key={e.id} className="rv-location-row flex items-start gap-3 px-4 py-3" style={{ animationDelay: `${i * 40}ms`, borderTop: i ? "1px solid var(--separator)" : undefined }}>
                    <span aria-hidden className="rv-icon-tile w-8 h-8 mt-0.5" style={{ background: tone.bg, color: tone.fg }}><Icon size={14} /></span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-3">
                        <span className="font-display text-[11px] uppercase tracking-[0.1em] truncate" style={{ color: meta.tone === "crimson" ? "var(--crimson)" : "var(--text-primary)" }}>{meta.label}</span>
                        <time dateTime={e.created_date} title={formatDateTime(e.created_date, { dateStyle: "medium", timeStyle: "medium" })}
                          className="ms-auto flex-shrink-0 font-body text-[12px]" style={{ color: "var(--text-muted)" }}>
                          {relativeTime(e.created_date, now)}
                        </time>
                      </div>
                      <div className="mt-1 flex items-center gap-x-4 gap-y-1 flex-wrap font-body text-[12px] min-w-0" style={{ color: "var(--text-secondary)" }}>
                        <span className="inline-flex items-center gap-1.5 min-w-0 max-w-full">
                          <User size={12} aria-hidden className="flex-shrink-0" style={{ color: "var(--gold-dark)" }} />
                          <span className="truncate" style={{ color: reader.label ? "var(--text-primary)" : "var(--text-muted)" }}>{reader.label || tr("Lecteur non identifié")}</span>
                        </span>
                        {reader.document && (
                          <span className="inline-flex items-center gap-1.5 min-w-0 max-w-full">
                            <FileText size={12} aria-hidden className="flex-shrink-0" />
                            <span className="truncate">{reader.document}</span>
                          </span>
                        )}
                        {device && (
                          <span className="inline-flex items-center gap-1.5 min-w-0 max-w-full" style={{ color: "var(--text-muted)" }}>
                            <Monitor size={12} aria-hidden className="flex-shrink-0" />
                            <span className="truncate">{device}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {filtered.length > PAGE_SIZE && (
          <div className="mt-3 flex items-center justify-between gap-3">
            <span className="font-body text-[12px]" style={{ color: "var(--text-muted)" }}>
              {plural(filtered.length, tr("résultat"), tr("résultats"))}{tr(", page")}{" "}{current}{" "}{tr("sur")}{" "}{pages}
            </span>
            <div className="flex items-center gap-2">
              <button type="button" className="rv-iconbtn" disabled={current <= 1} onClick={() => setPage(current - 1)} aria-label={tr("Page précédente")}
                style={{ background: "var(--bg-surface)", opacity: current <= 1 ? 0.4 : 1 }}><ChevronLeft size={16} /></button>
              <button type="button" className="rv-iconbtn" disabled={current >= pages} onClick={() => setPage(current + 1)} aria-label={tr("Page suivante")}
                style={{ background: "var(--bg-surface)", opacity: current >= pages ? 0.4 : 1 }}><ChevronRight size={16} /></button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function LocationDetails({ loc, open, onClose, now, linksById, scope }) {
  if (!loc) return null;
  const point = routePoint(loc.events);
  const coords = `${loc.lat.toFixed(4)}°, ${loc.lng.toFixed(4)}°`;
  return (
    <Modal open={open} onClose={onClose} size="xl" icon={MapPin} tone={loc.latestBlocked ? "danger" : "default"}
      eyebrow={scope ? tr("PROVENANCE, {p0}", { p0: scope }) : tr("PROVENANCE")} title={loc.place.toLocaleUpperCase(LOCALE)}
      description={`${coords}, ${precisionOf(point)}.`}
      footer={(
        <>
          <Link to="/history" onClick={onClose} className="btn-secondary inline-flex items-center justify-center gap-2" style={{ padding: "10px 16px" }}>{tr("HISTORIQUE COMPLET")}{" "}<ArrowRight size={14} aria-hidden />
          </Link>
          <button type="button" data-autofocus onClick={onClose} className="btn-primary" style={{ padding: "10px 16px" }}><span>{tr("FERMER")}</span></button>
        </>
      )}>
      <Body key={loc.key} loc={loc} now={now} linksById={linksById} />
    </Modal>
  );
}
