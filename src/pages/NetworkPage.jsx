import { db } from '@/api/client';

import { useEffect, useMemo, useRef, useState } from "react";

import { Globe, MapPin, Activity, Users, Monitor, Smartphone, Tablet, Clock, FileText, ChevronRight } from "lucide-react";
import { useCollaboratorFiles } from "@/hooks/useCollaboratorFiles";
import TraceDiagram from "@/components/revone/TraceDiagram";

const COUNTRY_FR = {
  "France": "France", "United States": "États-Unis", "United Kingdom": "Royaume-Uni",
  "Germany": "Allemagne", "Spain": "Espagne", "Italy": "Italie", "Belgium": "Belgique",
  "Switzerland": "Suisse", "Canada": "Canada", "Morocco": "Maroc", "Algeria": "Algérie",
  "Tunisia": "Tunisie", "Senegal": "Sénégal", "Ivory Coast": "Côte d'Ivoire",
  "Cameroon": "Cameroun", "Congo": "Congo", "Gabon": "Gabon", "Madagascar": "Madagascar",
  "Mali": "Mali", "Burkina Faso": "Burkina Faso", "Guinea": "Guinée", "Togo": "Togo",
  "Benin": "Bénin", "Niger": "Niger", "Chad": "Tchad", "Rwanda": "Rwanda",
  "Burundi": "Burundi", "Mauritania": "Mauritanie", "Reunion": "La Réunion",
  "Netherlands": "Pays-Bas", "Portugal": "Portugal", "Luxembourg": "Luxembourg",
  "China": "Chine", "Japan": "Japon", "South Korea": "Corée du Sud", "India": "Inde",
  "Brazil": "Brésil", "Argentina": "Argentine", "Mexico": "Mexique",
  "Australia": "Australie", "Russia": "Russie", "South Africa": "Afrique du Sud",
  "Egypt": "Égypte", "Nigeria": "Nigéria", "Ghana": "Ghana",
};

function frenchCountry(name) { return COUNTRY_FR[name] || name || "Inconnu"; }

const EVENT_LABELS = {
  view: "Consultation", screenshot_attempt: "Tentative de capture",
  copy_attempt: "Tentative de copie", print_attempt: "Tentative d'impression",
  download_attempt: "Tentative de téléchargement", devtools_open: "Outils développeur",
  code_invalid: "Code incorrect saisi", unauthorized_attempt: "Personne non reconnue", geo_violation: "Hors zone autorisée",
  visibility_hidden: "Page masquée", access_request: "Demande d'accès",
};

function eventLabel(type) { return EVENT_LABELS[type] || type; }

