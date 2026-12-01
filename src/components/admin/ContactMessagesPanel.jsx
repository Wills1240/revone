import { db } from '@/api/client';

import { useState, useEffect } from "react";

import { toast } from "sonner";
import { confirmAction } from "@/lib/confirmDialog";
import { Mail, Trash2, MailOpen, Reply, Archive, Loader2, Clock } from "lucide-react";

export default function ContactMessagesPanel() {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");

  async function load() {
    setLoading(true);
    try {
      const msgs = await db.entities.ContactMessage.list("-created_date");
      setMessages(msgs);
    } catch {
      toast.error("Erreur lors du chargement des messages");
    }
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  async function markStatus(id, status) {
    try {
      await db.entities.ContactMessage.update(id, { status });
      load();
      toast.success("◈ Statut mis à jour");
    } catch {
      toast.error("Erreur");
    }
  }

  async function deleteMessage(id) {
    const ok = await confirmAction({
      title: "SUPPRIMER LE MESSAGE",
      message: "Ce message sera définitivement supprimé.",
      confirmLabel: "SUPPRIMER",
      variant: "danger",
    });
    if (!ok) return;
    try {
      await db.entities.ContactMessage.delete(id);
      setMessages((p) => p.filter((m) => m.id !== id));
      toast.success("◈ Message supprimé");
    } catch {
      toast.error("Erreur");
    }
  }

  async function deleteAll() {
    const ok = await confirmAction({
      title: "SUPPRIMER TOUS LES MESSAGES",
      message: "Tous les messages seront définitivement supprimés.",
      detail: "Cette action est irréversible.",
      confirmLabel: "TOUT SUPPRIMER",
      variant: "danger",
    });
    if (!ok) return;
    try {
      for (const m of messages) { await db.entities.ContactMessage.delete(m.id); }
      setMessages([]);
      toast.success("◈ Tous les messages supprimés");
    } catch {
      toast.error("Erreur");
    }
  }

  const filtered = filter === "all" ? messages : messages.filter((m) => m.status === filter);
  const newCount = messages.filter((m) => m.status === "new").length;

  const statusConfig = {
    new: { label: "NOUVEAU", color: "var(--gold-dark)", bg: "var(--gold-subtle)" },
    read: { label: "LU", color: "var(--ice)", bg: "var(--ice-bg)" },
    replied: { label: "RÉPONDU", color: "var(--emerald)", bg: "var(--emerald-bg)" },
    archived: { label: "ARCHIVÉ", color: "var(--text-muted)", bg: "var(--bg-surface)" },
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          {["all", "new", "read", "replied", "archived"].map((f) => (
            <button key={f} onClick={() => setFilter(f)}
              className="font-display text-[10px] uppercase tracking-[0.1em] px-3 py-1.5 transition-colors"
              style={{
                background: filter === f ? "var(--gold-subtle)" : "var(--bg-input)",
                border: `1px solid ${filter === f ? "var(--border-strong)" : "var(--border-input)"}`,
                borderRadius: 3,
                color: filter === f ? "var(--gold-dark)" : "var(--text-muted)",
              }}>
              {f === "all" ? "TOUS" : statusConfig[f]?.label || f}
              {f === "new" && newCount > 0 && ` (${newCount})`}
            </button>
          ))}
        </div>
        {messages.length > 0 && (
          <button onClick={deleteAll} className="font-display text-[10px] uppercase tracking-[0.1em] px-3 py-1.5 transition-colors"
            style={{ background: "var(--crimson-bg)", border: "1px solid var(--crimson)", borderRadius: 3, color: "var(--crimson)" }}>
            <Trash2 size={11} className="inline mr-1" /> TOUT SUPPRIMER
          </button>
        )}
      </div>

      {loading ? (
        <div className="p-10 text-center">
          <Loader2 size={24} className="animate-spin mx-auto" style={{ color: "var(--gold)" }} />
        </div>
      ) : filtered.length === 0 ? (
        <div className="rv-card p-10 text-center">
          <Mail size={24} style={{ color: "var(--text-muted)", margin: "0 auto 8px" }} />
          <div className="font-display text-[12px] uppercase tracking-[0.2em]" style={{ color: "var(--text-muted)" }}>── AUCUN MESSAGE ──</div>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((m) => {
            const st = statusConfig[m.status] || statusConfig.new;
            return (
              <div key={m.id} className="rv-card p-5">
                <div className="flex items-start justify-between gap-4 mb-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-display text-[10px] uppercase tracking-[0.1em] px-2 py-0.5"
                        style={{ background: st.bg, color: st.color, borderRadius: 2 }}>
                        {st.label}
                      </span>
                      {m.subject && <span className="font-body text-[13px]" style={{ color: "var(--text-primary)" }}>{m.subject}</span>}
                    </div>
                    <div className="font-body text-[14px]" style={{ color: "var(--text-primary)" }}>{m.name}</div>
                    <div className="font-display text-[10px] uppercase tracking-[0.1em] mt-0.5" style={{ color: "var(--text-muted)" }}>
                      {m.email} · {new Date(m.created_date).toLocaleString("fr-FR")}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 flex-shrink-0">
                    {m.status === "new" && (
                      <button onClick={() => markStatus(m.id, "read")} title="Marquer comme lu"
                        className="p-2 transition-colors hover:bg-[var(--bg-surface)]" style={{ color: "var(--ice)", borderRadius: 3 }}>
                        <MailOpen size={14} />
                      </button>
                    )}
                    <button onClick={() => markStatus(m.id, "replied")} title="Marquer comme répondu"
                      className="p-2 transition-colors hover:bg-[var(--emerald-bg)]" style={{ color: "var(--emerald)", borderRadius: 3 }}>
                      <Reply size={14} />
                    </button>
                    <button onClick={() => markStatus(m.id, "archived")} title="Archiver"
                      className="p-2 transition-colors hover:bg-[var(--bg-surface)]" style={{ color: "var(--text-muted)", borderRadius: 3 }}>
                      <Archive size={14} />
                    </button>
                    <button onClick={() => deleteMessage(m.id)} title="Supprimer"
                      className="p-2 transition-colors hover:bg-[var(--crimson-bg)]" style={{ color: "var(--crimson)", borderRadius: 3 }}>
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
                <div className="p-3 font-body text-[13px]" style={{ background: "var(--bg-base)", borderRadius: 3, color: "var(--text-secondary)" }}>
                  {m.message}
                </div>
                {m.email && (
                  <a href={`mailto:${m.email}`} className="inline-flex items-center gap-1.5 mt-2 font-display text-[10px] uppercase tracking-[0.1em]"
                    style={{ color: "var(--gold-dark)" }}>
                    <Mail size={11} /> RÉPONDRE PAR EMAIL
                  </a>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}