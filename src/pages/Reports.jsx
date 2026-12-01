import { db } from '@/api/client';

import { useEffect, useRef, useState } from "react";

import { FileText, Download, Shield, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useCollaboratorFiles } from "@/hooks/useCollaboratorFiles";

export default function Reports() {
  const [files, setFiles] = useState([]);
  const [links, setLinks] = useState([]);
  const [events, setEvents] = useState([]);
  const [selectedFile, setSelectedFile] = useState("");
  const [generating, setGenerating] = useState(false);
  const { me, allFileIds } = useCollaboratorFiles();
  const meRef = useRef(me);
  const allFileIdsRef = useRef(allFileIds);
  useEffect(() => { meRef.current = me; allFileIdsRef.current = allFileIds; }, [me, allFileIds]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const results = await Promise.allSettled([
          db.entities.TrackedFile.list("-created_date"),
          db.entities.ProtectedLink.filter({ file_id: { $in: allFileIdsRef.current || [] } }, { sort: "-created_date", limit: 500 }),
          db.entities.TrackingEvent.list("-created_date", 500),
        ]);
        if (cancelled) return;
        const allFiles = results[0].status === 'fulfilled' ? results[0].value : [];
        const lRes = results[1].status === 'fulfilled' ? results[1].value : null;
        const allLinks = lRes ? (Array.isArray(lRes) ? lRes : lRes.items || []) : [];
        const allEvents = results[2].status === 'fulfilled' ? results[2].value : [];

        // Filter to only show owned or collaborated files
        const fileIdSet = new Set(allFileIdsRef.current);
        const userId = meRef.current?.id;
        setFiles(allFiles.filter((f) => fileIdSet.has(f.id)));
        setLinks(allLinks.filter((l) => fileIdSet.has(l.file_id) || (userId && l.created_by_id === userId)));
        setEvents(allEvents.filter((e) => fileIdSet.has(e.file_id) || (userId && e.owner_id === userId)));
      } catch (err) {
        console.error('Reports load error:', err);
      }
    }
    load();
    const interval = setInterval(load, 20000);
    return () => { cancelled = true; clearInterval(interval); };
  }, [allFileIds.length > 0]);

  async function generate(fileId) {
    const file = files.find((f) => f.id === fileId);
    if (!file) return;
    setGenerating(true);
    const fileLinks = links.filter((l) => l.file_id === fileId);
    const report = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>RevOne — Rapport ${file.display_name}</title>
<style>body{font-family:Georgia,serif;max-width:800px;margin:40px auto;padding:0 24px;color:#1a1a1a;background:#f7f7f5}h1{font-size:26px;border-bottom:2px solid #c9a84c;padding-bottom:8px}h2{font-size:16px;text-transform:uppercase;letter-spacing:.08em;margin-top:32px;color:#5a5a5a}.meta{font-family:monospace;font-size:11px;color:#777;background:#fff;padding:12px;border-left:3px solid #c9a84c}</style></head><body>
<h1>◈ RAPPORT DE TRAÇABILITÉ REVONE</h1>
<div class="meta">Fichier : <b>${file.display_name}</b><br/>Émis le : ${new Date().toLocaleString("fr-FR")}</div>
<h2>Liens de protection (${fileLinks.length})</h2>
<p>${fileLinks.map(l => `Token: ${l.access_token.slice(0,8)}... — ${l.view_count} vues — ${l.is_revoked ? "Révoqué" : "Actif"}`).join("<br/>") || "Aucun"}</p>
</body></html>`;
    const blob = new Blob([report], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `revone-rapport-${file.display_name.replace(/\W+/g, "-")}.html`; a.click();
    URL.revokeObjectURL(url);
    toast.success("Rapport généré");
    setGenerating(false);
  }

  return (
    <div className="space-y-6">
      <div><p className="label-tech mb-2">◈ DOCUMENTS CERTIFIÉS</p><h1 className="font-display text-[24px] md:text-[28px]" style={{ color: "var(--text-primary)" }}>RAPPORTS D'EXPERTISE</h1></div>
      <div className="rv-card p-4 md:p-6">
        <h2 className="font-display text-[14px] mb-1" style={{ color: "var(--text-primary)" }}>GÉNÉRER UN RAPPORT</h2>
        <p className="font-body text-[12px] mb-5" style={{ color: "var(--text-secondary)" }}>Sélectionnez un fichier pour produire un rapport HTML certifié.</p>
        <div className="flex gap-3 flex-wrap">
          <select value={selectedFile} onChange={(e) => setSelectedFile(e.target.value)} className="flex-1 min-w-0 px-3 py-2 font-body text-[13px]"
            style={{ background: "var(--bg-elevated)", border: "1px solid var(--rv-border)", color: "var(--text-primary)", borderRadius: 3 }}>
            <option value="">— Choisir un fichier —</option>
            {files.map((f) => <option key={f.id} value={f.id}>{f.display_name}</option>)}
          </select>
          <button disabled={!selectedFile || generating} onClick={() => generate(selectedFile)} className="btn-primary inline-flex items-center gap-2" style={{ opacity: !selectedFile ? 0.5 : 1 }}>
            {generating ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}<span>GÉNÉRER</span>
          </button>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-3 md:gap-4">
        <Stat label="FICHIERS" value={files.length} icon={<FileText size={16} />} />
        <Stat label="LIENS ACTIFS" value={links.filter((l) => !l.is_revoked).length} icon={<Shield size={16} />} />
        <Stat label="ÉVÉNEMENTS" value={events.length} icon={<Download size={16} />} />
      </div>
    </div>
  );
}

function Stat({ label, value, icon }) {
  return (
    <div className="rv-card p-3 md:p-5">
      <div className="flex items-center justify-between mb-2"><span className="label-tech" style={{ color: "var(--text-muted)" }}>{label}</span><span style={{ color: "var(--text-secondary)" }}>{icon}</span></div>
      <div className="font-display text-[22px] md:text-[28px]" style={{ color: "var(--text-primary)" }}>{value}</div>
    </div>
  );
}