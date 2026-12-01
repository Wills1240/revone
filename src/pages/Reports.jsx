import { db, getMeta } from '@/api/client';

import { useCallback, useEffect, useState } from "react";
import { FileText, Download, Shield, Loader2, ShieldCheck, ShieldAlert, Activity, Link2, Copy } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/lib/AuthContext";
import { useLiveRefresh } from "@/lib/realtime";
import { PageSkeleton, ErrorState, EmptyState, Skeleton } from "@/components/revone/PageState";
import { formatDateTime, formatBytes } from "@/lib/format";

// Rapports de preuve : pour un document, vérification serveur de chaque chaîne de journal, puis émission d'un
// rapport PDF certifié (empreinte du contenu, intégrité, ancrage externe, journal complet).
export default function Reports() {
  const { user } = useAuth();
  const [files, setFiles] = useState(null);
  const [stats, setStats] = useState(null);
  const [error, setError] = useState(null);
  const [selected, setSelected] = useState("");
  const [detail, setDetail] = useState(null); // { links, events, verifications }
  const [detailLoading, setDetailLoading] = useState(false);
  const [generating, setGenerating] = useState(false);

  const load = useCallback(async () => {
    try {
      const [f, links, events] = await Promise.all([
        db.entities.TrackedFile.list("-created_date", 1000),
        db.entities.ProtectedLink.count({ is_revoked: false }),
        db.entities.TrackingEvent.count({}),
      ]);
      setFiles(f); setStats({ files: f.length, links, events }); setError(null);
    } catch (e) { setError(e); }
  }, []);
  useEffect(() => { load(); }, [load]);
  useLiveRefresh(load, ["TrackedFile", "ProtectedLink", "TrackingEvent"]);

  // Vérification du document choisi (recalcul serveur de chaque chaîne)
  const inspect = useCallback(async (fileId) => {
    if (!fileId) { setDetail(null); return; }
    setDetailLoading(true);
    try {
      const [links, events] = await Promise.all([
        db.entities.ProtectedLink.filter({ file_id: fileId }, { sort: "created_date", limit: 500 }),
        db.entities.TrackingEvent.filter({ file_id: fileId }, { sort: "created_date", limit: 5000 }),
      ]);
      const verifications = await Promise.all(links.map((l) => db.links.verify(l.id).catch((e) => ({ ok: false, reason: e.message, count: 0 }))));
      setDetail({ links, events, verifications });
    } catch (e) {
      toast.error(e.message || "Vérification impossible");
      setDetail(null);
    }
    setDetailLoading(false);
  }, []);
  useEffect(() => { inspect(selected); }, [selected, inspect]);

  async function generate() {
    const file = files.find((f) => f.id === selected);
    if (!file || !detail) return;
    setGenerating(true);
    try {
      const [{ buildTraceReport }, meta] = await Promise.all([import("@/lib/reportPdf"), getMeta().catch(() => ({}))]);
      const bytes = await buildTraceReport({ file, ...detail, author: user?.full_name ? `${user.full_name} (${user.email})` : user?.email, appVersion: meta.version });
      const blob = new Blob([bytes], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      const a = Object.assign(document.createElement("a"), { href: url, download: `REVONE-rapport-${file.display_name.replace(/[^\p{L}\p{N}._-]+/gu, "-").slice(0, 80)}.pdf` });
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      toast.success("Rapport PDF généré");
    } catch (e) {
      console.error(e);
      toast.error("Le rapport n'a pas pu être généré. Réessayez.");
    }
    setGenerating(false);
  }

  if (error && !files) return <ErrorState error={error} onRetry={load} />;
  if (!files) return <PageSkeleton stats={3} rows={3} />;

  const file = files.find((f) => f.id === selected);
  const allOk = detail?.verifications.every((v) => v.ok);
  return (
    <div className="space-y-6">
      <div>
        <p className="label-tech mb-2">◈ DOCUMENTS CERTIFIÉS</p>
        <h1 className="font-display text-[24px] md:text-[28px]" style={{ color: "var(--text-primary)" }}>RAPPORTS DE PREUVE</h1>
        <p className="font-body text-[13px] mt-2 max-w-2xl" style={{ color: "var(--text-secondary)" }}>
          Pour un document, REVONE recalcule l'intégrité de chaque journal de consultation, puis émet un rapport PDF opposable : empreinte du contenu, chaîne vérifiée, ancrage externe et liste complète des événements.
        </p>
      </div>

      <div className="grid grid-cols-3 gap-3 md:gap-4">
        <Stat label="DOCUMENTS" value={stats?.files ?? 0} icon={FileText} />
        <Stat label="LIENS ACTIFS" value={stats?.links ?? 0} icon={Link2} />
        <Stat label="ÉVÉNEMENTS JOURNALISÉS" value={stats?.events ?? 0} icon={Activity} />
      </div>

      {files.length === 0 ? (
        <EmptyState icon={FileText} title="AUCUN DOCUMENT" text="Importez et protégez un document : son rapport de preuve sera disponible ici." action={<a href="/files?action=upload" className="btn-primary inline-flex"><span>IMPORTER UN FICHIER</span></a>} />
      ) : (
        <div className="rv-card p-4 md:p-6">
          <h2 className="font-display text-[14px] mb-1" style={{ color: "var(--text-primary)" }}>ÉMETTRE UN RAPPORT</h2>
          <p className="font-body text-[12px] mb-4" style={{ color: "var(--text-secondary)" }}>Choisissez le document : la vérification démarre immédiatement.</p>
          <div className="flex gap-3 flex-wrap items-end">
            <div className="flex-1 min-w-[220px]">
              <label htmlFor="rep-file" className="label-tech block mb-1">DOCUMENT</label>
              <select id="rep-file" value={selected} onChange={(e) => setSelected(e.target.value)} className="rv-input">
                <option value="">Choisir un document</option>
                {files.map((f) => <option key={f.id} value={f.id}>{f.display_name}</option>)}
              </select>
            </div>
            <button disabled={!detail || generating || detailLoading} onClick={generate} className="btn-primary inline-flex items-center gap-2">
              <span className="inline-flex items-center gap-2">{generating ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Download size={14} aria-hidden />} GÉNÉRER LE PDF</span>
            </button>
          </div>

          {selected && (
            <div className="mt-6" aria-live="polite">
              {detailLoading || !detail ? (
                <div className="space-y-3" aria-busy="true"><Skeleton className="h-16 w-full" /><Skeleton className="h-24 w-full" /></div>
              ) : (
                <>
                  <div className="p-4 flex items-start gap-3" style={{ background: allOk ? "var(--emerald-bg)" : "var(--crimson-bg)", border: `1px solid ${allOk ? "var(--emerald)" : "var(--crimson)"}`, borderRadius: 4 }}>
                    {allOk ? <ShieldCheck size={20} style={{ color: "var(--emerald)" }} aria-hidden /> : <ShieldAlert size={20} style={{ color: "var(--crimson)" }} aria-hidden />}
                    <div>
                      <div className="font-display text-[12px] uppercase tracking-[0.1em]" style={{ color: allOk ? "var(--emerald)" : "var(--crimson)" }}>
                        {detail.links.length === 0 ? "AUCUN LIEN PROTÉGÉ" : allOk ? "JOURNAUX INTÈGRES" : "ALTÉRATION DÉTECTÉE"}
                      </div>
                      <p className="font-body text-[13px] mt-1" style={{ color: "var(--text-secondary)" }}>
                        {detail.links.length} lien{detail.links.length > 1 ? "s" : ""} protégé{detail.links.length > 1 ? "s" : ""}, {detail.events.length} événement{detail.events.length > 1 ? "s" : ""}. {file?.size_bytes ? `Taille : ${formatBytes(file.size_bytes)}.` : ""}
                      </p>
                      {file?.content_sha256 && <HashLine label="Empreinte SHA-256 du contenu" value={file.content_sha256} />}
                    </div>
                  </div>
                  {detail.links.length > 0 && (
                    <ul className="mt-4 space-y-2">
                      {detail.links.map((l, i) => {
                        const v = detail.verifications[i];
                        return (
                          <li key={l.id} className="p-3 flex items-start gap-3 flex-wrap" style={{ background: "var(--bg-input)", border: "1px solid var(--rv-border)", borderRadius: 3 }}>
                            <Shield size={16} style={{ color: v.ok ? "var(--emerald)" : "var(--crimson)", marginTop: 2 }} aria-hidden />
                            <div className="flex-1 min-w-0">
                              <div className="font-body text-[13px] truncate" style={{ color: "var(--text-primary)" }}>{l.config?.recipient_email || "Tout détenteur du lien et du code"}</div>
                              <div className="font-body text-[12px]" style={{ color: "var(--text-muted)" }}>
                                Créé le {formatDateTime(l.created_date)}, {l.view_count || 0} consultation{(l.view_count || 0) > 1 ? "s" : ""}{l.is_revoked ? ", révoqué" : ""}
                              </div>
                              <div className="font-body text-[12px] mt-1" style={{ color: v.ok ? "var(--emerald)" : "var(--crimson)" }}>
                                {v.ok ? `Journal intègre : ${v.count} événement${v.count > 1 ? "s" : ""} vérifié${v.count > 1 ? "s" : ""}${v.anchored ? `, ancré hors serveur (n° ${v.anchored.anchor_id})` : ""}.` : `Journal altéré${v.broken_at ? ` à l'événement ${v.broken_at}` : ""} : ${v.reason}`}
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function HashLine({ label, value }) {
  return (
    <div className="mt-2 flex items-center gap-2 flex-wrap">
      <span className="font-body text-[12px]" style={{ color: "var(--text-muted)" }}>{label} :</span>
      <code className="text-[12px] px-1.5 py-0.5" style={{ fontFamily: "ui-monospace, Consolas, monospace", background: "var(--bg-input)", border: "1px solid var(--rv-border)", borderRadius: 3, color: "var(--text-primary)" }}>{value.slice(0, 16)}</code>
      <button type="button" className="rv-iconbtn" style={{ width: 28, height: 28 }} aria-label="Copier l'empreinte complète" onClick={() => { navigator.clipboard?.writeText(value); toast.success("Empreinte copiée"); }}>
        <Copy size={13} aria-hidden />
      </button>
    </div>
  );
}

function Stat({ label, value, icon: Icon }) {
  return (
    <div className="rv-card p-3 md:p-5">
      <div className="flex items-center justify-between mb-2"><span className="label-tech">{label}</span><Icon size={16} style={{ color: "var(--text-secondary)" }} aria-hidden /></div>
      <div className="font-display text-[22px] md:text-[28px] tabular-nums" style={{ color: "var(--text-primary)" }}>{value}</div>
    </div>
  );
}
