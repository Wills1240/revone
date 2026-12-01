import { db } from '@/api/client';

import { useEffect, useState, useRef } from "react";

import {
  Shield, Clock, FileText, User, Mail, Eye, EyeOff, Copy, Check,
  MapPin, Monitor, Smartphone, Tablet, Globe, ChevronDown, ChevronUp,
  Trash2, Lock, AlertTriangle
} from "lucide-react";
import { toast } from "sonner";
import { useCollaboratorFiles } from "@/hooks/useCollaboratorFiles";

// ─── Génère un code de sécurité aléatoire de 6 chars (lettres+chiffres) ──────
function genSecurityCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

// ─── Modal de sécurité pour suppression (individuelle ou globale) ────────────
function HistoryDeleteModal({ onConfirm, onCancel, busy, title, warningText }) {
  const [secCode] = useState(() => genSecurityCode());
  const [input, setInput] = useState("");
  const [shake, setShake] = useState(false);
  const [copied, setCopied] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => { setTimeout(() => inputRef.current?.focus(), 300); }, []);

  function handleCopy() {
    navigator.clipboard.writeText(secCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function handleSubmit(e) {
    e.preventDefault();
    if (input.toUpperCase() !== secCode) {
      setShake(true);
      setTimeout(() => setShake(false), 600);
      setInput("");
      toast.error("◈ Code incorrect — veuillez recopier exactement les caractères affichés");
      return;
    }
    onConfirm();
  }

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 overflow-y-auto"
      style={{ background: "rgba(0,0,0,0.85)" }}>
      <div className="rv-card p-5 max-w-[340px] w-full my-auto"
        style={{ background: "var(--bg-elevated)", border: "1px solid var(--crimson)" }}>
        <div className="text-center mb-4">
          <div className="inline-flex items-center justify-center w-11 h-11 rounded-full mb-3"
            style={{ background: "var(--crimson-bg)", border: "2px solid var(--crimson)" }}>
            <Lock size={18} style={{ color: "var(--crimson)" }} />
          </div>
          <div className="label-tech mb-1" style={{ color: "var(--crimson)" }}>◈ ZONE SÉCURISÉE</div>
          <h2 className="font-display text-[14px]" style={{ color: "var(--text-primary)" }}>{title || "SUPPRESSION"}</h2>
          <p className="mt-1.5 font-body text-[11px]" style={{ color: "var(--text-secondary)" }}>
            Recopiez exactement le code ci-dessous pour confirmer.
          </p>
        </div>

        <div className="mb-4 text-center">
          <div className="py-2.5 px-4 rounded relative" style={{ background: "var(--bg-base)", border: "2px dashed var(--gold)" }}>
            <div className="font-display text-[22px] text-center" style={{ color: "var(--gold-dark)", letterSpacing: "0.35em" }}>
              {secCode}
            </div>
            <button onClick={handleCopy}
              className="absolute top-1.5 right-1.5 p-1 rounded transition-colors"
              style={{ color: copied ? "var(--emerald)" : "var(--text-muted)", background: "transparent" }}
              title="Copier le code">
              {copied ? <Check size={12} /> : <Copy size={12} />}
            </button>
          </div>
          <p className="mt-1.5 font-body text-[10px]" style={{ color: "var(--text-muted)" }}>
            Code généré par le système — recopiez-le caractère par caractère
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="label-tech block mb-1.5" style={{ color: "var(--text-muted)" }}>RECOPIEZ LE CODE</label>
            <input
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value.toUpperCase())}
              className={`rv-input text-center w-full ${shake ? "animate-shake" : ""}`}
              style={{ letterSpacing: "0.3em", fontSize: 18, fontWeight: 700, border: `1px solid ${input.length === 6 && input === secCode ? "var(--emerald)" : "var(--crimson)"}` }}
              placeholder="_ _ _ _ _ _"
              maxLength={6}
              autoComplete="off"
            />
          </div>

          <div className="p-2 rounded" style={{ background: "var(--crimson-bg)", border: "1px solid var(--crimson)" }}>
            <div className="flex items-start gap-2">
              <AlertTriangle size={12} style={{ color: "var(--crimson)", marginTop: 1, flexShrink: 0 }} />
              <p className="font-body text-[11px]" style={{ color: "var(--crimson)" }}>
                {warningText || "Action irréversible."}
              </p>
            </div>
          </div>

          <div className="flex gap-2">
            <button type="submit" disabled={busy || input.length < 6}
              className="flex-1 px-3 py-2 font-display text-[10px] uppercase tracking-[0.1em] transition-all"
              style={{
                background: input.length === 6 && input === secCode ? "var(--crimson)" : "var(--bg-base)",
                color: input.length === 6 && input === secCode ? "#fff" : "var(--text-muted)",
                border: "1px solid var(--crimson)", borderRadius: 3,
                opacity: busy ? 0.7 : 1,
              }}>
              {busy ? "…" : "◈ VALIDER"}
            </button>
            <button type="button" onClick={onCancel} disabled={busy} className="flex-1 btn-secondary" style={{ padding: "8px 12px", fontSize: 10 }}>ANNULER</button>
          </div>
        </form>
      </div>
      <style>{`
        @keyframes shake { 0%,100%{transform:translateX(0)} 20%,60%{transform:translateX(-6px)} 40%,80%{transform:translateX(6px)} }
        .animate-shake { animation: shake 0.5s ease; }
      `}</style>
    </div>
  );
}

