import { db } from '@/api/client';

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import { AlertTriangle, CheckCircle2, Info, Bell, Eye, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { useCollaboratorFiles } from "@/hooks/useCollaboratorFiles";
import { isIncident, notifyChanged } from "@/lib/alertTypes";

function severityColor(s) {
  if (s === "critical") return "var(--crimson)";
  if (s === "warning") return "var(--gold)";
  return "var(--text-muted)";
}

function severityIcon(s) {
  if (s === "critical" || s === "warning") return <AlertTriangle size={18} />;
  return <Info size={18} />;
}

// ─── Modal de confirmation de suppression ─────────────────────────────────────
function DeleteConfirmModal({ target, onConfirm, onCancel, busy }) {
  const labels = {
    one: "Supprimer cet incident",
    unread: "Supprimer tous les incidents non lus",
    critical: "Supprimer tous les incidents critiques",
    all: "Supprimer TOUS les incidents",
  };
  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-6"
      style={{ background: "rgba(0,0,0,0.65)" }}>
      <div className="rv-card p-6 max-w-sm w-full" style={{ background: "var(--bg-elevated)" }}>
        <div className="flex items-center justify-between mb-4">
          <div className="label-tech" style={{ color: "var(--crimson)" }}>◈ CONFIRMATION DE SUPPRESSION</div>
          <button onClick={onCancel} style={{ color: "var(--text-muted)" }}><X size={18} /></button>
        </div>
        <div className="p-3 mb-4 rounded" style={{ background: "var(--crimson-bg)", border: "1px solid var(--crimson)" }}>
          <p className="font-body text-[13px]" style={{ color: "var(--crimson)" }}>
            {labels[target] || labels.one}
          </p>
        </div>
        <p className="font-body text-[13px] mb-5" style={{ color: "var(--text-secondary)" }}>
          Cette action est <strong>irréversible</strong>. Les données supprimées ne pourront pas être récupérées.
        </p>
        <div className="flex gap-3">
          <button onClick={onConfirm} disabled={busy}
            className="flex-1 px-4 py-2 font-display text-[11px] uppercase tracking-[0.1em] transition-colors"
            style={{ background: "var(--crimson)", color: "#fff", border: "none", borderRadius: 3, opacity: busy ? 0.7 : 1 }}>
            {busy ? "SUPPRESSION…" : "◈ CONFIRMER"}
          </button>
          <button onClick={onCancel} disabled={busy}
            className="flex-1 btn-secondary">
            ANNULER
          </button>
        </div>
      </div>
    </div>
  );
}

