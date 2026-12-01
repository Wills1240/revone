import { db } from '@/api/client';

import { useEffect, useRef, useState } from "react";

import { toast } from "sonner";
import { confirmAction } from "@/lib/confirmDialog";
import {
  Upload, FileText, Shield, Copy, Trash2, X, Check, Eye, EyeOff,
  Download, Lock, Clock, AlertTriangle, Image, Loader2, Link as LinkIcon, Send,
  UserPlus, Users,
} from "lucide-react";
import CustomSelect from "@/components/revone/CustomSelect";
import InviteCollaborator from "@/components/revone/InviteCollaborator";
import CollaboratorDetails from "@/components/revone/CollaboratorDetails";
import ShareLinks from "@/components/revone/ShareLinks";
import { useCollaboratorFiles } from "@/hooks/useCollaboratorFiles";

function formatBytes(b) {
  if (b < 1024) return `${b} o`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} Ko`;
  if (b < 1024 * 1024 * 1024) return `${(b / 1024 / 1024).toFixed(1)} Mo`;
  return `${(b / 1024 / 1024 / 1024).toFixed(2)} Go`;
}

function riskColor(r) {
  if (r === "high") return "var(--crimson)";
  if (r === "medium") return "var(--amber)";
  return "var(--emerald)";
}

function generateFingerprint() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789@#$%&*+=?";
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  const sequence = Array.from(bytes).map((b) => alphabet[b % alphabet.length]);
  return {
    sequence,
    map: sequence.map((char, index) => ({ index, char, pageSlot: index, anchor: `letter-${index + 1}` })),
  };
}

function riskWarnings(cfg) {
  const risks = [];
  if (!cfg.block_download) risks.push("Téléchargement autorisé : le fichier peut être conservé, transféré ou repartagé hors plateforme.");
  if (!cfg.block_copy) risks.push("Copie autorisée : le contenu peut être extrait puis réutilisé dans d'autres documents.");
  if (!cfg.block_print) risks.push("Impression autorisée : une copie papier ou PDF imprimé peut circuler sans contrôle technique.");
  if (!cfg.block_screenshot) risks.push("Capture non bloquée : l'utilisateur peut produire des captures ou enregistrements plus facilement.");
  if (!cfg.block_devtools) risks.push("Inspection autorisée : un utilisateur avancé peut analyser plus facilement le rendu technique du document.");
  if (!cfg.watermark) risks.push("Watermark désactivé : l'identification visuelle du lecteur est moins dissuasive.");
  if (!cfg.require_email) risks.push("Email non exigé : l'accès est moins rattaché à une identité vérifiable.");
  if (!cfg.code_required) risks.push("Code d'accès désactivé : toute personne ayant le lien peut ouvrir le document.");
  return risks;
}

// Options durée de vie du code : heures (1-24) puis jours
const CODE_TTL_OPTIONS = [
  { label: "1 heure", minutes: 60 },
  { label: "2 heures", minutes: 120 },
  { label: "3 heures", minutes: 180 },
  { label: "6 heures", minutes: 360 },
  { label: "12 heures", minutes: 720 },
  { label: "24 heures", minutes: 1440 },
  { label: "2 jours", minutes: 2880 },
  { label: "3 jours", minutes: 4320 },
  { label: "7 jours", minutes: 10080 },
  { label: "Sans expiration", minutes: 0 },
];

export default function Files() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [protectFile, setProtectFile] = useState(null);
  const [inviteFile, setInviteFile] = useState(null);
  const [collabDetailsFile, setCollabDetailsFile] = useState(null);
  const inputRef = useRef(null);
  const { me, allFileIds, sharedFileMap, sharedWithMe, collaborators, loading: collabLoading } = useCollaboratorFiles();

  async function load() {
    setLoading(true);
    const data = await db.entities.TrackedFile.list("-created_date");
    setRows(data);
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  // Fichiers propres (RLS ne renvoie que les siens) + fichiers partagés acceptés
  // (construits depuis les enregistrements DocumentCollaborator dénormalisés)
  const sharedRows = (sharedWithMe || [])
    .filter((c) => c.status === "accepted")
    .map((c) => ({
      id: c.file_id,
      display_name: c.file_display_name,
      original_name: c.file_display_name,
      file_url: c.file_url,
      file_type: c.file_type,
      size_bytes: null,
      created_date: c.accepted_at || c.invited_at,
      risk_level: "low",
      steg_sequence: null,
      created_by_id: c.owner_id,
      _shared: true,
    }));
  const visibleRows = me ? [...rows, ...sharedRows] : rows;

  async function onUpload(file) {
    setUploading(true);
    try {
      const { file_url } = await db.integrations.Core.UploadFile({ file });
      await db.entities.TrackedFile.create({
        original_name: file.name,
        display_name: file.name,
        file_type: file.type || file.name.split(".").pop() || "fichier",
        size_bytes: file.size,
        file_url,
      });
      toast.success(`● ${file.name} — importé et indexé`);
      await load();
    } catch (err) {
      toast.error(err?.message || "Échec de l'import du fichier.");
    }
    setUploading(false);
  }

  async function onDelete(row) {
    const ok = await confirmAction({
      title: "SUPPRIMER LE FICHIER",
      message: `Supprimer définitivement « ${row.display_name} » ?`,
      detail: "Le fichier et son suivi seront retirés de votre espace.",
      confirmLabel: "SUPPRIMER",
      variant: "danger",
    });
    if (!ok) return;
    try {
      await db.entities.TrackedFile.delete(row.id);
      toast.success("● Fichier supprimé");
    } catch (err) {
      toast.error(err?.message || "Suppression impossible.");
    }
    load();
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <p className="label-tech mb-2">◈ DOSSIERS ACTIFS</p>
          <h1 className="font-display text-[24px] md:text-[28px]" style={{ color: "var(--text-primary)" }}>FICHIERS TRACÉS</h1>
        </div>
        <button className="btn-primary inline-flex items-center gap-2" onClick={() => inputRef.current?.click()} disabled={uploading}>
          {uploading ? <Loader2 size={14} className="animate-spin" style={{ position: "relative", zIndex: 1 }} /> : <Upload size={14} style={{ position: "relative", zIndex: 1 }} />}
          <span>{uploading ? "IMPORT EN COURS..." : "IMPORTER UN FICHIER"}</span>
        </button>
        <input ref={inputRef} type="file" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) onUpload(f); e.target.value = ""; }} />
      </div>

      <div className="rv-card p-6 md:p-10 text-center cursor-pointer transition-colors" style={{ borderStyle: "dashed", borderWidth: 2, borderColor: "var(--rv-border)" }}
        onDragOver={(e) => { e.preventDefault(); e.currentTarget.style.borderColor = "var(--gold)"; }}
        onDragLeave={(e) => { e.currentTarget.style.borderColor = "var(--rv-border)"; }}
        onDrop={(e) => { e.preventDefault(); e.currentTarget.style.borderColor = "var(--rv-border)"; const f = e.dataTransfer.files?.[0]; if (f) onUpload(f); }}
        onClick={() => inputRef.current?.click()}>
        <Upload size={28} style={{ color: "var(--text-muted)", margin: "0 auto" }} />
        <div className="mt-3 font-display text-[12px] uppercase tracking-[0.15em]" style={{ color: "var(--text-secondary)" }}>Glissez-déposez un fichier ou cliquez pour parcourir</div>
        <div className="mt-1 font-body text-[12px]" style={{ color: "var(--text-muted)" }}>PDF, Word, Excel, PowerPoint, images, médias — jusqu'à 50 Mo</div>
      </div>

      <div className="rv-card">
        <div className="px-4 md:px-5 py-3 flex items-center justify-between" style={{ borderBottom: "1px solid var(--rv-border)" }}>
          <div className="label-tech">◈ INVENTAIRE — {visibleRows.length} FICHIER{visibleRows.length > 1 ? "S" : ""}</div>
        </div>
        {loading || collabLoading ? (
          <div className="p-10 text-center font-display text-[12px] uppercase tracking-[0.15em] animate-blink" style={{ color: "var(--text-muted)" }}>◈ Chargement...</div>
        ) : visibleRows.length === 0 ? (
          <div className="p-10 text-center">
            <div className="font-display text-[12px] uppercase tracking-[0.2em] mb-2" style={{ color: "var(--text-muted)" }}>── AUCUN FICHIER ──</div>
            <p className="font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>Importez votre premier document à protéger.</p>
          </div>
        ) : (
          <div className="divide-y" style={{ borderColor: "var(--rv-border)" }}>
            {visibleRows.map((r) => {
              const isShared = !!sharedFileMap[r.id];
              const fileCollaborators = collaborators.filter((c) => c.file_id === r.id);
              const acceptedCount = fileCollaborators.filter((c) => c.status === "accepted").length;
              const pendingCount = fileCollaborators.filter((c) => c.status === "pending").length;
              const isOwner = r.created_by_id === me?.id;
              return (
                <div key={r.id} className="px-4 md:px-5 py-4 flex items-center gap-3 md:gap-4">
                  <div className="flex items-center justify-center flex-shrink-0" style={{ width: 40, height: 40, background: "var(--gold-subtle)", border: "1px solid var(--rv-border)", borderRadius: 3, color: "var(--gold-dark)" }}>
                    {r.file_type?.startsWith("image/") ? <Image size={18} /> : <FileText size={18} />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-body text-[14px] truncate" style={{ color: "var(--text-primary)" }}>{r.display_name}</span>
                      {isShared && (
                        <button onClick={() => setCollabDetailsFile(r)} className="inline-flex items-center gap-1 label-tech px-1.5 py-0.5 cursor-pointer transition-opacity hover:opacity-70" style={{ background: "var(--ice-bg)", color: "var(--ice)", borderRadius: 2, fontSize: 9 }} title="Voir les associés">
                          <Users size={9} /> PARTAGÉ
                        </button>
                      )}
                    </div>
                    <div className="mt-0.5 flex items-center gap-2 flex-wrap font-display text-[10px] uppercase tracking-[0.1em]" style={{ color: "var(--text-muted)" }}>
                      <span>{formatBytes(r.size_bytes ?? 0)}</span><span>·</span>
                      <span>{new Date(r.created_date).toLocaleString("fr-FR")}</span><span>·</span>
                      <span style={{ color: riskColor(r.risk_level) }}>RISQUE {(r.risk_level || "low").toUpperCase()}</span>
                      {r.steg_sequence && <span title="Combinaison invisible active">· ◈ COMBINAISON</span>}
                      {(acceptedCount > 0 || pendingCount > 0) && (
                        <button onClick={() => setCollabDetailsFile(r)} className="inline-flex items-center gap-0.5 transition-opacity hover:opacity-70" title={`${acceptedCount} acceptée(s), ${pendingCount} en attente — cliquez pour voir`} style={{ color: "var(--gold-dark)" }}>
                          · <Users size={9} className="inline" /> {acceptedCount} ASSOCIÉ{acceptedCount > 1 ? "S" : ""}{pendingCount > 0 ? ` · ${pendingCount} EN ATTENTE` : ""}
                        </button>
                      )}
                    </div>
                  </div>
                  {isOwner && (
                    <button onClick={() => setInviteFile(r)} className="btn-secondary inline-flex items-center gap-2" style={{ padding: "8px 14px" }} title="Inviter un associé">
                      <UserPlus size={12} /> <span className="hidden sm:inline">INVITER</span>
                    </button>
                  )}
                  {isOwner || sharedFileMap[r.id]?.permissions?.can_protect ? (
                    <button onClick={() => setProtectFile(r)} className="btn-secondary inline-flex items-center gap-2" style={{ padding: "8px 14px" }}>
                      <Shield size={12} /> <span className="hidden sm:inline">PROTÉGER</span>
                    </button>
                  ) : null}
                  {isOwner && (
                    <button onClick={() => onDelete(r)} className="p-2 transition-colors hover:bg-[var(--crimson-bg)]" style={{ color: "var(--crimson)", borderRadius: 3 }}>
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {protectFile && <ProtectionDrawer file={protectFile} sharedFileMap={sharedFileMap} collaborators={collaborators} me={me} onClose={() => { setProtectFile(null); load(); }} />}
      {inviteFile && <InviteCollaborator file={inviteFile} onClose={() => { setInviteFile(null); load(); }} />}
      {collabDetailsFile && <CollaboratorDetails file={collabDetailsFile} collaborators={collaborators} onClose={() => setCollabDetailsFile(null)} />}
    </div>
  );
}

/* ─────────────────── Protection Drawer ─────────────────── */

function ProtectionDrawer({ file, sharedFileMap, collaborators, me, onClose }) {
  const [step, setStep] = useState(1);
  const [generating, setGenerating] = useState(false);
  const [generated, setGenerated] = useState(null);
  const [comboSequence, setComboSequence] = useState(null); // combinaison visible pour l'admin
  const [cfg, setCfg] = useState({
    recipient_email: "", recipient_first_name: "", recipient_last_name: "",
    expires_in_days: 7,
    watermark: true, watermark_text: "CONFIDENTIEL · REVONE",
    wm_config: { size: "medium", opacity: 0.5, rotation: -30, pattern: "tiled" },
    block_download: true, block_copy: true, block_print: true,
    block_screenshot: true, block_devtools: true,
    require_email: true, geo_lock: false, max_views: 0, stego_combination: true,
    code_required: true, code_ttl_minutes: 1440,
    allow_request: true, // Le lecteur peut faire une demande d'autorisation
  });

  function up(k, v) { setCfg((c) => ({ ...c, [k]: v })); }
  function upWm(k, v) { setCfg((c) => ({ ...c, wm_config: { ...(c.wm_config || {}), [k]: v } })); }

  const relaxedRisks = riskWarnings(cfg);

  async function generate() {
    setGenerating(true);
    try {
      const me = await db.auth.me();

      // Combinaison forensique permanente par fichier : créée une seule fois, puis partagée (propriétaire + associés)
      let sequence = [];
      if (cfg.stego_combination) {
        const existing = file.steg_sequence;
        if (existing && existing.length === 12) {
          sequence = existing.split("");
        } else {
          const fp = generateFingerprint();
          const saved = await db.files.ensureFingerprint(file.id, fp.sequence.join(""), fp.map);
          sequence = saved.steg_sequence.split("");
        }
        setComboSequence(sequence.join(""));
      }

      const normalizedEmail = cfg.recipient_email.trim().toLowerCase();
      const requireEmail = cfg.require_email && normalizedEmail.length > 0;
      const recipientName = [cfg.recipient_first_name, cfg.recipient_last_name].filter(Boolean).join(" ").trim();
      const collab = sharedFileMap?.[file.id];
      const isCollaborator = !!collab;
      const originalOwnerId = collab ? (file.created_by_id || me.id) : me.id;

      // Le serveur impose : jeton, propriétaire, URL du fichier, listes d'approbateurs / observateurs.
      const link = await db.entities.ProtectedLink.create({
        file_id: file.id,
        expires_at: cfg.expires_in_days > 0 ? new Date(Date.now() + cfg.expires_in_days * 86400000).toISOString() : null,
        config: { ...cfg, recipient_email: normalizedEmail, recipient_name: recipientName, require_email: requireEmail },
        code_required: cfg.code_required,
        code_max_uses: 999,
        code_ttl_minutes: cfg.code_ttl_minutes,
      });

      let plainCode = null;
      if (cfg.code_required) {
        const issued = await db.links.issueCode(link.id, { recipient_email: normalizedEmail, ttl_minutes: cfg.code_ttl_minutes });
        plainCode = issued.code;
      }

      const url = `${window.location.origin}/v/${link.access_token}`;
      setGenerated({ url, code: plainCode, recipientEmail: normalizedEmail, fileName: file.display_name, linkId: link.id });

      // Si un associé a créé la protection, le propriétaire en est informé
      if (isCollaborator) {
        await db.entities.Alert.create({
          title: "Protection par un associé",
          type: "collaborator_protection",
          severity: "info",
          message: `${me.full_name || me.email} a protégé "${file.display_name}" et l'a envoyé à ${recipientName || normalizedEmail || "un destinataire"}.`,
          owner_id: originalOwnerId,
          file_id: file.id,
          link_id: link.id,
        });
      }

      toast.success("● LIEN DE PROTECTION GÉNÉRÉ");
    } catch (err) {
      toast.error(err?.message || "Impossible de générer la protection.");
    }
    setGenerating(false);
  }

  return (
    <div className="fixed inset-0 z-[60] flex justify-end animate-fade-in">
      <div className="absolute inset-0" style={{ background: "rgba(0,0,0,0.4)" }} onClick={onClose} />
      <div className="relative w-full max-w-xl h-full overflow-y-auto" style={{ background: "var(--bg-elevated)", borderLeft: "1px solid var(--rv-border)" }}>

        <div className="sticky top-0 z-10 px-4 md:px-6 py-4 flex items-center justify-between" style={{ background: "var(--bg-elevated)", borderBottom: "1px solid var(--rv-border)" }}>
          <div>
            <div className="label-tech">◈ INITIER UNE PROTECTION</div>
            <div className="font-display text-[16px] mt-1 truncate max-w-xs" style={{ color: "var(--text-primary)" }}>{file.display_name}</div>
          </div>
          <button onClick={onClose} className="p-2" style={{ color: "var(--text-muted)" }}><X size={18} /></button>
        </div>

        <div className="p-4 md:p-6 pb-24 md:pb-6">
          {generated ? (
            <SuccessPanel linkId={generated.linkId} url={generated.url} code={generated.code} combo={comboSequence} recipientEmail={generated.recipientEmail} fileName={generated.fileName} onClose={onClose} />
          ) : (
            <>
              {/* Indicateur d'étapes */}
              <div className="flex items-center gap-2 mb-6 font-display text-[10px] uppercase tracking-[0.15em]" style={{ color: "var(--text-muted)" }}>
                <StepDot active={step >= 1} done={step > 1} n={1} /> DESTINATAIRE
                <span style={{ flex: 1, height: 1, background: step > 1 ? "var(--gold)" : "var(--rv-border)" }} />
                <StepDot active={step >= 2} done={step > 2} n={2} /> PROTECTIONS
                <span style={{ flex: 1, height: 1, background: step > 2 ? "var(--gold)" : "var(--rv-border)" }} />
                <StepDot active={step >= 3} done={false} n={3} /> DURÉE
              </div>

              {/* Étape 1 — Destinataire */}
              {step === 1 && (
                <div className="space-y-4 animate-fade-in">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <InputField label="PRÉNOM DU DESTINATAIRE *" value={cfg.recipient_first_name} onChange={(v) => up("recipient_first_name", v)} />
                    <InputField label="NOM DU DESTINATAIRE *" value={cfg.recipient_last_name} onChange={(v) => up("recipient_last_name", v)} />
                  </div>
                  <InputField label="EMAIL DESTINATAIRE" type="email" value={cfg.recipient_email} onChange={(v) => up("recipient_email", v)} />
                </div>
              )}

              {/* Étape 2 — Protections */}
              {step === 2 && (
                <div className="space-y-3 animate-fade-in">
                  <div className="label-tech mb-2">◈ 9 PROTECTIONS GRANULAIRES</div>
                  <Toggle icon={<Eye size={14} />} label="Watermark dynamique sur toutes les pages" value={cfg.watermark} onChange={(v) => up("watermark", v)} />
                  {cfg.watermark && (
                    <div className="pl-2 pr-1 space-y-3">
                      <div>
                        <label className="label-tech block mb-2">PHRASE DU WATERMARK</label>
                        <input value={cfg.watermark_text} onChange={(e) => up("watermark_text", e.target.value)} className="rv-input" placeholder="Ex : CONFIDENTIEL · NE PAS DIFFUSER" maxLength={80} />
                      </div>

                      {/* Configuration du watermark */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="label-tech block mb-2">TAILLE</label>
                          <div className="flex gap-1">
                            {[{ v: "small", l: "Petit" }, { v: "medium", l: "Moyen" }, { v: "large", l: "Grand" }].map((o) => (
                              <button key={o.v} type="button" onClick={() => upWm("size", o.v)}
                                className="flex-1 py-2 font-display text-[10px] uppercase tracking-[0.05em] transition-colors"
                                style={{ background: (cfg.wm_config?.size || "medium") === o.v ? "var(--gold)" : "var(--bg-input)", color: (cfg.wm_config?.size || "medium") === o.v ? "#fff" : "var(--text-secondary)", border: "1px solid var(--rv-border)", borderRadius: 3 }}>
                                {o.l}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div>
                          <label className="label-tech block mb-2">OPACITÉ</label>
                          <div className="flex gap-1">
                            {[{ v: 0.25, l: "Léger" }, { v: 0.5, l: "Moyen" }, { v: 0.75, l: "Fort" }].map((o) => (
                              <button key={o.v} type="button" onClick={() => upWm("opacity", o.v)}
                                className="flex-1 py-2 font-display text-[10px] uppercase tracking-[0.05em] transition-colors"
                                style={{ background: (cfg.wm_config?.opacity ?? 0.5) === o.v ? "var(--gold)" : "var(--bg-input)", color: (cfg.wm_config?.opacity ?? 0.5) === o.v ? "#fff" : "var(--text-secondary)", border: "1px solid var(--rv-border)", borderRadius: 3 }}>
                                {o.l}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="label-tech block mb-2">ROTATION</label>
                          <div className="flex gap-1">
                            {[{ v: -45, l: "-45°" }, { v: -30, l: "-30°" }, { v: 0, l: "0°" }, { v: 45, l: "45°" }].map((o) => (
                              <button key={o.v} type="button" onClick={() => upWm("rotation", o.v)}
                                className="flex-1 py-2 font-display text-[10px] transition-colors"
                                style={{ background: (cfg.wm_config?.rotation ?? -30) === o.v ? "var(--gold)" : "var(--bg-input)", color: (cfg.wm_config?.rotation ?? -30) === o.v ? "#fff" : "var(--text-secondary)", border: "1px solid var(--rv-border)", borderRadius: 3 }}>
                                {o.l}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div>
                          <label className="label-tech block mb-2">DISPOSITION</label>
                          <div className="flex gap-1">
                            {[{ v: "tiled", l: "Mosaïque" }, { v: "center", l: "Centré" }].map((o) => (
                              <button key={o.v} type="button" onClick={() => upWm("pattern", o.v)}
                                className="flex-1 py-2 font-display text-[10px] uppercase tracking-[0.05em] transition-colors"
                                style={{ background: (cfg.wm_config?.pattern ?? "tiled") === o.v ? "var(--gold)" : "var(--bg-input)", color: (cfg.wm_config?.pattern ?? "tiled") === o.v ? "#fff" : "var(--text-secondary)", border: "1px solid var(--rv-border)", borderRadius: 3 }}>
                                {o.l}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                      <div className="font-body text-[11px]" style={{ color: "var(--text-muted)" }}>
                        Le watermark est gravé dans le fichier téléchargé/imprimé (PDF, images, Word, Excel, PowerPoint, texte) et reste visible hors plateforme.
                      </div>
                    </div>
                  )}
                  <Toggle icon={<Download size={14} />} label="Bloquer le téléchargement" value={cfg.block_download} onChange={(v) => up("block_download", v)} />
                  <Toggle icon={<Copy size={14} />} label="Bloquer le copier-coller" value={cfg.block_copy} onChange={(v) => up("block_copy", v)} />
                  <Toggle icon={<FileText size={14} />} label="Bloquer l'impression" value={cfg.block_print} onChange={(v) => up("block_print", v)} />
                  <Toggle icon={<AlertTriangle size={14} />} label="Détection et journalisation des captures" value={cfg.block_screenshot} onChange={(v) => up("block_screenshot", v)} />
                  <Toggle icon={<Lock size={14} />} label="Détection des outils développeur" value={cfg.block_devtools} onChange={(v) => up("block_devtools", v)} />
                  <Toggle icon={<Lock size={14} />} label="Exiger l'email avant accès" value={cfg.require_email} onChange={(v) => up("require_email", v)} />
                  <Toggle icon={<Shield size={14} />} label="Verrouillage géographique" value={cfg.geo_lock} onChange={(v) => up("geo_lock", v)} />
                  <Toggle icon={<Shield size={14} />} label="Marquage invisible — combinaison (12 caractères uniques par copie)" value={cfg.stego_combination} onChange={(v) => up("stego_combination", v)} />
                  {cfg.stego_combination && (
                    <div className="pl-2 pr-1 font-body text-[11px]" style={{ color: "var(--text-muted)" }}>
                      Une combinaison unique de 12 caractères est gravée de façon invisible sur chaque copie. Elle est <strong>permanente</strong> pour ce fichier et extractible depuis l'Espace Combinaison pour prouver la propriété en cas de fuite.
                    </div>
                  )}

                  <div className="pt-3 mt-1" style={{ borderTop: "1px solid var(--rv-border)" }}>
                    <div className="label-tech mb-2" style={{ color: "var(--gold-dark)" }}>◈ DEMANDES D'AUTORISATION</div>
                    <Toggle icon={<Send size={14} />} label="Autoriser le lecteur à faire une demande (téléchargement, copie, impression)" value={cfg.allow_request} onChange={(v) => up("allow_request", v)} />
                    {!cfg.allow_request && (
                      <div className="pl-2 pr-1 mt-1 font-body text-[11px]" style={{ color: "var(--amber)" }}>
                        ⚠ Le lecteur ne pourra pas faire de demande — les actions bloquées seront simplement refusées sans recours.
                      </div>
                    )}
                  </div>
                  {relaxedRisks.length > 0 && (
                    <div className="p-4 mt-4" style={{ background: "var(--crimson-bg)", border: "1px solid var(--crimson)", borderRadius: 4 }}>
                      <div className="flex items-center gap-2 label-tech mb-2" style={{ color: "var(--crimson)" }}><AlertTriangle size={14} /> RISQUES SI VOUS AUTORISEZ CES ACTIONS</div>
                      <ul className="space-y-1 font-body text-[12px]" style={{ color: "var(--text-secondary)" }}>
                        {relaxedRisks.map((r) => <li key={r}>• {r}</li>)}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {/* Étape 3 — Durée */}
              {step === 3 && (
                <div className="space-y-4 animate-fade-in">
                  <CustomSelect label="EXPIRATION DU LIEN" value={String(cfg.expires_in_days)} onChange={(v) => up("expires_in_days", Number(v))} options={[{ value: "1", label: "1 jour" }, { value: "3", label: "3 jours" }, { value: "7", label: "7 jours" }, { value: "14", label: "14 jours" }, { value: "30", label: "30 jours" }, { value: "90", label: "90 jours" }, { value: "0", label: "Aucune expiration" }]} />
                  <CustomSelect label="NOMBRE MAXIMAL DE CONSULTATIONS" value={String(cfg.max_views || 0)} onChange={(v) => up("max_views", Number(v))} options={[{ value: "0", label: "Illimité" }, { value: "1", label: "1 consultation" }, { value: "3", label: "3 consultations" }, { value: "5", label: "5 consultations" }, { value: "10", label: "10 consultations" }, { value: "25", label: "25 consultations" }]} />
                  <div className="font-body text-[11px]" style={{ color: "var(--text-muted)", marginTop: -10 }}>
                    {cfg.expires_in_days === 0 ? "Aucune expiration" : `Expire dans ${cfg.expires_in_days} jour(s)`}
                  </div>
                  <div className="pt-4" style={{ borderTop: "1px solid var(--rv-border)" }}>
                    <div className="label-tech mb-3">◈ CODE D'ACCÈS — DOUBLE AUTHENTIFICATION</div>
                    <Toggle icon={<Lock size={14} />} label="Exiger un code d'accès" value={cfg.code_required} onChange={(v) => up("code_required", v)} />
                    {cfg.code_required && (
                      <div className="mt-3 space-y-3">
                        <CustomSelect
                          label="DURÉE DE VIE DU CODE"
                          value={CODE_TTL_OPTIONS.find((o) => o.minutes === cfg.code_ttl_minutes)?.label || "24 heures"}
                          onChange={(v) => {
                            const found = CODE_TTL_OPTIONS.find((o) => o.label === v);
                            if (found) up("code_ttl_minutes", found.minutes);
                          }}
                          options={CODE_TTL_OPTIONS.map((o) => o.label)}
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Navigation */}
              <div className="flex justify-between mt-8 pt-6" style={{ borderTop: "1px solid var(--rv-border)" }}>
                {step > 1 ? <button onClick={() => setStep(step - 1)} className="btn-secondary">RETOUR</button> : <button onClick={onClose} className="btn-secondary">ANNULER</button>}
                {step < 3 ? (
                  <button className="btn-primary" disabled={step === 1 && (!cfg.recipient_first_name.trim() || !cfg.recipient_last_name.trim())} onClick={() => setStep(step + 1)}><span>CONTINUER →</span></button>
                ) : (
                  <button className="btn-primary inline-flex items-center gap-2" disabled={generating} onClick={generate}>
                    {generating ? <Loader2 size={14} className="animate-spin" style={{ position: "relative", zIndex: 1 }} /> : <Shield size={14} style={{ position: "relative", zIndex: 1 }} />}
                    <span>{generating ? "GÉNÉRATION..." : "GÉNÉRER LE LIEN ◈"}</span>
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* ─── Panneau de succès ─── */
function CopyBtn({ text, label = "COPIER", successLabel = "COPIÉ ✓" }) {
  const [copied, setCopied] = useState(false);
  function doCopy() {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
  return (
    <button onClick={doCopy} className="btn-secondary inline-flex items-center gap-1.5 transition-all"
      style={{ background: copied ? "var(--emerald)" : undefined, color: copied ? "#fff" : undefined, border: copied ? "1px solid var(--emerald)" : undefined }}>
      {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? successLabel : label}
    </button>
  );
}

function SuccessPanel({ linkId, url, code, combo, recipientEmail, fileName, onClose }) {
  const [showCombo, setShowCombo] = useState(false);
  return (
    <div className="space-y-5 animate-fade-in">
      <div className="text-center py-4">
        <div className="inline-flex items-center justify-center mb-4" style={{ width: 56, height: 56, background: "var(--emerald-bg)", borderRadius: 28, color: "var(--emerald)" }}><Check size={28} /></div>
        <div className="font-display text-[18px]" style={{ color: "var(--text-primary)" }}>PROTECTION ACTIVE</div>
        <p className="mt-2 font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>Votre lien sécurisé est prêt. Chaque accès sera tracé et journalisé.</p>
      </div>

      {/* Combinaison forensique — visible par l'admin */}
      {combo && (
        <div className="p-4" style={{ background: "var(--bg-base)", border: "1px solid var(--rv-border)", borderRadius: 4 }}>
          <div className="flex items-center justify-between mb-2">
            <div className="label-tech" style={{ color: "var(--gold-dark)" }}>◈ COMBINAISON FORENSIQUE</div>
            <button onClick={() => setShowCombo(!showCombo)} className="inline-flex items-center gap-1 font-display text-[10px] uppercase tracking-[0.1em]" style={{ color: "var(--gold-dark)" }}>
              {showCombo ? <EyeOff size={12} /> : <Eye size={12} />} {showCombo ? "MASQUER" : "AFFICHER"}
            </button>
          </div>
          <div className="flex items-center gap-3">
            <code className="flex-1 font-display text-center" style={{ fontSize: 18, letterSpacing: "0.25em", color: "var(--text-primary)", padding: "8px 12px", background: "var(--bg-elevated)", borderRadius: 3 }}>
              {showCombo ? combo : "••••••••••••"}
            </code>
            <CopyBtn text={combo} />
          </div>
          <div className="mt-2 font-body text-[11px]" style={{ color: "var(--text-muted)" }}>
            Conservez cette combinaison. Elle constitue la preuve de correspondance entre votre document et son propriétaire.
          </div>
        </div>
      )}

      {code && (
        <div className="p-4" style={{ background: "var(--gold-subtle)", border: "1px solid var(--gold)", borderRadius: 4 }}>
          <div className="label-tech mb-2" style={{ color: "var(--gold-dark)" }}>◈ CODE D'ACCÈS À TRANSMETTRE</div>
          <div className="flex items-center gap-3">
            <code className="flex-1 font-display text-center" style={{ fontSize: 22, letterSpacing: "0.3em", color: "var(--text-primary)", padding: "10px 12px", background: "var(--bg-base)", borderRadius: 3 }}>{code}</code>
            <CopyBtn text={code} />
          </div>
          <div className="mt-2 font-body text-[11px]" style={{ color: "var(--text-muted)" }}>⚠ Ce code n'est affiché qu'une seule fois. Transmettez-le au destinataire de façon sécurisée.</div>
        </div>
      )}

      <div className="p-4 flex items-center gap-3" style={{ background: "var(--bg-base)", border: "1px solid var(--rv-border)", borderRadius: 4 }}>
        <LinkIcon size={14} style={{ color: "var(--gold-dark)", flexShrink: 0 }} />
        <code className="flex-1 font-body text-[12px] truncate" style={{ color: "var(--text-primary)" }}>{url}</code>
        <CopyBtn text={url} />
      </div>

      <ShareLinks linkId={linkId} url={url} code={code} recipientEmail={recipientEmail} fileName={fileName} />

      <div className="flex items-center gap-2 font-body text-[12px]" style={{ color: "var(--text-muted)" }}><Clock size={12} /> Visualiseur sécurisé actif. Chaque ouverture est journalisée en temps réel.</div>
      <a href={url} target="_blank" rel="noreferrer" className="btn-secondary inline-flex items-center justify-center w-full gap-2"><Eye size={12} /> OUVRIR LE VISUALISEUR</a>
      <button onClick={onClose} className="btn-primary w-full"><span>TERMINER</span></button>
    </div>
  );
}

/* ─── Helpers ─── */
function StepDot({ active, done, n }) {
  return (
    <span className="inline-flex items-center justify-center flex-shrink-0" style={{ width: 18, height: 18, borderRadius: 9, background: active || done ? "var(--gold)" : "transparent", border: active || done ? "none" : "1px solid var(--border-input)", fontSize: 9, color: "#fff", fontFamily: "var(--font-display)" }}>
      {done ? <Check size={10} color="white" /> : n}
    </span>
  );
}

function InputField({ label, value, onChange, type = "text" }) {
  return (
    <div>
      <label className="label-tech block mb-2">{label}</label>
      <input type={type} value={value} onChange={(e) => onChange(e.target.value)} className="rv-input" />
    </div>
  );
}

function Toggle({ icon, label, value, onChange }) {
  return (
    <button type="button" onClick={() => onChange(!value)} className="w-full flex items-center gap-3 px-4 py-3 text-left transition-colors"
      style={{ background: value ? "var(--gold-subtle)" : "var(--bg-input)", border: `1px solid ${value ? "var(--border-strong)" : "var(--border-input)"}`, borderRadius: 3 }}>
      <span style={{ color: value ? "var(--gold-dark)" : "var(--text-muted)" }}>{icon}</span>
      <span className="flex-1 font-body text-[13px]" style={{ color: "var(--text-primary)" }}>{label}</span>
      <span className="inline-flex items-center justify-center flex-shrink-0" style={{ width: 18, height: 18, background: value ? "var(--gold)" : "transparent", border: value ? "none" : "1px solid var(--border-input)", borderRadius: 3 }}>
        {value && <Check size={12} color="white" />}
      </span>
    </button>
  );
}