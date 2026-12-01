import { useMemo } from "react";
import { MapPin, Clock, Monitor, Smartphone, Tablet, Shield, Activity, Globe } from "lucide-react";
import { frenchCountry } from "@/lib/geoUtils";

export default function TraceDiagram({ events, links, ownerName, fileName }) {
  // Group events by link_id to get unique readers with their access details
  const readers = useMemo(() => {
    const linkMap = new Map();
    links.forEach((l) => linkMap.set(l.id, l));

    const readerMap = new Map();
    for (const e of events) {
      if (!e.link_id) continue;
      if (!readerMap.has(e.link_id)) {
        const link = linkMap.get(e.link_id);
        const cfg = link?.config || {};
        readerMap.set(e.link_id, {
          linkId: e.link_id,
          name: cfg.recipient_name || [cfg.recipient_first_name, cfg.recipient_last_name].filter(Boolean).join(" ") || "Lecteur",
          email: cfg.recipient_email || "",
          fileName: cfg.display_name || cfg.original_name || "",
          events: [],
        });
      }
      readerMap.get(e.link_id).events.push(e);
    }

    return Array.from(readerMap.values()).map((r) => {
      const latest = r.events[0];
      const hasBlocked = r.events.some((e) => e.action_blocked);
      const deviceFp = latest.device_fp || {};
      return {
        ...r,
        latestEvent: latest,
        city: latest.city,
        country: latest.country,
        lat: latest.lat,
        lng: latest.lng,
        ip: latest.ip_address,
        deviceType: deviceFp.deviceType || "desktop",
        brand: deviceFp.brand || "",
        model: deviceFp.model || "",
        os: deviceFp.os || "",
        browser: deviceFp.browser || "",
        deviceLabel: deviceFp.label || deviceFp.device || "",
        timestamp: latest.created_date,
        hasBlocked,
        eventCount: r.events.length,
      };
    });
  }, [events, links]);

  const activeReaders = readers.filter((r) => Date.now() - new Date(r.timestamp).getTime() < 5 * 60 * 1000);

  if (readers.length === 0) {
    return (
      <div className="rv-card p-8">
        <div className="label-tech mb-3" style={{ color: "var(--gold-dark)" }}>◈ SCHÉMA DE TRAÇAGE</div>
        <div className="flex flex-col items-center py-6">
          <Shield size={32} style={{ color: "var(--text-muted)", marginBottom: 12 }} />
          <div className="font-display text-[12px] uppercase tracking-[0.2em]" style={{ color: "var(--text-muted)" }}>── AUCUN ACCÈS ENCORE ──</div>
          <p className="mt-2 font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>
            Le schéma apparaîtra dès qu'un document protégé sera consulté.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="rv-card p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-5">
        <div>
          <div className="label-tech" style={{ color: "var(--gold-dark)" }}>◈ SCHÉMA DE TRAÇAGE — TEMPS RÉEL</div>
          {fileName && <div className="font-body text-[12px] mt-1 truncate" style={{ color: "var(--text-primary)" }}>📄 {fileName}</div>}
          <p className="font-body text-[12px] mt-1" style={{ color: "var(--text-muted)" }}>
            {readers.length} lecteur{readers.length > 1 ? "s" : ""} · {activeReaders.length} actif{activeReaders.length > 1 ? "s" : ""} maintenant
          </p>
        </div>
        {activeReaders.length > 0 && (
          <div className="flex items-center gap-1.5 font-display text-[10px] uppercase tracking-[0.1em]" style={{ color: "var(--emerald)" }}>
            <span className="animate-dot-pulse" style={{ width: 8, height: 8, borderRadius: 4, background: "var(--emerald)" }} />
            EN DIRECT
          </div>
        )}
      </div>

      {/* Owner node — center top */}
      <div className="flex flex-col items-center mb-0">
        <div className="relative" style={{ width: 56, height: 56 }}>
          <div className="absolute inset-0 animate-node-pulse" style={{ borderRadius: 28, background: "var(--gold-glow)" }} />
          <div className="relative flex items-center justify-center" style={{ width: 56, height: 56, background: "var(--gold-subtle)", border: "2px solid var(--gold)", borderRadius: 28, color: "var(--gold-dark)" }}>
            <Shield size={24} />
          </div>
        </div>
        <div className="mt-2 font-display text-[13px]" style={{ color: "var(--text-primary)" }}>{ownerName || "VOUS"}</div>
        <div className="label-tech" style={{ color: "var(--gold-dark)" }}>◈ SOURCE — PROPRIÉTAIRE</div>
      </div>

      {/* Vertical connector */}
      <div className="flex justify-center my-0">
        <div style={{ width: 2, height: 28, background: "var(--gold)", borderStyle: "dashed", backgroundImage: "repeating-linear-gradient(to bottom, var(--gold) 0, var(--gold) 4px, transparent 4px, transparent 8px)" }} />
      </div>

      {/* Horizontal connector spanning reader cards */}
      <div className="relative">
        {readers.length > 1 && (
          <div className="hidden sm:block" style={{
            position: "absolute", top: 0, height: 2,
            left: `calc(${100 / (readers.length * 2)}% )`,
            right: `calc(${100 / (readers.length * 2)}% )`,
            background: "var(--gold)",
          }} />
        )}

        {/* Reader cards grid with drop connectors */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {readers.map((reader) => (
            <div key={reader.linkId}>
              {/* Drop connector */}
              <div className="flex justify-center mb-0">
                <div style={{ width: 2, height: 20, background: "var(--gold)", backgroundImage: "repeating-linear-gradient(to bottom, var(--gold) 0, var(--gold) 4px, transparent 4px, transparent 8px)" }} />
              </div>
              <ReaderNode reader={reader} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ─── Reader node card ─── */
function ReaderNode({ reader }) {
  const isActive = Date.now() - new Date(reader.timestamp).getTime() < 5 * 60 * 1000;
  const deviceIcons = { mobile: <Smartphone size={12} />, tablet: <Tablet size={12} />, desktop: <Monitor size={12} /> };
  const statusColor = reader.hasBlocked ? "var(--crimson)" : "var(--emerald)";

  return (
    <div className="rv-card p-4" style={{ borderLeft: `3px solid ${statusColor}`, position: "relative" }}>
      {/* Active pulse indicator */}
      {isActive && (
        <div className="absolute top-3 right-3 flex items-center gap-1">
          <span className="animate-dot-pulse" style={{ width: 8, height: 8, borderRadius: 4, background: "var(--emerald)" }} />
        </div>
      )}

      {/* Reader identity */}
      <div className="flex items-center gap-2.5 mb-3">
        <div className="flex items-center justify-center flex-shrink-0" style={{ width: 32, height: 32, background: reader.hasBlocked ? "var(--crimson-bg)" : "var(--gold-subtle)", border: `1px solid ${reader.hasBlocked ? "var(--crimson)" : "var(--border-strong)"}`, borderRadius: 16, color: reader.hasBlocked ? "var(--crimson)" : "var(--gold-dark)" }}>
          <span className="font-display text-[12px]">{reader.name[0]?.toUpperCase() || "?"}</span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="font-display text-[12px] truncate" style={{ color: "var(--text-primary)" }}>{reader.name}</div>
          {reader.email && <div className="font-body text-[10px] truncate" style={{ color: "var(--text-muted)" }}>{reader.email}</div>}
        </div>
      </div>

      {/* Document opened */}
      {reader.fileName && (
        <div className="mb-2 px-2 py-1 font-body text-[10px] truncate" style={{ background: "var(--bg-elevated)", borderRadius: 2, color: "var(--text-secondary)" }}>
          📄 {reader.fileName}
        </div>
      )}

      {/* Geolocation — precise city */}
      <div className="flex items-center gap-1.5 font-display text-[11px] uppercase tracking-[0.06em] mb-1.5" style={{ color: "var(--text-primary)" }}>
        <MapPin size={12} style={{ color: "var(--gold-dark)", flexShrink: 0 }} />
        {reader.city ? reader.city : "Ville inconnue"}, {frenchCountry(reader.country)}
      </div>

      {/* Coordinates (if available) */}
      {reader.lat && reader.lng && (
        <div className="font-mono text-[9px] mb-2" style={{ color: "var(--text-muted)" }}>
          {reader.lat.toFixed(4)}°, {reader.lng.toFixed(4)}° · IP: {reader.ip || "—"}
        </div>
      )}

      {/* Device details */}
      <div className="space-y-1 pt-2" style={{ borderTop: "1px solid var(--rv-border)" }}>
        <div className="flex items-center gap-1.5 font-body text-[11px]" style={{ color: "var(--text-secondary)" }}>
          <span style={{ color: "var(--gold-dark)" }}>{deviceIcons[reader.deviceType] || deviceIcons.desktop}</span>
          {reader.brand && <span>{reader.brand}</span>}
          {reader.model && <span className="truncate">{reader.model}</span>}
          {reader.os && <span style={{ color: "var(--text-muted)" }}>· {reader.os}</span>}
        </div>
        {reader.browser && (
          <div className="flex items-center gap-1.5 font-body text-[11px]" style={{ color: "var(--text-muted)" }}>
            <Globe size={11} /> {reader.browser}
          </div>
        )}
      </div>

      {/* Timestamp — precise */}
      <div className="flex items-center justify-between mt-3 pt-2" style={{ borderTop: "1px solid var(--rv-border)" }}>
        <div className="flex items-center gap-1.5 font-display text-[10px] uppercase tracking-[0.1em]" style={{ color: "var(--text-muted)" }}>
          <Clock size={10} /> {new Date(reader.timestamp).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "medium" })}
        </div>
        <div className="flex items-center gap-1 font-display text-[9px] uppercase tracking-[0.1em]" style={{ color: statusColor }}>
          <Activity size={9} /> {reader.eventCount} ×
        </div>
      </div>

      {/* Status badge */}
      <div className="mt-2">
        <span className="inline-flex items-center gap-1 px-2 py-0.5 font-display text-[9px] uppercase tracking-[0.1em]"
          style={{ background: reader.hasBlocked ? "var(--crimson-bg)" : "var(--emerald-bg)", color: statusColor, borderRadius: 2, border: `1px solid ${statusColor}` }}>
          {reader.hasBlocked ? "⚠ INCIDENTS DÉTECTÉS" : "● ACCÈS NORMAL"}
        </span>
      </div>
    </div>
  );
}