export default function Alerts() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [deleteModal, setDeleteModal] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const { me, collaboratedFileIds } = useCollaboratorFiles();

  async function load(silent = false) {
    if (!silent) setLoading(true);
    try {
      const data = await db.entities.Alert.list("-created_date", 200);
      setItems(data.filter(isIncident)); // les notifications (demandes, invitations…) ont leur propre espace
    } catch (err) {
      console.error('Alerts load error:', err);
    }
    if (!silent) setLoading(false);
  }

  useEffect(() => {
    load();
    const interval = setInterval(() => load(true), 20000);
    return () => clearInterval(interval);
  }, []);

  // Filter: show only alerts for owned or collaborated files
  const visibleItems = me
    ? items.filter((a) =>
        a.owner_id === me.id ||
        (a.file_id && collaboratedFileIds.includes(a.file_id))
      )
    : items;

  async function markRead(id) {
    await db.entities.Alert.update(id, { is_read: true });
    setItems((p) => p.map((a) => (a.id === id ? { ...a, is_read: true } : a)));
    notifyChanged();
  }

  async function markAllRead() {
    const unread = items.filter((a) => !a.is_read);
    for (const a of unread) { await db.entities.Alert.update(a.id, { is_read: true }); }
    setItems((p) => p.map((a) => ({ ...a, is_read: true })));
    notifyChanged();
    toast.success("Tous les incidents sont marqués comme lus");
  }

  async function handleDelete() {
    if (!deleteModal) return;
    setDeleteBusy(true);
    const { target, id } = deleteModal;

    try {
      if (target === "one" && id) {
        await db.entities.Alert.delete(id);
        setItems((p) => p.filter((a) => a.id !== id));
        toast.success("◈ Incident supprimé");
      } else if (target === "unread") {
        const toDelete = visibleItems.filter((a) => !a.is_read);
        for (const a of toDelete) { await db.entities.Alert.delete(a.id); }
        setItems((p) => p.filter((a) => a.id && !toDelete.find((d) => d.id === a.id)));
        toast.success(`◈ ${toDelete.length} incident(s) non lu(s) supprimé(s)`);
      } else if (target === "critical") {
        const toDelete = visibleItems.filter((a) => a.severity === "critical");
        for (const a of toDelete) { await db.entities.Alert.delete(a.id); }
        setItems((p) => p.filter((a) => a.id && !toDelete.find((d) => d.id === a.id)));
        toast.success(`◈ ${toDelete.length} incident(s) critique(s) supprimé(s)`);
      } else if (target === "all") {
        for (const a of visibleItems) { await db.entities.Alert.delete(a.id); }
        setItems((p) => p.filter((a) => !visibleItems.find((v) => v.id === a.id)));
        toast.success("◈ Tous les incidents supprimés");
      }
    } catch {
      toast.error("Erreur lors de la suppression");
    }
    notifyChanged();
    setDeleteBusy(false);
    setDeleteModal(null);
  }

  const filtered = visibleItems.filter((a) => {
    if (filter === "unread") return !a.is_read;
    if (filter === "critical") return a.severity === "critical";
    return true;
  });

  const unreadCount = visibleItems.filter((a) => !a.is_read).length;
  const criticalCount = visibleItems.filter((a) => a.severity === "critical").length;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <p className="label-tech mb-2">◈ SÉCURITÉ · FRAUDES ET TENTATIVES BLOQUÉES</p>
          <h1 className="font-display text-[24px] md:text-[28px]" style={{ color: "var(--text-primary)" }}>INCIDENTS</h1>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {unreadCount > 0 && (
            <button onClick={markAllRead} className="btn-secondary text-[11px]">✓ TOUT MARQUER LU</button>
          )}
          {items.length > 0 && (
            <div className="flex items-center gap-1">
              {unreadCount > 0 && (
                <button
                  onClick={() => setDeleteModal({ target: "unread" })}
                  className="inline-flex items-center gap-1.5 px-3 py-2 font-display text-[10px] uppercase tracking-[0.1em] transition-colors"
                  style={{ background: "var(--bg-elevated)", border: "1px solid var(--rv-border)", borderRadius: 3, color: "var(--text-secondary)" }}
                  title="Supprimer les non lus">
                  <Trash2 size={11} /> NON LUS
                </button>
              )}
              {criticalCount > 0 && (
                <button
                  onClick={() => setDeleteModal({ target: "critical" })}
                  className="inline-flex items-center gap-1.5 px-3 py-2 font-display text-[10px] uppercase tracking-[0.1em] transition-colors"
                  style={{ background: "var(--crimson-bg)", border: "1px solid var(--crimson)", borderRadius: 3, color: "var(--crimson)" }}
                  title="Supprimer les critiques">
                  <Trash2 size={11} /> CRITIQUES
                </button>
              )}
              <button
                onClick={() => setDeleteModal({ target: "all" })}
                className="inline-flex items-center gap-1.5 px-3 py-2 font-display text-[10px] uppercase tracking-[0.1em] transition-colors"
                style={{ background: "var(--crimson)", border: "1px solid var(--crimson)", borderRadius: 3, color: "#fff" }}
                title="Supprimer tous les incidents">
                <Trash2 size={11} /> TOUT SUPPRIMER
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <StatCard label="TOTAL" value={items.length} icon={<Bell size={16} />} />
        <StatCard label="NON LUS" value={unreadCount} icon={<Eye size={16} />} accent="var(--gold)" />
        <StatCard label="CRITIQUES" value={criticalCount} icon={<AlertTriangle size={16} />} accent="var(--crimson)" />
      </div>

      <div className="flex gap-2 flex-wrap">
        {["all", "unread", "critical"].map((f) => (
          <button key={f} onClick={() => setFilter(f)}
            className="px-4 py-2 font-display text-[11px] uppercase tracking-[0.1em] transition-colors"
            style={{ background: filter === f ? "var(--text-primary)" : "transparent", color: filter === f ? "var(--bg-base)" : "var(--text-secondary)", border: "1px solid var(--rv-border)", borderRadius: 3 }}>
            {f === "all" ? "TOUS" : f === "unread" ? "NON LUS" : "CRITIQUES"}
          </button>
        ))}
      </div>

      <div className="rv-card">
        {loading ? (
          <div className="p-8 text-center label-tech" style={{ color: "var(--text-muted)" }}>◈ CHARGEMENT...</div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center">
            <CheckCircle2 size={32} style={{ color: "var(--text-muted)", margin: "0 auto 12px" }} />
            <p className="font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>Aucun incident à signaler.</p>
            <p className="font-body text-[12px] mt-2" style={{ color: "var(--text-muted)" }}>Les demandes, invitations et validations sont dans les <a href="/notifications" style={{ color: "var(--gold-dark)" }}>notifications</a>.</p>
          </div>
        ) : (
          <ul>
            {filtered.map((a) => (
              <li key={a.id}
                onClick={() => { if (!a.is_read) markRead(a.id); }}
                className="p-4 md:p-5 cursor-pointer transition-colors hover:bg-[var(--bg-hover)] group"
                style={{ borderBottom: "1px solid var(--rv-border)", borderLeft: `3px solid ${severityColor(a.severity)}`, opacity: a.is_read ? 0.65 : 1 }}>
                <div className="flex items-start gap-4">
                  <div style={{ color: severityColor(a.severity), marginTop: 2 }}>{severityIcon(a.severity)}</div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <span className="font-display text-[13px]" style={{ color: "var(--text-primary)" }}>{a.title}</span>
                      <span className="label-tech px-2 py-0.5"
                        style={{ background: severityColor(a.severity), color: "#fff", borderRadius: 2, fontSize: 9 }}>
                        {(a.severity || "info").toUpperCase()}
                      </span>
                      {!a.is_read && <span style={{ width: 6, height: 6, borderRadius: 3, background: "var(--gold)" }} />}
                    </div>
                    {a.message && <p className="font-body text-[12px] mb-2" style={{ color: "var(--text-secondary)" }}>{a.message}</p>}
                    <p className="label-tech" style={{ color: "var(--text-muted)" }}>{new Date(a.created_date).toLocaleString("fr-FR")}</p>
                  </div>
                  {/* Bouton suppression individuelle */}
                  <button
                    onClick={(e) => { e.stopPropagation(); setDeleteModal({ target: "one", id: a.id }); }}
                    className="opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity p-1.5 rounded"
                    style={{ color: "var(--crimson)", background: "var(--crimson-bg)" }}
                    title="Supprimer cet incident">
                    <Trash2 size={13} />
                  </button>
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
    </div>
  );
}

function StatCard({ label, value, icon, accent }) {
  return (
    <div className="rv-card p-5">
      <div className="flex items-center justify-between mb-2">
        <span className="label-tech" style={{ color: "var(--text-muted)" }}>{label}</span>
        <span style={{ color: accent ?? "var(--text-secondary)" }}>{icon}</span>
      </div>
      <div className="font-display text-[28px]" style={{ color: accent ?? "var(--text-primary)" }}>{value}</div>
    </div>
  );
}