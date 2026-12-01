import { db } from '@/api/client';
import { isIncident } from '@/lib/alertTypes';

import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

import { Plus, FileText, AlertTriangle, Activity, Network, Shield, MapPin, Clock, User, Mail } from "lucide-react";
import { useCollaboratorFiles } from "@/hooks/useCollaboratorFiles";

function timeAgo(iso) {
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}min`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}j`;
}

function eventLabel(t) {
  const m = {
    view: "Consultation",
    print_attempt: "Impression bloquée",
    copy_attempt: "Copie bloquée",
    download_attempt: "Téléchargement bloqué",
    screenshot_attempt: "Capture détectée",
    access_denied_email: "Accès refusé (email)",
    focus_lost: "Perte de focus",
    devtools_open: "Outils dév. ouverts",
    code_invalid: "Code incorrect saisi",
    unauthorized_attempt: "Personne non reconnue",
    geo_violation: "Accès hors zone autorisée",
    download_authorized: "Téléchargement autorisé",
    print_authorized: "Impression autorisée",
    screenshot_authorized: "Capture autorisée",
    visibility_hidden: "Page masquée",
  };
  return m[t] ?? t;
}

function sevColor(s) {
  if (s === "critical") return "var(--crimson)";
  if (s === "warning") return "var(--amber)";
  return "var(--gold)";
}

