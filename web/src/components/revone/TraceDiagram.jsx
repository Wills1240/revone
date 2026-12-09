import { useMemo } from "react";
import { LOCALE } from "@/i18n";
import { MapPin, Clock, Monitor, Smartphone, Tablet, Shield, Activity, Globe, FileText, AlertTriangle, CheckCircle2 } from "lucide-react";
import { frenchCountry } from "@/lib/geoUtils";
import { placeLabel } from "@/components/dashboard/eventMeta";
import { tr } from "@/i18n";

const ACTIVE_MS = 5 * 60 * 1000;
const DASHED = "repeating-linear-gradient(to bottom, var(--gold) 0, var(--gold) 4px, transparent 4px, transparent 8px)";

export default function TraceDiagram({ events, links, ownerName, fileName }) {
  // Un lecteur par lien : ses événements, du plus récent au plus ancien
  const readers = useMemo(() => {
    const linkMap = new Map();
    links.forEach((l) => linkMap.set(l.id, l));

    const readerMap = new Map();
    for (const e of events) {
      if (!e.link_id) continue;
      if (!readerMap.has(e.link_id)) {
        const cfg = linkMap.get(e.link_id)?.config || {};
        readerMap.set(e.link_id, {
          linkId: e.link_id,
          name: cfg.recipient_name || [cfg.recipient_first_name, cfg.recipient_last_name].filter(Boolean).join(" ") || cfg.recipient_email || "Lecteur",
          email: cfg.recipient_email || "",
          fileName: cfg.display_name || cfg.original_name || "",
          events: [],
        });
      }
      readerMap.get(e.link_id).events.push(e);
    }

    return Array.from(readerMap.values()).map((r) => {
      const latest = r.events[0];
      const fp = latest.device_fp || {};
      return {
        ...r,
        city: latest.city,
        commune: latest.commune,
        neighborhood: latest.neighborhood,
        country: latest.country,
        lat: latest.lat,
        lng: latest.lng,
        ip: latest.ip_address,
        deviceType: fp.deviceType || "desktop",
        brand: fp.brand || "",
        model: fp.model || "",
        os: fp.os || "",
        browser: fp.browser || "",
        timestamp: latest.created_date,
        hasBlocked: r.events.some((e) => e.action_blocked),
        eventCount: r.events.length,
      };
    });
  }, [events, links]);

  const activeReaders = readers.filter((r) => Date.now() - new Date(r.timestamp).getTime() < ACTIVE_MS);

  if (readers.length === 0) {
    return (
      <section className="rv-card p-6 md:p-8" aria-label={tr("Schéma de traçage")}>
        <h3 className="label-tech mb-3" style={{ color: "var(--gold-dark)" }}>{tr("SCHÉMA DE TRAÇAGE")}</h3>
        <div className="flex flex-col items-center py-6 text-center">
          <span className="inline-flex items-center justify-center w-14 h-14 rounded-full mb-3" aria-hidden
            style={{ background: "var(--gold-subtle)", color: "var(--gold-dark)" }}>
            <Shield size={22} />
          </span>
          <div className="font-display text-[13px] uppercase tracking-[0.12em]" style={{ color: "var(--text-primary)" }}>{tr("AUCUNE LECTURE POUR L'INSTANT")}</div>
          <p className="mt-2 font-body text-[13px] max-w-md" style={{ color: "var(--text-secondary)" }}>{tr("Le schéma se dessine dès qu'un destinataire ouvre ce document protégé : lieu, appareil et heure de chaque lecture.")}</p>
        </div>
      </section>
    );
  }

  return (
    <section className="rv-card p-4 md:p-6" aria-label={tr("Schéma de traçage{p0}", { p0: fileName ? ` de ${fileName}` : "" })}>
      {/* En-tête */}
      <div className="flex items-start justify-between gap-3 mb-5">
        <div className="min-w-0">
          <h3 className="label-tech" style={{ color: "var(--gold-dark)" }}>{tr("SCHÉMA DE TRAÇAGE EN TEMPS RÉEL")}</h3>
          {fileName && (
            <div className="font-body text-[13px] mt-1 flex items-center gap-1.5 min-w-0" style={{ color: "var(--text-primary)" }}>
              <FileText size={13} aria-hidden style={{ color: "var(--gold-dark)", flexShrink: 0 }} /> <span className="truncate">{fileName}</span>
            </div>
          )}
          <p className="font-body text-[12px] mt-1" style={{ color: "var(--text-secondary)" }}>
            {readers.length}{" "}{tr("lecteur")}{readers.length > 1 ? tr("s") : ""}, {activeReaders.length}{" "}{tr("actif")}{activeReaders.length > 1 ? tr("s") : ""}{" "}{tr("en ce moment")}</p>
        </div>
        {activeReaders.length > 0 && (
          <div className="flex items-center gap-1.5 font-display text-[10px] uppercase tracking-[0.1em] flex-shrink-0" style={{ color: "var(--emerald)" }}>
            <span className="animate-dot-pulse" aria-hidden style={{ width: 8, height: 8, borderRadius: 4, background: "var(--emerald)" }} />{tr("EN DIRECT")}</div>
        )}
      </div>

      {/* Nœud du propriétaire, en haut au centre */}
      <div className="flex flex-col items-center">
        <div className="relative" aria-hidden style={{ width: 56, height: 56 }}>
          <div className="absolute inset-0 animate-node-pulse" style={{ borderRadius: 28, background: "var(--gold-glow)" }} />
          <div className="relative flex items-center justify-center" style={{ width: 56, height: 56, background: "var(--gold-subtle)", boxShadow: "inset 0 0 0 2px var(--gold)", borderRadius: 28, color: "var(--gold-dark)" }}>
            <Shield size={24} />
          </div>
        </div>
        <div className="mt-2 font-display text-[13px] text-center break-words" style={{ color: "var(--text-primary)" }}>{ownerName || tr("VOUS")}</div>
        <div className="label-tech" style={{ color: "var(--gold-dark)" }}>{tr("SOURCE, PROPRIÉTAIRE")}</div>
      </div>

      {/* Liaison verticale */}
      <div className="flex justify-center" aria-hidden>
        <div style={{ width: 2, height: 28, backgroundImage: DASHED }} />
      </div>

      {/* Liaison horizontale au-dessus des lecteurs */}
      <div className="relative">
        {readers.length > 1 && (
          <div className="hidden sm:block" aria-hidden style={{
            position: "absolute", top: 0, height: 2,
            left: `${100 / (readers.length * 2)}%`,
            right: `${100 / (readers.length * 2)}%`,
            background: "var(--gold)",
          }} />
        )}

        {/* Lecteurs, chacun relié à la liaison horizontale */}
        <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4" aria-label={tr("Lecteurs du document")}>
          {readers.map((reader) => (
            <li key={reader.linkId}>
              <div className="flex justify-center" aria-hidden>
                <div style={{ width: 2, height: 20, backgroundImage: DASHED }} />
              </div>
              <ReaderNode reader={reader} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

const DEVICE_ICONS = { mobile: Smartphone, tablet: Tablet, desktop: Monitor };

// Fiche d'un lecteur : identité, lieu, appareil, heure de la dernière lecture et état
function ReaderNode({ reader }) {
  const isActive = Date.now() - new Date(reader.timestamp).getTime() < ACTIVE_MS;
  const statusColor = reader.hasBlocked ? "var(--crimson)" : "var(--emerald)";
  const DeviceIcon = DEVICE_ICONS[reader.deviceType] || Monitor;

  return (
    <div className="p-4 h-full relative" style={{ background: "var(--bg-elevated)", boxShadow: `inset 3px 0 0 ${statusColor}`, borderRadius: "var(--r-md)" }}>
      {isActive && (
        <div className="absolute top-3 end-3 flex items-center gap-1" title={tr("Lecture en cours")}>
          <span className="animate-dot-pulse" aria-hidden style={{ width: 8, height: 8, borderRadius: 4, background: "var(--emerald)" }} />
          <span className="sr-only">{tr("Lecture en cours")}</span>
        </div>
      )}

      {/* Identité du lecteur */}
      <div className="flex items-center gap-2.5 mb-3 pe-4">
        <div className="flex items-center justify-center flex-shrink-0" aria-hidden
          style={{ width: 32, height: 32, background: reader.hasBlocked ? "var(--crimson-bg)" : "var(--gold-subtle)", borderRadius: 16, color: reader.hasBlocked ? "var(--crimson)" : "var(--gold-dark)" }}>
          <span className="font-display text-[12px]">{reader.name[0]?.toUpperCase() || "?"}</span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="font-display text-[12px] truncate" style={{ color: "var(--text-primary)" }}>{reader.name}</div>
          {reader.email && reader.email !== reader.name && <div className="font-body text-[11px] truncate" style={{ color: "var(--text-secondary)" }}>{reader.email}</div>}
        </div>
      </div>

      {/* Document ouvert */}
      {reader.fileName && (
        <div className="mb-2 px-2 py-1 font-body text-[11px] flex items-center gap-1.5 min-w-0" style={{ background: "var(--bg-card)", borderRadius: "var(--r-sm)", color: "var(--text-secondary)" }}>
          <FileText size={11} aria-hidden style={{ flexShrink: 0 }} /> <span className="truncate">{reader.fileName}</span>
        </div>
      )}

      {/* Lieu de la dernière lecture */}
      <div className="flex items-center gap-1.5 font-display text-[11px] uppercase tracking-[0.06em] mb-1.5" style={{ color: "var(--text-primary)" }}>
        <MapPin size={12} aria-hidden style={{ color: "var(--gold-dark)", flexShrink: 0 }} />
        <span className="truncate">{placeLabel(reader) || `${reader.city || tr("Ville inconnue")}, ${frenchCountry(reader.country)}`}</span>
      </div>

      {/* Coordonnées (si disponibles) */}
      {Number.isFinite(reader.lat) && Number.isFinite(reader.lng) && (
        <div className="font-mono text-[10px] mb-2" style={{ color: "var(--text-muted)" }}>
          {reader.lat.toFixed(4)}°, {reader.lng.toFixed(4)}{tr("°, IP :")}{" "}{reader.ip || tr("non disponible")}
        </div>
      )}

      {/* Appareil */}
      <div className="space-y-1 pt-2" style={{ borderTop: "1px solid var(--separator)" }}>
        <div className="flex items-center gap-1.5 font-body text-[12px] min-w-0" style={{ color: "var(--text-secondary)" }}>
          <DeviceIcon size={12} aria-hidden style={{ color: "var(--gold-dark)", flexShrink: 0 }} />
          {reader.brand && <span>{reader.brand}</span>}
          {reader.model && <span className="truncate">{reader.model}</span>}
          {reader.os && (
            <>
              {(reader.brand || reader.model) && <span aria-hidden className="inline-block w-1 h-1 rounded-full flex-shrink-0" style={{ background: "var(--text-muted)" }} />}
              <span style={{ color: "var(--text-muted)" }}>{reader.os}</span>
            </>
          )}
          {!reader.brand && !reader.model && !reader.os && <span>{tr("Appareil non identifié")}</span>}
        </div>
        {reader.browser && (
          <div className="flex items-center gap-1.5 font-body text-[12px]" style={{ color: "var(--text-muted)" }}>
            <Globe size={11} aria-hidden /> {reader.browser}
          </div>
        )}
      </div>

      {/* Heure précise de la dernière lecture */}
      <div className="flex items-center justify-between gap-2 mt-3 pt-2 flex-wrap" style={{ borderTop: "1px solid var(--separator)" }}>
        <div className="flex items-center gap-1.5 font-display text-[10px] uppercase tracking-[0.1em]" style={{ color: "var(--text-muted)" }}>
          <Clock size={10} aria-hidden /> {new Date(reader.timestamp).toLocaleString(LOCALE, { dateStyle: "short", timeStyle: "medium" })}
        </div>
        <div className="flex items-center gap-1 font-display text-[10px] uppercase tracking-[0.08em]" style={{ color: statusColor }}>
          <Activity size={10} aria-hidden /> {reader.eventCount}{" "}{tr("événement")}{reader.eventCount > 1 ? tr("s") : ""}
        </div>
      </div>

      {/* État */}
      <div className="mt-2">
        <span className="inline-flex items-center gap-1 px-2 py-1 font-display text-[10px] uppercase tracking-[0.1em]"
          style={{ background: reader.hasBlocked ? "var(--crimson-bg)" : "var(--emerald-bg)", color: statusColor, borderRadius: "var(--r-pill)" }}>
          {reader.hasBlocked ? <AlertTriangle size={11} aria-hidden /> : <CheckCircle2 size={11} aria-hidden />}
          {reader.hasBlocked ? tr("INCIDENTS DÉTECTÉS") : tr("ACCÈS NORMAL")}
        </span>
      </div>
    </div>
  );
}
