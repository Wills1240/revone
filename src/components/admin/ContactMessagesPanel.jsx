import { db } from '@/api/client';
import { LOCALE } from "@/i18n";

import { useState, useEffect } from "react";

import { toast } from "sonner";
import { confirmAction } from "@/lib/confirmDialog";
import { Mail, Trash2, MailOpen, Reply, Archive, Loader2 } from "lucide-react";
import { tr } from "@/i18n";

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
      toast.error(tr("Erreur lors du chargement des messages"));
    }
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  async function markStatus(id, status) {
    try {
      await db.entities.ContactMessage.update(id, { status });
      load();
      toast.success(tr("Statut mis à jour"));
    } catch {
      toast.error(tr("Erreur"));
    }
  }

  async function deleteMessage(id) {
    const ok = await confirmAction({
      title: tr("SUPPRIMER LE MESSAGE"),
      message: tr("Ce message sera définitivement supprimé."),
      confirmLabel: tr("SUPPRIMER"),
      variant: "danger",
    });
    if (!ok) return;
    try {
      await db.entities.ContactMessage.delete(id);
      setMessages((p) => p.filter((m) => m.id !== id));
      toast.success(tr("Message supprimé"));
    } catch {
      toast.error(tr("Erreur"));
    }
  }

  async function deleteAll() {
    const ok = await confirmAction({
      title: tr("SUPPRIMER TOUS LES MESSAGES"),
      message: tr("Tous les messages seront définitivement supprimés."),
      detail: tr("Cette action est irréversible."),
      confirmLabel: tr("TOUT SUPPRIMER"),
      variant: "danger",
    });
    if (!ok) return;
    try {
      for (const m of messages) { await db.entities.ContactMessage.delete(m.id); }
      setMessages([]);
      toast.success(tr("Tous les messages supprimés"));
    } catch {
      toast.error(tr("Erreur"));
    }
  }

  const filtered = filter === "all" ? messages : messages.filter((m) => m.status === filter);
  const newCount = messages.filter((m) => m.status === "new").length;

  const statusConfig = {
    new: { label: tr("NOUVEAU"), color: "var(--gold-dark)", bg: "var(--gold-subtle)" },
    read: { label: tr("LU"), color: "var(--ice)", bg: "var(--ice-bg)" },
    replied: { label: tr("RÉPONDU"), color: "var(--emerald)", bg: "var(--emerald-bg)" },
    archived: { label: tr("ARCHIVÉ"), color: "var(--text-muted)", bg: "var(--bg-surface)" },
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          {["all", "new", "read", "replied", "archived"].map((f) => (
            <button key={f} onClick={() => setFilter(f)}
              className="font-display text-[10px] uppercase tracking-[0.1em] px-3 py-1.5 transition-colors"
              style={{
                background: filter === f ? "var(--gold-subtle)" : "var(--fill-input)",
                boxShadow: filter === f ? "inset 0 0 0 1.5px var(--gold)" : "none",
                borderRadius: "var(--r-sm)",
                color: filter === f ? "var(--gold-dark)" : "var(--text-muted)",
              }}>
              {f === "all" ? tr("TOUS") : statusConfig[f]?.label || f}
              {f === "new" && newCount > 0 && ` (${newCount})`}
            </button>
          ))}
        </div>
        {messages.length > 0 && (
          <button onClick={deleteAll} className="font-display text-[10px] uppercase tracking-[0.1em] px-3 py-1.5 transition-colors"
            style={{ background: "var(--crimson-bg)", borderRadius: "var(--r-sm)", color: "var(--crimson)" }}>
            <Trash2 size={11} className="inline me-1" />{" "}{tr("TOUT SUPPRIMER")}</button>
        )}
      </div>

      {loading ? (
        <div className="p-10 text-center">
          <Loader2 size={24} className="animate-spin mx-auto" style={{ color: "var(--gold)" }} />
        </div>
      ) : filtered.length === 0 ? (
        <div className="rv-card p-10 text-center">
          <Mail size={24} style={{ color: "var(--text-muted)", margin: "0 auto 8px" }} />
          <div className="font-display text-[12px] uppercase tracking-[0.2em]" style={{ color: "var(--text-muted)" }}>{tr("AUCUN MESSAGE")}</div>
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
                        style={{ background: st.bg, color: st.color, borderRadius: "var(--r-pill)" }}>
                        {st.label}
                      </span>
                      {m.subject && <span className="font-body text-[13px]" style={{ color: "var(--text-primary)" }}>{m.subject}</span>}
                    </div>
                    <div className="font-body text-[14px]" style={{ color: "var(--text-primary)" }}>{m.name}</div>
                    <div className="font-display text-[10px] uppercase tracking-[0.1em] mt-0.5" style={{ color: "var(--text-muted)" }}>
                      {m.email}, {new Date(m.created_date).toLocaleString(LOCALE)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 flex-shrink-0">
                    {m.status === "new" && (
                      <button onClick={() => markStatus(m.id, "read")} title={tr("Marquer comme lu")}
                        className="p-2 transition-colors hover:bg-[var(--bg-surface)]" style={{ color: "var(--ice)", borderRadius: "var(--r-sm)" }}>
                        <MailOpen size={14} />
                      </button>
                    )}
                    <button onClick={() => markStatus(m.id, "replied")} title={tr("Marquer comme répondu")}
                      className="p-2 transition-colors hover:bg-[var(--emerald-bg)]" style={{ color: "var(--emerald)", borderRadius: "var(--r-sm)" }}>
                      <Reply size={14} />
                    </button>
                    <button onClick={() => markStatus(m.id, "archived")} title={tr("Archiver")}
                      className="p-2 transition-colors hover:bg-[var(--bg-surface)]" style={{ color: "var(--text-muted)", borderRadius: "var(--r-sm)" }}>
                      <Archive size={14} />
                    </button>
                    <button onClick={() => deleteMessage(m.id)} title={tr("Supprimer")}
                      className="p-2 transition-colors hover:bg-[var(--crimson-bg)]" style={{ color: "var(--crimson)", borderRadius: "var(--r-sm)" }}>
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
                <div className="rv-inset p-3 font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>
                  {m.message}
                </div>
                {m.email && (
                  <a href={`mailto:${m.email}`} className="inline-flex items-center gap-1.5 mt-2 font-display text-[10px] uppercase tracking-[0.1em]"
                    style={{ color: "var(--gold-dark)" }}>
                    <Mail size={11} />{" "}{tr("RÉPONDRE PAR EMAIL")}</a>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}