export default function Dashboard() {
  const [counts, setCounts] = useState({ files: 0, events: 0, incidents: 0, recipients: 0 });
  const [recentFiles, setRecentFiles] = useState([]);
  const [critical, setCritical] = useState([]);
  const [events, setEvents] = useState([]);
  const [links, setLinks] = useState([]);
  const { allFileIds, collaboratedFileIds } = useCollaboratorFiles();
  const allFileIdsRef = useRef(allFileIds);
  const collaboratedFileIdsRef = useRef(collaboratedFileIds);
  useEffect(() => { allFileIdsRef.current = allFileIds; collaboratedFileIdsRef.current = collaboratedFileIds; }, [allFileIds, collaboratedFileIds]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const me = await db.auth.me();
        const results = await Promise.allSettled([
          db.entities.TrackedFile.list("-created_date", 500),
          db.entities.TrackingEvent.list("-created_date", 30),
          db.entities.Alert.list("-created_date", 200),
          db.entities.ProtectedLink.filter({ file_id: { $in: allFileIdsRef.current || [] } }, { sort: "-created_date", limit: 500 }),
        ]);
        const files = results[0].status === 'fulfilled' ? results[0].value : [];
        const evts = results[1].status === 'fulfilled' ? results[1].value : [];
        const alerts = results[2].status === 'fulfilled' ? results[2].value : [];
        const lRes = results[3].status === 'fulfilled' ? results[3].value : null;
        const allLinks = lRes ? (Array.isArray(lRes) ? lRes : lRes.items || []) : [];

        if (cancelled) return;

        // Filter to only show files/events/alerts/links related to owned or collaborated files
        const userFileIds = new Set(allFileIdsRef.current);
        const ownedLinks = allLinks.filter((l) =>
          l.created_by_id === me.id || userFileIds.has(l.file_id)
        );
        const userEvents = evts.filter((e) =>
          userFileIds.has(e.file_id) || e.owner_id === me.id
        );
        const userAlerts = alerts.filter(isIncident).filter((a) =>
          a.owner_id === me.id || (a.file_id && (userFileIds.has(a.file_id) || collaboratedFileIdsRef.current.includes(a.file_id)))
        );
        const userFiles = files.filter((f) => userFileIds.has(f.id));

        const recipients = new Set();
        ownedLinks.forEach((l) => {
          const cfg = l.config || {};
          const name = cfg.recipient_name || [cfg.recipient_first_name, cfg.recipient_last_name].filter(Boolean).join(" ");
          if (cfg.recipient_email) recipients.add(name ? `${name} (${cfg.recipient_email})` : cfg.recipient_email);
        });
        setCounts({ files: userFiles.length, events: userEvents.length, incidents: userAlerts.filter(a => !a.is_read).length, recipients: recipients.size });
        setRecentFiles(userFiles.slice(0, 5));
        setCritical(userAlerts.filter(a => a.severity === "warning" || a.severity === "critical").slice(0, 5));
        setEvents(userEvents);
        setLinks(ownedLinks);
      } catch (err) {
        console.error('Dashboard load error:', err);
      }
    }
    load();
    const interval = setInterval(load, 20000);
    return () => { cancelled = true; clearInterval(interval); };
  }, [allFileIds.length > 0]);

  // Associe chaque événement au nom du lecteur via le lien
  function getReaderInfo(event) {
    if (!event.link_id) return null;
    const link = links.find((l) => l.id === event.link_id);
    if (!link?.config) return null;
    const cfg = link.config;
    const name = cfg.recipient_name || [cfg.recipient_first_name, cfg.recipient_last_name].filter(Boolean).join(" ");
    return { name, email: cfg.recipient_email || "" };
  }

  const geoPoints = events.filter((e) => e.country).slice(0, 8);

  return (
    <div className="space-y-6">
      <div>
        <p className="label-tech mb-2">◈ SALLE DE CONTRÔLE — TEMPS RÉEL</p>
        <div className="flex items-center justify-between gap-3">
          <h1 className="font-display text-[20px] md:text-[28px]" style={{ color: "var(--text-primary)" }}>VUE D'ENSEMBLE</h1>
          <Link to="/files" className="btn-primary inline-flex items-center gap-2 flex-shrink-0" style={{ padding: "10px 14px" }}>
            <Plus size={14} style={{ position: "relative", zIndex: 1 }} /><span className="hidden sm:inline">INITIER</span><span className="sm:hidden">PROTÉGER</span>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Kpi icon={<FileText size={14} />} label="FICHIERS TRACÉS" value={counts.files} sub="cumul" />
        <Kpi icon={<Activity size={14} />} label="ÉVÉNEMENTS" value={counts.events} sub="cumul total" />
        <Kpi icon={<AlertTriangle size={14} />} label="INCIDENTS" value={counts.incidents} sub="non lus" critical={counts.incidents > 0} />
        <Kpi icon={<Network size={14} />} label="DESTINATAIRES" value={counts.recipients} sub="uniques" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-4 rv-card p-4 md:p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="label-tech">◈ INCIDENTS CRITIQUES</div>
            <Link to="/alerts" className="font-display text-[10px] uppercase tracking-[0.15em]" style={{ color: "var(--gold-dark)" }}>VOIR TOUT →</Link>
          </div>
          {critical.length === 0 ? <Empty title="AUCUN INCIDENT" text="Aucune activité suspecte détectée." /> : (
            <ul className="space-y-3">
              {critical.map((a) => (
                <li key={a.id} className="p-3" style={{ background: "var(--bg-base)", borderLeft: `3px solid ${sevColor(a.severity)}`, borderRadius: 3 }}>
                  <div className="font-body text-[13px]" style={{ color: "var(--text-primary)" }}>{a.title}</div>
                  {a.message && <div className="mt-1 font-body text-[11px]" style={{ color: "var(--text-secondary)" }}>{a.message}</div>}
                  <div className="mt-1 font-display text-[10px] uppercase tracking-[0.15em]" style={{ color: "var(--text-muted)" }}>{timeAgo(a.created_date)}</div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="lg:col-span-5 rv-card p-4 md:p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="label-tech">◈ FICHIERS RÉCENTS</div>
            <Link to="/files" className="font-display text-[10px] uppercase tracking-[0.15em]" style={{ color: "var(--gold-dark)" }}>GÉRER →</Link>
          </div>
          {recentFiles.length === 0 ? <Empty title="AUCUN FICHIER" text="Importez votre premier document protégé." /> : (
            <ul className="divide-y" style={{ borderColor: "var(--rv-border)" }}>
              {recentFiles.map((f) => (
                <li key={f.id} className="py-3 flex items-center gap-3">
                  <FileText size={16} style={{ color: "var(--gold-dark)" }} />
                  <div className="flex-1 min-w-0">
                    <div className="font-body text-[13px] truncate" style={{ color: "var(--text-primary)" }}>{f.display_name}</div>
                    <div className="font-display text-[10px] uppercase tracking-[0.1em]" style={{ color: "var(--text-muted)" }}>
                      {timeAgo(f.created_date)} · RISQUE {(f.risk_level || "low").toUpperCase()}
                    </div>
                  </div>
                  <Link to="/files" className="btn-secondary" style={{ padding: "6px 10px" }}><Shield size={11} /></Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="lg:col-span-3 rv-card p-4 md:p-6">
          <div className="label-tech mb-4">◈ CARTE GÉO TEMPS RÉEL</div>
          {geoPoints.length === 0 ? <Empty title="AUCUN POINT" text="En attente d'événement géolocalisé." /> : (
            <ul className="space-y-2">
              {geoPoints.map((e) => (
                <li key={e.id} className="flex items-center gap-2 font-body text-[12px]" style={{ color: "var(--text-primary)" }}>
                  <MapPin size={12} style={{ color: e.action_blocked ? "var(--crimson)" : "var(--emerald)" }} />
                  <span className="truncate">{e.city ? `${e.city}, ` : ""}{e.country}</span>
                  <span className="ml-auto font-display text-[10px] uppercase tracking-[0.1em]" style={{ color: "var(--text-muted)" }}>{timeAgo(e.created_date)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Journal d'activité avec identification du lecteur */}
      <div className="rv-card p-4 md:p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="label-tech">◈ JOURNAL D'ACTIVITÉ — TEMPS RÉEL</div>
          <div className="font-display text-[10px] uppercase tracking-[0.15em] animate-blink" style={{ color: "var(--emerald)" }}>● EN DIRECT</div>
        </div>
        {events.length === 0 ? <Empty title="JOURNAL VIDE" text="Les événements de vos fichiers protégés s'afficheront ici en temps réel." /> : (
          <ul className="divide-y" style={{ borderColor: "var(--rv-border)" }}>
            {events.map((e) => {
              const reader = getReaderInfo(e);
              return (
                <li key={e.id} className="py-3 md:py-2.5">
                  <div className="flex items-center gap-3 font-body text-[12px]">
                    <span style={{ width: 8, height: 8, borderRadius: 4, background: e.action_blocked ? "var(--crimson)" : "var(--emerald)", flexShrink: 0 }} />
                    <span className="font-display text-[11px] uppercase tracking-[0.1em]" style={{ color: "var(--text-primary)" }}>{eventLabel(e.event_type)}</span>
                    <span className="md:ml-auto font-display text-[10px] uppercase tracking-[0.1em]" style={{ color: "var(--text-muted)" }}>
                      <Clock size={10} className="inline mr-1" />{timeAgo(e.created_date)}
                    </span>
                  </div>
                  <div className="mt-1.5 pl-5 flex items-center gap-3 flex-wrap font-body text-[11px]">
                    {reader?.name && (
                      <span className="inline-flex items-center gap-1 font-display text-[10px] uppercase tracking-[0.08em]" style={{ color: "var(--gold-dark)" }}>
                        <User size={10} /> {reader.name}
                      </span>
                    )}
                    {reader?.email && (
                      <span style={{ color: "var(--text-secondary)" }}>{reader.email}</span>
                    )}
                    {(e.city || e.country) && (
                      <span className="inline-flex items-center gap-1" style={{ color: "var(--text-muted)" }}>
                        <MapPin size={10} /> {[e.city, e.country].filter(Boolean).join(", ")}
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

function Kpi({ icon, label, value, sub, critical }) {
  return (
    <div className="rv-card p-4 md:p-5 animate-slide-up" style={{ borderLeft: `4px solid ${critical && value > 0 ? "var(--crimson)" : "var(--gold)"}` }}>
      <div className="flex items-center gap-2 label-tech mb-3">{icon} {label}</div>
      <div className="font-display text-[22px] md:text-[42px] leading-none" style={{ color: "var(--text-primary)" }}>{value}</div>
      <div className="mt-2 font-body text-[12px]" style={{ color: critical && value > 0 ? "var(--crimson)" : "var(--emerald)" }}>{sub}</div>
    </div>
  );
}

function Empty({ title, text }) {
  return (
    <div className="py-6 text-center">
      <div className="font-display text-[11px] uppercase tracking-[0.2em] mb-1" style={{ color: "var(--text-muted)" }}>── {title} ──</div>
      <p className="font-body text-[12px]" style={{ color: "var(--text-secondary)" }}>{text}</p>
    </div>
  );
}