// ─── Icône d'appareil ─────────────────────────────────────────────────────────
function DeviceIcon({ deviceType }) {
  if (deviceType === "mobile") return <Smartphone size={10} />;
  if (deviceType === "tablet") return <Tablet size={10} />;
  return <Monitor size={10} />;
}

export default function ProtectionHistory() {
  const [links, setLinks] = useState([]);
  const [files, setFiles] = useState([]);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showCombo, setShowCombo] = useState({});
  const [expanded, setExpanded] = useState({});
  const [deleteModal, setDeleteModal] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteLinkModal, setDeleteLinkModal] = useState(null);
  const [deleteLinkBusy, setDeleteLinkBusy] = useState(false);
  const { allFileIds, collaboratedFileIds, sharedFileMap } = useCollaboratorFiles();
  const allFileIdsRef = useRef(allFileIds);
  useEffect(() => { allFileIdsRef.current = allFileIds; }, [allFileIds]);

  async function load() {
    try {
      const me = await db.auth.me();
      const results = await Promise.allSettled([
        db.entities.ProtectedLink.filter({ file_id: { $in: allFileIdsRef.current || [] } }, { sort: "-created_date", limit: 500 }),
        db.entities.TrackedFile.list(),
        db.entities.TrackingEvent.filter({ event_type: "view" }),
      ]);
      const lRes = results[0].status === 'fulfilled' ? results[0].value : null;
      const allLinks = lRes ? (Array.isArray(lRes) ? lRes : lRes.items || []) : [];
      const allFiles = results[1].status === 'fulfilled' ? results[1].value : [];
      const allEvents = results[2].status === 'fulfilled' ? results[2].value : [];

      // Filter: show links/events for owned or collaborated files
      const fileIdSet = new Set(allFileIdsRef.current);
      const visibleLinks = allLinks.filter((l) =>
        l.created_by_id === me.id || fileIdSet.has(l.file_id)
      );
      const visibleEvents = allEvents.filter((e) =>
        fileIdSet.has(e.file_id) || e.owner_id === me.id
      );

      setLinks(visibleLinks);
      setFiles(allFiles.filter((f) => fileIdSet.has(f.id)));
      setEvents(visibleEvents);
    } catch (err) {
      console.error('History load error:', err);
    }
    setLoading(false);
  }

  useEffect(() => {
    load();
    const interval = setInterval(load, 20000);
    return () => clearInterval(interval);
  }, [allFileIds.length > 0]);

  function getFile(id) { return files.find((f) => f.id === id); }
  function toggleCombo(id) { setShowCombo((p) => ({ ...p, [id]: !p[id] })); }
  function toggleExpand(id) { setExpanded((p) => ({ ...p, [id]: !p[id] })); }
  function getLinkViews(linkId) { return events.filter((e) => e.link_id === linkId); }

  // ─── Suppression de tout l'historique (avec code sécurité) ───────────────
  async function handleDeleteAll() {
    setDeleteBusy(true);
    try {
      for (const l of links) { await db.entities.ProtectedLink.delete(l.id); }
      setLinks([]);
      toast.success("◈ Liens supprimés — Les événements de traçabilité sont conservés (intégrité de la chaîne de preuve)");
    } catch { toast.error("Erreur lors de la suppression"); }
    setDeleteBusy(false);
    setDeleteModal(false);
  }

  // ─── Suppression d'une protection individuelle ────────────────────────────
  // Révocation immédiate (fonction auparavant absente de l'interface alors que le lecteur la gère)
  async function toggleRevoke(link) {
    const revoke = !link.is_revoked;
    if (revoke && !window.confirm("Révoquer ce lien ? Le lecteur perdra immédiatement l'accès au document.")) return;
    try {
      const updated = await db.entities.ProtectedLink.update(link.id, {
        is_revoked: revoke,
        revocation_message: revoke ? "Ce lien a été révoqué par son propriétaire." : "",
      });
      setLinks((p) => p.map((l) => (l.id === link.id ? { ...l, ...updated } : l)));
      toast.success(revoke ? "● Lien révoqué" : "● Lien réactivé");
    } catch (err) {
      toast.error(err?.message || "Action impossible");
    }
  }

  async function handleDeleteLink() {
    if (!deleteLinkModal) return;
    setDeleteLinkBusy(true);
    try {
      await db.entities.ProtectedLink.delete(deleteLinkModal);
      setLinks((p) => p.filter((l) => l.id !== deleteLinkModal));
      toast.success("◈ Protection supprimée — Les événements de traçabilité sont conservés (intégrité de la chaîne de preuve)");
    } catch { toast.error("Erreur lors de la suppression"); }
    setDeleteLinkBusy(false);
    setDeleteLinkModal(null);
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <p className="label-tech mb-2">◈ JOURNAL DES PROTECTIONS</p>
          <h1 className="font-display text-[24px] md:text-[28px]" style={{ color: "var(--text-primary)" }}>HISTORIQUE DES PROTECTIONS</h1>
          <p className="font-body text-[13px] mt-2 max-w-2xl" style={{ color: "var(--text-secondary)" }}>
            Chaque protection est tracée ici avec la combinaison, la géolocalisation et les détails précis de l'appareil des lecteurs.
          </p>
        </div>
        {links.length > 0 && (
          <button
            onClick={() => setDeleteModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 font-display text-[11px] uppercase tracking-[0.1em] transition-colors"
            style={{ background: "var(--crimson-bg)", color: "var(--crimson)", border: "1px solid var(--crimson)", borderRadius: 3 }}>
            <Trash2 size={13} /> SUPPRIMER L'HISTORIQUE
          </button>
        )}
      </div>

      <div className="rv-card">
        <div className="px-4 md:px-5 py-3 flex items-center justify-between" style={{ borderBottom: "1px solid var(--rv-border)" }}>
          <div className="label-tech">◈ {links.length} PROTECTION{links.length > 1 ? "S" : ""} ENREGISTRÉE{links.length > 1 ? "S" : ""}</div>
        </div>

        {loading ? (
          <div className="p-10 text-center font-display text-[12px] uppercase tracking-[0.15em] animate-blink" style={{ color: "var(--text-muted)" }}>◈ CHARGEMENT...</div>
        ) : links.length === 0 ? (
          <div className="p-10 text-center">
            <div className="font-display text-[12px] uppercase tracking-[0.2em] mb-2" style={{ color: "var(--text-muted)" }}>── AUCUNE PROTECTION ──</div>
            <p className="font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>Protégez votre premier document depuis la page Fichiers.</p>
          </div>
        ) : (
          <div className="divide-y" style={{ borderColor: "var(--rv-border)" }}>
            {links.map((link) => {
              const file = getFile(link.file_id);
              const cfg = link.config || {};
              const recipientName = cfg.recipient_name || [cfg.recipient_first_name, cfg.recipient_last_name].filter(Boolean).join(" ") || "";
              const recipientEmail = cfg.recipient_email || "";
              const rawCombo = Array.isArray(cfg.fingerprint_sequence) ? cfg.fingerprint_sequence.join("") : (file?.steg_sequence || "");
              const collab = sharedFileMap?.[link.file_id];
              const canViewCombo = !collab || (collab.permissions?.can_view_combination !== false);
              const combo = canViewCombo ? rawCombo : (rawCombo ? rawCombo.replace(/./g, "•") : "");
              const isVisible = showCombo[link.id];
              const isExp = expanded[link.id];
              const views = getLinkViews(link.id);

              return (
                <div key={link.id} className="p-4 md:p-5 group">
                  <div className="flex items-start gap-4">
                    <div className="flex items-center justify-center flex-shrink-0 mt-1"
                      style={{ width: 36, height: 36, background: "var(--gold-subtle)", border: "1px solid var(--rv-border)", borderRadius: 3, color: "var(--gold-dark)" }}>
                      <Shield size={16} />
                    </div>
                    <div className="flex-1 min-w-0">
                      {/* Document */}
                      <div className="flex items-center gap-2 mb-1">
                        <FileText size={13} style={{ color: "var(--gold-dark)" }} />
                        <span className="font-body text-[14px]" style={{ color: "var(--text-primary)" }}>{file?.display_name || "Document supprimé"}</span>
                      </div>

                      {/* Destinataire + date */}
                      <div className="flex items-center gap-2 md:gap-4 flex-wrap mt-1 font-display text-[11px] uppercase tracking-[0.08em]" style={{ color: "var(--text-secondary)" }}>
                        {recipientName && <span className="inline-flex items-center gap-1"><User size={11} /> {recipientName}</span>}
                        {recipientEmail && <span className="inline-flex items-center gap-1"><Mail size={11} /> {recipientEmail}</span>}
                        <span className="inline-flex items-center gap-1"><Clock size={11} /> {new Date(link.created_date).toLocaleString("fr-FR")}</span>
                      </div>

                      {/* Combinaison forensique */}
                      {combo && (
                        <div className="mt-2 flex items-center gap-2">
                          <span className="label-tech" style={{ color: "var(--text-muted)" }}>COMBINAISON :</span>
                          <code className="font-display text-[12px]" style={{ color: "var(--text-primary)", letterSpacing: "0.15em" }}>
                            {isVisible ? combo : "••••••••••••"}
                          </code>
                          <button onClick={() => toggleCombo(link.id)} className="p-1" style={{ color: "var(--gold-dark)" }}>
                            {isVisible ? <EyeOff size={12} /> : <Eye size={12} />}
                          </button>
                          <button onClick={() => { navigator.clipboard.writeText(combo); toast.success("● COMBINAISON COPIÉE"); }} className="p-1" style={{ color: "var(--gold-dark)" }}>
                            <Copy size={12} />
                          </button>
                        </div>
                      )}

                      {/* Statut */}
                      <div className="mt-2 flex items-center gap-3 flex-wrap">
                        <span className="label-tech px-2 py-0.5"
                          style={{ background: link.is_revoked ? "var(--crimson)" : "var(--emerald)", color: "#fff", borderRadius: 2, fontSize: 9 }}>
                          {link.is_revoked ? "RÉVOQUÉ" : "ACTIF"}
                        </span>
                        <span className="label-tech" style={{ color: "var(--text-muted)" }}>{link.view_count || 0}{link.config?.max_views > 0 ? ` / ${link.config.max_views}` : ""} consultation(s)</span>
                        <button onClick={() => toggleRevoke(link)} className="label-tech px-2 py-0.5 transition-opacity hover:opacity-80"
                          style={{ border: `1px solid ${link.is_revoked ? "var(--emerald)" : "var(--crimson)"}`, color: link.is_revoked ? "var(--emerald)" : "var(--crimson)", borderRadius: 2, fontSize: 9, background: "transparent", cursor: "pointer" }}>
                          {link.is_revoked ? "RÉACTIVER" : "RÉVOQUER"}
                        </button>
                        {link.expires_at && (
                          <span className="label-tech" style={{ color: new Date(link.expires_at) < new Date() ? "var(--crimson)" : "var(--text-muted)" }}>
                            {new Date(link.expires_at) < new Date() ? "EXPIRÉ" : `Expire le ${new Date(link.expires_at).toLocaleDateString("fr-FR")}`}
                          </span>
                        )}
                      </div>

                      {/* Bouton voir consultations */}
                      {views.length > 0 && (
                        <button onClick={() => toggleExpand(link.id)}
                          className="mt-3 inline-flex items-center gap-1.5 font-display text-[10px] uppercase tracking-[0.15em] px-3 py-1.5 transition-colors"
                          style={{ background: isExp ? "var(--gold-subtle)" : "var(--bg-input)", border: `1px solid ${isExp ? "var(--border-strong)" : "var(--border-input)"}`, borderRadius: 3, color: "var(--gold-dark)" }}>
                          {isExp ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
                          {views.length} CONSULTATION{views.length > 1 ? "S" : ""} — VOIR DÉTAILS
                        </button>
                      )}

                      {/* Détails des consultations enrichis */}
                      {isExp && views.length > 0 && (
                        <div className="mt-3 space-y-2">
                          {views.map((v) => {
                            const fp = v.device_fp || {};
                            const device = fp.device || "Appareil inconnu";
                            const browser = fp.browser || "Navigateur inconnu";
                            const brand = fp.brand || "";
                            const model = fp.model || "";
                            const os = fp.os || "";
                            const deviceType = fp.deviceType || "desktop";

                            return (
                              <div key={v.id} className="p-3 rounded" style={{ background: "var(--bg-base)", border: "1px solid var(--rv-border)" }}>
                                {/* Ligne 1 : Appareil + Navigateur */}
                                <div className="flex items-center gap-2 flex-wrap mb-2">
                                  <span className="inline-flex items-center gap-1.5 font-display text-[10px] uppercase tracking-[0.1em] px-2 py-1"
                                    style={{ background: "var(--gold-subtle)", border: "1px solid var(--border-strong)", borderRadius: 2, color: "var(--text-primary)" }}>
                                    <DeviceIcon deviceType={deviceType} />
                                    {device}
                                  </span>
                                  <span className="inline-flex items-center gap-1.5 font-display text-[10px] uppercase tracking-[0.1em] px-2 py-1"
                                    style={{ background: "var(--bg-elevated)", borderRadius: 2, color: "var(--text-secondary)" }}>
                                    <Globe size={10} /> {browser}
                                  </span>
                                </div>

                                {/* Ligne 2 : Marque + Modèle + OS (si enrichi) */}
                                {(brand || os) && (
                                  <div className="flex items-center gap-2 flex-wrap mb-2">
                                    {brand && (
                                      <span className="font-display text-[10px] uppercase tracking-[0.1em] px-2 py-1"
                                        style={{ background: "var(--bg-elevated)", borderRadius: 2, color: "var(--gold-dark)" }}>
                                        MARQUE : {brand}{model ? ` · ${model}` : ""}
                                      </span>
                                    )}
                                    {os && (
                                      <span className="font-display text-[10px] uppercase tracking-[0.1em] px-2 py-1"
                                        style={{ background: "var(--bg-elevated)", borderRadius: 2, color: "var(--text-secondary)" }}>
                                        SYSTÈME : {os}
                                      </span>
                                    )}
                                  </div>
                                )}

                                {/* Ligne 3 : Géo + IP + Date */}
                                <div className="flex items-center gap-2 flex-wrap">
                                  {(v.city || v.country) && (
                                    <span className="inline-flex items-center gap-1.5 font-display text-[10px] uppercase tracking-[0.1em] px-2 py-1"
                                      style={{ background: "var(--bg-elevated)", borderRadius: 2, color: "var(--text-secondary)" }}>
                                      <MapPin size={10} /> {[v.city, v.country].filter(Boolean).join(", ")}
                                    </span>
                                  )}
                                  {v.ip_address && (
                                    <span className="font-mono text-[10px] px-2 py-1"
                                      style={{ background: "var(--bg-elevated)", borderRadius: 2, color: "var(--text-muted)" }}>
                                      IP : {v.ip_address}
                                    </span>
                                  )}
                                  <span className="md:ml-auto font-display text-[10px] uppercase tracking-[0.1em] w-full md:w-auto" style={{ color: "var(--text-muted)" }}>
                                    <Clock size={10} className="inline mr-1" />{new Date(v.created_date).toLocaleString("fr-FR")}
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Bouton suppression individuelle */}
                    <button
                      onClick={() => setDeleteLinkModal(link.id)}
                      className="opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity p-1.5 rounded flex-shrink-0"
                      style={{ color: "var(--crimson)", background: "var(--crimson-bg)", marginTop: 2 }}
                      title="Supprimer cette protection de l'historique">
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal de sécurité pour suppression totale */}
      {deleteModal && (
        <HistoryDeleteModal
          onConfirm={handleDeleteAll}
          onCancel={() => setDeleteModal(false)}
          busy={deleteBusy}
          title="SUPPRESSION DE L'HISTORIQUE"
          warningText="Cette action supprimera définitivement tout l'historique. Irréversible."
        />
      )}

      {/* Modal de sécurité pour suppression individuelle */}
      {deleteLinkModal && (
        <HistoryDeleteModal
          onConfirm={handleDeleteLink}
          onCancel={() => setDeleteLinkModal(null)}
          busy={deleteLinkBusy}
          title="SUPPRESSION DE LA PROTECTION"
          warningText="Cette protection et ses consultations seront supprimées définitivement. Irréversible."
        />
      )}
    </div>
  );
}