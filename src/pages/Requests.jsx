import { db } from '@/api/client';

import { useEffect, useState } from "react";

import { toast } from "sonner";
import { Inbox, Mail, Clock, Check, X, Trash2, KeyRound, Copy } from "lucide-react";
import { useCollaboratorFiles } from "@/hooks/useCollaboratorFiles";

// ─── Génère un code alphanumérique aléatoire ──────────────────────────────────
// ─── Modal de confirmation de suppression ─────────────────────────────────────
function DeleteConfirmModal({ target, onConfirm, onCancel, busy }) {
  const labels = {
    one: "Supprimer cette demande",
    all: "Supprimer TOUTES les demandes",
  };
  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-6"
      style={{ background: "rgba(0,0,0,0.65)" }}>
      <div className="rv-card p-6 max-w-sm w-full" style={{ background: "var(--bg-elevated)" }}>
        <div className="flex items-center justify-between mb-4">
          <div className="label-tech" style={{ color: "var(--crimson)" }}>◈ CONFIRMATION</div>
          <button onClick={onCancel} style={{ color: "var(--text-muted)" }}><X size={18} /></button>
        </div>
        <div className="p-3 mb-4 rounded" style={{ background: "var(--crimson-bg)", border: "1px solid var(--crimson)" }}>
          <p className="font-body text-[13px]" style={{ color: "var(--crimson)" }}>{labels[target] || labels.one}</p>
        </div>
        <p className="font-body text-[13px] mb-5" style={{ color: "var(--text-secondary)" }}>
          Cette action est <strong>irréversible</strong>.
        </p>
        <div className="flex gap-3">
          <button onClick={onConfirm} disabled={busy}
            className="flex-1 px-4 py-2 font-display text-[11px] uppercase tracking-[0.1em]"
            style={{ background: "var(--crimson)", color: "#fff", border: "none", borderRadius: 3, opacity: busy ? 0.7 : 1 }}>
            {busy ? "SUPPRESSION…" : "◈ CONFIRMER"}
          </button>
          <button onClick={onCancel} disabled={busy} className="flex-1 btn-secondary">ANNULER</button>
        </div>
      </div>
    </div>
  );
}

// ─── Modal d'affichage du code généré (après approbation automatique) ────────
function ApproveModal({ request, code, emailed, onClose }) {
  const [copied, setCopied] = useState(false);

  function copyCode() {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-6"
      style={{ background: "rgba(0,0,0,0.65)" }}>
      <div className="rv-card p-6 max-w-sm w-full" style={{ background: "var(--bg-elevated)" }}>
        <div className="flex items-center justify-between mb-4">
          <div>
            <div className="label-tech" style={{ color: "var(--emerald)" }}>◈ DEMANDE APPROUVÉE</div>
            <h2 className="font-display text-[16px] mt-1" style={{ color: "var(--text-primary)" }}>CODE D'AUTORISATION</h2>
          </div>
          <button onClick={onClose} style={{ color: "var(--text-muted)" }}><X size={18} /></button>
        </div>

        <div className="p-4 mb-4 rounded text-center" style={{ background: "var(--gold-subtle)", border: "1px solid var(--border-strong)" }}>
          <div className="label-tech mb-2" style={{ color: "var(--text-muted)" }}>CODE GÉNÉRÉ (NON RÉAFFICHABLE)</div>
          <div className="font-display text-[24px] tracking-[0.3em]" style={{ color: "var(--text-primary)", letterSpacing: "0.4em" }}>
            {code}
          </div>
          <button onClick={copyCode}
            className="mt-3 inline-flex items-center gap-2 px-3 py-1.5 font-display text-[10px] uppercase tracking-[0.1em] transition-colors"
            style={{ background: copied ? "var(--emerald)" : "var(--bg-elevated)", color: copied ? "#fff" : "var(--text-secondary)", border: "1px solid var(--rv-border)", borderRadius: 3 }}>
            <Copy size={11} /> {copied ? "COPIÉ !" : "COPIER LE CODE"}
          </button>
        </div>

        <div className="p-3 mb-4 rounded" style={{ background: "var(--bg-base)", border: "1px solid var(--rv-border)" }}>
          <p className="font-body text-[12px]" style={{ color: "var(--text-secondary)" }}>
            <strong>Pour :</strong> {request?.requester_name || request?.requester_email}<br />
            <strong>Email :</strong> {request?.requester_email}<br />
            {request?.message && <><strong>Motif :</strong> {request.message}</>}
          </p>
        </div>

        <p className="font-body text-[12px] mb-4" style={{ color: "var(--text-muted)" }}>
          {emailed ? <>Le code a été <strong>envoyé par e-mail</strong> au demandeur. </> : <>Transmettez ce code au demandeur (l'e-mail automatique n'a pas pu être livré). </>}Il le saisira dans le visualiseur. Ce code est lié à cette demande et limité dans le temps ; il ne s'affiche qu'<strong>une seule fois</strong>.
        </p>

        <button onClick={onClose} className="btn-primary w-full">
          <span>◈ FERMER</span>
        </button>
      </div>
    </div>
  );
}