export default function NetworkPage() {
  const [events, setEvents] = useState([]);
  const [links, setLinks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedFileId, setSelectedFileId] = useState(null);
  const [activeTab, setActiveTab] = useState("geo");
  const { me, allFileIds } = useCollaboratorFiles();
  const meRef = useRef(me);
  const allFileIdsRef = useRef(allFileIds);
  useEffect(() => { meRef.current = me; allFileIdsRef.current = allFileIds; }, [me, allFileIds]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const results = await Promise.allSettled([
          db.entities.TrackingEvent.list("-created_date", 500),
          db.entities.ProtectedLink.filter({ file_id: { $in: allFileIdsRef.current || [] } }, { sort: "-created_date", limit: 500 }),
        ]);
        const e = results[0].status === 'fulfilled' ? results[0].value : [];
        const lRes = results[1].status === 'fulfilled' ? results[1].value : null;
        const allLinks = lRes ? (Array.isArray(lRes) ? lRes : lRes.items || []) : [];
        if (cancelled) return;
        const fileIdSet = new Set(allFileIdsRef.current);
        const visible = meRef.current
          ? e.filter((ev) => fileIdSet.has(ev.file_id) || ev.owner_id === meRef.current.id)
          : e;
        setEvents(visible);
        setLinks(allLinks);
      } catch (err) { console.error('Network load error:', err); }
      setLoading(false);
    }
    load();
    const interval = setInterval(load, 20000);
    return () => { cancelled = true; clearInterval(interval); };
  }, [allFileIds.length > 0]);

  // Group links by file_id to create file selector list
  const filesWithTracking = useMemo(() => {
    const fileMap = new Map();
    const fileIdSet = new Set(allFileIdsRef.current);
    const userId = meRef.current?.id;

    links.forEach((l) => {
      if (!fileIdSet.has(l.file_id) && l.created_by_id !== userId) return;
      const fid = l.file_id;
      if (!fileMap.has(fid)) {
        const cfg = l.config || {};
        fileMap.set(fid, {
          id: fid,
          name: cfg.display_name || cfg.original_name || "Document",
          linkCount: 0, eventCount: 0, activeReaders: 0,
        });
      }
      fileMap.get(fid).linkCount++;
    });

    events.forEach((e) => {
      if (fileMap.has(e.file_id)) {
        const f = fileMap.get(e.file_id);
        f.eventCount++;
        if (Date.now() - new Date(e.created_date).getTime() < 5 * 60 * 1000) f.activeReaders++;
      }
    });

    return Array.from(fileMap.values()).sort((a, b) => b.eventCount - a.eventCount);
  }, [events, links]);

  // Auto-select first file
  useEffect(() => {
    if (!selectedFileId && filesWithTracking.length > 0) {
      setSelectedFileId(filesWithTracking[0].id);
    }
  }, [filesWithTracking, selectedFileId]);

  // Filter to selected file
  const fileEvents = useMemo(() => events.filter((e) => e.file_id === selectedFileId), [events, selectedFileId]);
  const fileLinks = useMemo(() => links.filter((l) => l.file_id === selectedFileId), [links, selectedFileId]);
  const selectedFile = filesWithTracking.find((f) => f.id === selectedFileId);

  // Distributions for selected file
  const byCountry = useMemo(() => {
    const m = new Map();
    fileEvents.forEach((e) => { if (e.country) { const fr = frenchCountry(e.country); m.set(fr, (m.get(fr) ?? 0) + 1); } });
    return Array.from(m.entries()).sort((a, b) => b[1] - a[1]);
  }, [fileEvents]);

  const byCity = useMemo(() => {
    const m = new Map();
    fileEvents.forEach((e) => { if (e.city) m.set(e.city, (m.get(e.city) ?? 0) + 1); });
    return Array.from(m.entries()).sort((a, b) => b[1] - a[1]).slice(0, 10);
  }, [fileEvents]);

  const byEventType = useMemo(() => {
    const m = new Map();
    fileEvents.forEach((e) => { if (e.event_type) m.set(e.event_type, (m.get(e.event_type) ?? 0) + 1); });
    return Array.from(m.entries()).sort((a, b) => b[1] - a[1]);
  }, [fileEvents]);

  const byDevice = useMemo(() => {
    const m = new Map();
    fileEvents.forEach((e) => { const dt = e.device_fp?.deviceType || "desktop"; m.set(dt, (m.get(dt) ?? 0) + 1); });
    return Array.from(m.entries()).sort((a, b) => b[1] - a[1]);
  }, [fileEvents]);

  const byBrand = useMemo(() => {
    const m = new Map();
    fileEvents.forEach((e) => { const b = e.device_fp?.brand; if (b) m.set(b, (m.get(b) ?? 0) + 1); });
    return Array.from(m.entries()).sort((a, b) => b[1] - a[1]).slice(0, 8);
  }, [fileEvents]);

  const recentEvents = useMemo(() => fileEvents.slice(0, 20), [fileEvents]);

  const maxCountry = byCountry[0]?.[1] ?? 1;
  const maxCity = byCity[0]?.[1] ?? 1;
  const maxEvent = byEventType[0]?.[1] ?? 1;
  const maxBrand = byBrand[0]?.[1] ?? 1;

  const tabs = [
    { id: "geo", label: "GÉOGRAPHIE" },
    { id: "devices", label: "APPAREILS" },
    { id: "events", label: "ÉVÉNEMENTS" },
    { id: "journal", label: "JOURNAL" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <p className="label-tech mb-2">◈ RÉSEAU DE DIFFUSION</p>
        <h1 className="font-display text-[24px] md:text-[28px]" style={{ color: "var(--text-primary)" }}>TRAÇAGE PAR DOCUMENT</h1>
        <p className="font-body text-[13px] mt-1" style={{ color: "var(--text-secondary)" }}>
          Sélectionnez un document pour visualiser son schéma de traçage en temps réel.
        </p>
      </div>

      {/* File selector */}
      <div className="rv-card">
        <div className="p-4" style={{ borderBottom: "1px solid var(--rv-border)" }}>
          <span className="label-tech">◈ VOS DOCUMENTS PROTÉGÉS — {filesWithTracking.length} FICHIER{filesWithTracking.length > 1 ? "S" : ""}</span>
        </div>
        {loading ? (
          <div className="p-8 text-center font-display text-[12px] uppercase tracking-[0.15em] animate-blink" style={{ color: "var(--text-muted)" }}>◈ CHARGEMENT...</div>
        ) : filesWithTracking.length === 0 ? (
          <div className="p-8 text-center">
            <FileText size={28} style={{ color: "var(--text-muted)", margin: "0 auto 12px" }} />
            <p className="font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>Aucun document protégé. Protégez un fichier depuis la page Fichiers.</p>
          </div>
        ) : (
          <div className="divide-y" style={{ borderColor: "var(--rv-border)" }}>
            {filesWithTracking.map((f) => {
              const isSelected = f.id === selectedFileId;
              return (
                <button
                  key={f.id}
                  onClick={() => setSelectedFileId(f.id)}
                  className="w-full flex items-center gap-3 px-4 py-3.5 text-left transition-colors"
                  style={{ background: isSelected ? "var(--gold-subtle)" : "transparent", borderLeft: isSelected ? "3px solid var(--gold)" : "3px solid transparent" }}
                >
                  <div className="flex items-center justify-center flex-shrink-0" style={{ width: 32, height: 32, background: isSelected ? "var(--gold-subtle)" : "var(--bg-elevated)", border: "1px solid var(--rv-border)", borderRadius: 3, color: "var(--gold-dark)" }}>
                    <FileText size={16} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-body text-[13px] truncate" style={{ color: "var(--text-primary)" }}>{f.name}</div>
                    <div className="flex items-center gap-2 mt-0.5 font-display text-[10px] uppercase tracking-[0.08em] flex-wrap" style={{ color: "var(--text-muted)" }}>
                      <span>{f.linkCount} destinataire{f.linkCount > 1 ? "s" : ""}</span>
                      <span>·</span>
                      <span>{f.eventCount} événement{f.eventCount > 1 ? "s" : ""}</span>
                      {f.activeReaders > 0 && (
                        <>
                          <span>·</span>
                          <span style={{ color: "var(--emerald)" }} className="inline-flex items-center gap-1">
                            <span className="animate-dot-pulse" style={{ width: 6, height: 6, borderRadius: 3, background: "var(--emerald)", display: "inline-block" }} />
                            {f.activeReaders} actif{f.activeReaders > 1 ? "s" : ""}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  <ChevronRight size={16} style={{ color: isSelected ? "var(--gold-dark)" : "var(--text-muted)", flexShrink: 0 }} />
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Selected file view */}
      {selectedFile && !loading && (
        <>
          {/* Trace diagram for this file */}
          <TraceDiagram events={fileEvents} links={fileLinks} ownerName={me?.full_name || me?.email || "VOUS"} fileName={selectedFile.name} />

          {/* Per-file stats */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
            <Stat label="ÉVÉNEMENTS" value={fileEvents.length} icon={<Activity size={16} />} />
            <Stat label="PAYS" value={byCountry.length} icon={<Globe size={16} />} />
            <Stat label="VILLES" value={new Set(fileEvents.map((e) => e.city).filter(Boolean)).size} icon={<MapPin size={16} />} />
            <Stat label="DESTINATAIRES" value={fileLinks.length} icon={<Users size={16} />} />
          </div>

          {/* Tabs */}
          <div className="flex gap-1 flex-wrap">
            {tabs.map((t) => (
              <button key={t.id} onClick={() => setActiveTab(t.id)}
                className="px-3 md:px-4 py-2 font-display text-[11px] uppercase tracking-[0.1em] transition-colors"
                style={{ background: activeTab === t.id ? "var(--text-primary)" : "transparent", color: activeTab === t.id ? "var(--bg-base)" : "var(--text-secondary)", border: "1px solid var(--rv-border)", borderRadius: 3 }}>
                {t.label}
              </button>
            ))}
          </div>

          {/* Tab content */}
          {activeTab === "geo" && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rv-card">
                <div className="p-4" style={{ borderBottom: "1px solid var(--rv-border)" }}>
                  <span className="label-tech">◈ DISTRIBUTION PAR PAYS</span>
                </div>
                {byCountry.length === 0 ? (
                  <div className="p-8 text-center font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>Aucun accès enregistré.</div>
                ) : (
                  <ul className="p-4 space-y-3">
                    {byCountry.slice(0, 12).map(([country, count]) => (
                      <li key={country}>
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-display text-[12px]" style={{ color: "var(--text-primary)" }}>{country}</span>
                          <span className="label-tech">{count} accès</span>
                        </div>
                        <div style={{ height: 4, background: "var(--bg-elevated)", borderRadius: 2, overflow: "hidden" }}>
                          <div style={{ width: `${(count / maxCountry) * 100}%`, height: "100%", background: "var(--gold)", borderRadius: 2 }} />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="rv-card">
                <div className="p-4" style={{ borderBottom: "1px solid var(--rv-border)" }}>
                  <span className="label-tech">◈ TOP 10 VILLES</span>
                </div>
                {byCity.length === 0 ? (
                  <div className="p-8 text-center font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>Aucune ville enregistrée.</div>
                ) : (
                  <ul className="p-4 space-y-3">
                    {byCity.map(([city, count]) => (
                      <li key={city}>
                        <div className="flex items-center justify-between mb-1">
                          <span className="inline-flex items-center gap-1.5 font-display text-[12px]" style={{ color: "var(--text-primary)" }}>
                            <MapPin size={10} style={{ color: "var(--gold-dark)" }} /> {city}
                          </span>
                          <span className="label-tech">{count}</span>
                        </div>
                        <div style={{ height: 4, background: "var(--bg-elevated)", borderRadius: 2, overflow: "hidden" }}>
                          <div style={{ width: `${(count / maxCity) * 100}%`, height: "100%", background: "var(--gold-dim)", borderRadius: 2 }} />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {activeTab === "devices" && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rv-card">
                <div className="p-4" style={{ borderBottom: "1px solid var(--rv-border)" }}>
                  <span className="label-tech">◈ TYPE D'APPAREIL</span>
                </div>
                <ul className="p-4 space-y-3">
                  {byDevice.map(([type, count]) => {
                    const labels = { desktop: "Ordinateur / laptop", mobile: "Téléphone mobile", tablet: "Tablette" };
                    const icons = { mobile: <Smartphone size={14} />, tablet: <Tablet size={14} />, desktop: <Monitor size={14} /> };
                    return (
                      <li key={type}>
                        <div className="flex items-center gap-2 justify-between mb-1">
                          <span className="inline-flex items-center gap-2 font-display text-[12px]" style={{ color: "var(--text-primary)" }}>
                            <span style={{ color: "var(--gold-dark)" }}>{icons[type] || <Monitor size={14} />}</span>
                            {labels[type] || type}
                          </span>
                          <span className="label-tech">{count}</span>
                        </div>
                        <div style={{ height: 4, background: "var(--bg-elevated)", borderRadius: 2, overflow: "hidden" }}>
                          <div style={{ width: `${(count / (fileEvents.length || 1)) * 100}%`, height: "100%", background: "var(--gold)", borderRadius: 2 }} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
              <div className="rv-card">
                <div className="p-4" style={{ borderBottom: "1px solid var(--rv-border)" }}>
                  <span className="label-tech">◈ MARQUES D'APPAREILS</span>
                </div>
                {byBrand.length === 0 ? (
                  <div className="p-8 text-center font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>Données de marque non disponibles.</div>
                ) : (
                  <ul className="p-4 space-y-3">
                    {byBrand.map(([brand, count]) => (
                      <li key={brand}>
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-display text-[12px]" style={{ color: "var(--text-primary)" }}>{brand}</span>
                          <span className="label-tech">{count}</span>
                        </div>
                        <div style={{ height: 4, background: "var(--bg-elevated)", borderRadius: 2, overflow: "hidden" }}>
                          <div style={{ width: `${(count / maxBrand) * 100}%`, height: "100%", background: "var(--emerald)", borderRadius: 2 }} />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {activeTab === "events" && (
            <div className="rv-card">
              <div className="p-4" style={{ borderBottom: "1px solid var(--rv-border)" }}>
                <span className="label-tech">◈ DISTRIBUTION PAR TYPE D'ÉVÉNEMENT</span>
              </div>
              {byEventType.length === 0 ? (
                <div className="p-8 text-center font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>Aucun événement enregistré.</div>
              ) : (
                <ul className="p-4 space-y-4">
                  {byEventType.map(([type, count]) => {
                    const isBlocked = type.includes("attempt") || type.includes("devtools") || type === "code_invalid" || type === "unauthorized_attempt" || type === "geo_violation";
                    return (
                      <li key={type}>
                        <div className="flex items-center justify-between mb-1">
                          <span className="inline-flex items-center gap-2 font-display text-[12px]" style={{ color: "var(--text-primary)" }}>
                            <span style={{ width: 6, height: 6, borderRadius: 3, background: isBlocked ? "var(--crimson)" : "var(--emerald)", flexShrink: 0, display: "inline-block" }} />
                            {eventLabel(type)}
                          </span>
                          <div className="flex items-center gap-3">
                            <span className="label-tech px-2 py-0.5" style={{ background: isBlocked ? "var(--crimson-bg)" : "var(--bg-elevated)", color: isBlocked ? "var(--crimson)" : "var(--text-muted)", borderRadius: 2 }}>
                              {isBlocked ? "BLOQUÉ" : "NORMAL"}
                            </span>
                            <span className="label-tech">{count}</span>
                          </div>
                        </div>
                        <div style={{ height: 4, background: "var(--bg-elevated)", borderRadius: 2, overflow: "hidden" }}>
                          <div style={{ width: `${(count / maxEvent) * 100}%`, height: "100%", background: isBlocked ? "var(--crimson)" : "var(--gold)", borderRadius: 2 }} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          {activeTab === "journal" && (
            <div className="rv-card">
              <div className="p-4 flex items-center justify-between" style={{ borderBottom: "1px solid var(--rv-border)" }}>
                <span className="label-tech">◈ JOURNAL DES ACCÈS RÉCENTS (20 DERNIERS)</span>
                <span className="label-tech" style={{ color: "var(--text-muted)" }}>{fileEvents.length} TOTAL</span>
              </div>
              {recentEvents.length === 0 ? (
                <div className="p-8 text-center font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>Aucun accès enregistré.</div>
              ) : (
                <ul>
                  {recentEvents.map((e) => {
                    const fp = e.device_fp || {};
                    const brand = fp.brand || "", model = fp.model || "", os = fp.os || "", browser = fp.browser || "";
                    const deviceType = fp.deviceType || "desktop";
                    const isBlocked = e.action_blocked;
                    const deviceIcons = { mobile: <Smartphone size={11} />, tablet: <Tablet size={11} />, desktop: <Monitor size={11} /> };
                    return (
                      <li key={e.id} className="p-4" style={{ borderBottom: "1px solid var(--rv-border)", borderLeft: `3px solid ${isBlocked ? "var(--crimson)" : "var(--emerald)"}` }}>
                        <div className="flex items-start gap-3 flex-wrap">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1.5">
                              <span className="label-tech px-2 py-0.5" style={{ background: isBlocked ? "var(--crimson-bg)" : "var(--bg-elevated)", color: isBlocked ? "var(--crimson)" : "var(--text-secondary)", borderRadius: 2, fontSize: 9 }}>
                                {eventLabel(e.event_type)}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 flex-wrap mb-1">
                              <span style={{ color: "var(--gold-dark)" }}>{deviceIcons[deviceType] || deviceIcons.desktop}</span>
                              {brand && <span className="font-display text-[11px] uppercase tracking-[0.08em]" style={{ color: "var(--text-primary)" }}>{brand}{model ? ` ${model}` : ""}</span>}
                              {os && <span className="font-display text-[10px]" style={{ color: "var(--text-secondary)" }}>· {os}</span>}
                              {browser && <span className="font-display text-[10px]" style={{ color: "var(--text-muted)" }}>· {browser}</span>}
                            </div>
                            <div className="flex items-center gap-3 flex-wrap">
                              {(e.city || e.country) && (
                                <span className="inline-flex items-center gap-1 font-display text-[10px] uppercase tracking-[0.08em]" style={{ color: "var(--text-muted)" }}>
                                  <MapPin size={9} /> {[e.city, frenchCountry(e.country)].filter(Boolean).join(", ")}
                                </span>
                              )}
                              {e.ip_address && <span className="font-mono text-[10px]" style={{ color: "var(--text-muted)" }}>IP : {e.ip_address}</span>}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 font-display text-[10px] uppercase tracking-[0.1em] w-full md:w-auto" style={{ color: "var(--text-muted)" }}>
                            <Clock size={10} /> {new Date(e.created_date).toLocaleString("fr-FR")}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function Stat({ label, value, icon }) {
  return (
    <div className="rv-card p-4 md:p-5">
      <div className="flex items-center justify-between mb-2">
        <span className="label-tech" style={{ color: "var(--text-muted)" }}>{label}</span>
        <span style={{ color: "var(--text-secondary)" }}>{icon}</span>
      </div>
      <div className="font-display text-[22px] md:text-[28px]" style={{ color: "var(--text-primary)" }}>{value}</div>
    </div>
  );
}