export default function Requests() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("pending");
  const [deleteModal, setDeleteModal] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [approveModal, setApproveModal] = useState(null);
  const [approveBusy, setApproveBusy] = useState(false);
  const { me, collaboratedLinkIds, collabLinkToFileMap, sharedFileMap } = useCollaboratorFiles();

  async function load(silent = false) {
    if (!silent) setLoading(true);
    try {
      const data = await db.entities.AccessRequest.list("-created_date", 200);
      setItems(data);
    } catch (err) {
      console.error('Requests load error:', err);
    }
    if (!silent) setLoading(false);
  }

  useEffect(() => {
    load();
    const interval = setInterval(() => load(true), 20000);
    return () => clearInterval(interval);
  }, []);

  // Filter: show only requests for owned or collaborated links
  const visibleItems = me
    ? items.filter((r) =>
        r.owner_id === me.id || collaboratedLinkIds.includes(r.link_id)
      )
    : items;

  async function reject(r) {
    try {
      await db.requests.reject(r.id);
      toast.success("● Demande rejetée");
    } catch (err) { toast.error(err?.message || "Action impossible"); }
    load();
  }

  // Approbation : le serveur génère le code (haché en base), journalise, et l'envoie au demandeur par e-mail
  async function openApprove(r) {
    setApproveBusy(true);
    try {
      const { code, emailed } = await db.requests.approve(r.id);
      setApproveModal({ request: r, code, emailed });
      load();
    } catch (err) {
      toast.error(err?.message || "Erreur lors de l'approbation");
    }
    setApproveBusy(false);
  }

  async function handleDelete() {
    if (!deleteModal) return;
    setDeleteBusy(true);
    const { target, id } = deleteModal;
    try {
      if (target === "one" && id) {
        await db.entities.AccessRequest.delete(id);
        setItems((p) => p.filter((r) => r.id !== id));
        toast.success("◈ Demande supprimée");
      } else if (target === "all") {
        for (const r of visibleItems) { await db.entities.AccessRequest.delete(r.id); }
        setItems((p) => p.filter((r) => !visibleItems.find((v) => v.id === r.id)));
        toast.success("◈ Toutes les demandes supprimées");
      }
    } catch { toast.error("Erreur lors de la suppression"); }
    setDeleteBusy(false);
    setDeleteModal(null);
  }

  const filtered = visibleItems.filter((r) => filter === "all" ? true : r.status === filter);
  const pendingCount = visibleItems.filter((r) => r.status === "pending").length;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <p className="label-tech mb-2">◈ FLUX DE DEMANDES D'ACCÈS</p>
          <h1 className="font-display text-[24px] md:text-[28px]" style={{ color: "var(--text-primary)" }}>DEMANDES D'ACCÈS</h1>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="font-display text-[12px] uppercase tracking-[0.1em]" style={{ color: "var(--text-muted)" }}>{pendingCount} EN ATTENTE</div>
          {items.length > 0 && (
            <button
              onClick={() => setDeleteModal({ target: "all" })}
              className="inline-flex items-center gap-1.5 px-3 py-2 font-display text-[10px] uppercase tracking-[0.1em]"
              style={{ background: "var(--crimson)", color: "#fff", border: "none", borderRadius: 3 }}>
              <Trash2 size={11} /> TOUT SUPPRIMER
            </button>
          )}
        </div>
      </div>

      <div className="flex gap-2 flex-wrap">
        {["pending", "approved", "rejected", "all"].map((f) => (
          <button key={f} onClick={() => setFilter(f)}
            className="px-4 py-2 font-display text-[11px] uppercase tracking-[0.1em] transition-colors"
            style={{ background: filter === f ? "var(--text-primary)" : "transparent", color: filter === f ? "var(--bg-base)" : "var(--text-secondary)", border: "1px solid var(--rv-border)", borderRadius: 3 }}>
            {f === "pending" ? "EN ATTENTE" : f === "approved" ? "APPROUVÉES" : f === "rejected" ? "REJETÉES" : "TOUTES"}
          </button>
        ))}
      </div>

      <div className="rv-card">
        {loading ? (
          <div className="p-8 text-center label-tech" style={{ color: "var(--text-muted)" }}>◈ CHARGEMENT...</div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center">
            <Inbox size={32} style={{ color: "var(--text-muted)", margin: "0 auto 12px" }} />
            <p className="font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>
              Aucune demande {filter === "pending" ? "en attente" : ""} pour le moment.
            </p>
          </div>
        ) : (
          <ul>
            {filtered.map((r) => (
              <li key={r.id} className="p-4 md:p-5 group"
                style={{ borderBottom: "1px solid var(--rv-border)", borderLeft: `3px solid ${r.status === "pending" ? "var(--gold)" : r.status === "approved" ? "var(--emerald)" : "var(--crimson)"}` }}>
                <div className="flex items-start justify-between gap-4 flex-wrap">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-2">
                      <Mail size={14} style={{ color: "var(--gold-dark)" }} />
                      <span className="font-display text-[14px]" style={{ color: "var(--text-primary)" }}>{r.requester_email}</span>
                      {r.requester_name && <span className="font-body text-[12px]" style={{ color: "var(--text-secondary)" }}>· {r.requester_name}</span>}
                      <span className="label-tech px-2 py-0.5"
                        style={{ background: r.status === "pending" ? "var(--gold)" : r.status === "approved" ? "var(--emerald)" : "var(--crimson)", color: "#fff", borderRadius: 2, fontSize: 9 }}>
                        {r.status === "pending" ? "EN ATTENTE" : r.status === "approved" ? "APPROUVÉE" : "REJETÉE"}
                      </span>
                    </div>
                    {r.message && <p className="font-body text-[13px] mb-2 italic" style={{ color: "var(--text-secondary)" }}>« {r.message} »</p>}

                    {/* Afficher le code émis si approuvée */}
                    {r.status === "approved" && r.issued_code_id && (
                      <div className="inline-flex items-center gap-2 px-2 py-1 mb-2 rounded"
                        style={{ background: "var(--gold-subtle)", border: "1px solid var(--border-strong)" }}>
                        <KeyRound size={11} style={{ color: "var(--gold-dark)" }} />
                        <span className="font-display text-[11px] tracking-[0.2em]" style={{ color: "var(--text-primary)" }}>{r.issued_code_id}</span>
                        <button onClick={() => { navigator.clipboard.writeText(r.issued_code_id); toast.success("Code copié"); }}
                          className="p-0.5" style={{ color: "var(--gold-dark)" }}><Copy size={10} /></button>
                      </div>
                    )}

                    <div className="flex items-center gap-3 font-display text-[10px] uppercase tracking-[0.1em]" style={{ color: "var(--text-muted)" }}>
                      <span className="inline-flex items-center gap-1"><Clock size={11} /> {new Date(r.created_date).toLocaleString("fr-FR")}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {r.status === "pending" && (() => {
                      const isOwner = r.owner_id === me?.id;
                      const collabFileId = collabLinkToFileMap?.[r.link_id];
                      const canApprove = isOwner || (collabFileId && sharedFileMap?.[collabFileId]?.permissions?.can_approve_requests);
                      if (!canApprove) return null;
                      return (
                        <>
                          <button onClick={() => openApprove(r)} disabled={approveBusy} className="btn-primary inline-flex items-center gap-2">
                            <Check size={12} style={{ position: "relative", zIndex: 1 }} /><span>{approveBusy ? "APPROBATION…" : "APPROUVER"}</span>
                          </button>
                          <button onClick={() => reject(r)} className="btn-secondary inline-flex items-center gap-2" style={{ color: "var(--crimson)" }}>
                            <X size={12} /> REJETER
                          </button>
                        </>
                      );
                    })()}
                    <button
                      onClick={() => setDeleteModal({ target: "one", id: r.id })}
                      className="opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity p-1.5 rounded"
                      style={{ color: "var(--crimson)", background: "var(--crimson-bg)" }}
                      title="Supprimer cette demande">
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {deleteModal && (
        <DeleteConfirmModal
          target={deleteModal.target}
          onConfirm={handleDelete}
          onCancel={() => setDeleteModal(null)}
          busy={deleteBusy}
        />
      )}

      {approveModal && (
        <ApproveModal
          request={approveModal.request}
          code={approveModal.code}
          emailed={approveModal.emailed}
          onClose={() => setApproveModal(null)}
        />
      )}
    </div>
  );
}