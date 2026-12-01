import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Bell } from "lucide-react";
import { db } from "@/api/client";
import { isNotification, routeFor, notifyChanged } from "@/lib/alertTypes";
import NotificationItem from "./NotificationItem";

// Cloche : notifications de la vie du compte (hors incidents de sécurité, qui ont leur propre espace).
export default function NotificationBell({ unread = 0 }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [tab, setTab] = useState("all");
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try { setItems((await db.entities.Alert.list("-created_date", 100)).filter(isNotification)); } catch { /* silencieux */ }
    setLoading(false);
  }, []);
  useEffect(() => { if (open) load(); }, [open, load]);

  async function openItem(a) {
    if (!a.is_read) { await db.entities.Alert.update(a.id, { is_read: true }).catch(() => {}); notifyChanged(); }
    setOpen(false);
    const to = routeFor(a); if (to) navigate(to);
  }
  async function readAll() {
    await Promise.all(items.filter((a) => !a.is_read).map((a) => db.entities.Alert.update(a.id, { is_read: true }).catch(() => {})));
    setItems((p) => p.map((a) => ({ ...a, is_read: true }))); notifyChanged();
  }
  const shown = (tab === "unread" ? items.filter((a) => !a.is_read) : items).slice(0, 8);

  return (
    <div className="relative">
      <button onClick={() => setOpen((v) => !v)} aria-label={`Notifications${unread ? ` (${unread} non lues)` : ""}`} className="relative flex items-center justify-center opacity-80 hover:opacity-100 transition-opacity" style={{ width: 36, height: 36 }}>
        <Bell size={19} style={{ color: "var(--text-secondary)" }} />
        {unread > 0 && (
          <span className="absolute font-display" style={{ top: 2, right: 0, minWidth: 16, height: 16, borderRadius: 8, padding: "0 4px", background: "var(--gold)", color: "var(--bg-base)", fontSize: 9, fontWeight: 700, lineHeight: "16px", textAlign: "center" }}>{unread > 99 ? "99+" : unread}</span>
        )}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="fixed md:absolute right-2 md:right-0 left-2 md:left-auto top-[60px] md:top-full md:mt-2 md:w-[400px] z-50 animate-fade-in overflow-hidden"
            style={{ background: "var(--bg-elevated)", border: "1px solid var(--rv-border)", borderRadius: 4, boxShadow: "var(--shadow-md)" }}>
            <div className="flex items-center justify-between px-4 py-3" style={{ borderBottom: "1px solid var(--rv-border)", background: "var(--bg-base)" }}>
              <div>
                <div className="label-tech" style={{ color: "var(--gold-dark)" }}>◈ NOTIFICATIONS</div>
                <div className="font-body text-[11px]" style={{ color: "var(--text-muted)" }}>{unread > 0 ? `${unread} non lue${unread > 1 ? "s" : ""}` : "Tout est à jour"}</div>
              </div>
              {unread > 0 && <button onClick={readAll} className="font-display text-[10px] uppercase tracking-[0.1em]" style={{ color: "var(--gold-dark)" }}>✓ TOUT LIRE</button>}
            </div>
            <div className="flex" style={{ borderBottom: "1px solid var(--rv-border)" }}>
              {[["all", "TOUTES"], ["unread", "NON LUES"]].map(([k, l]) => (
                <button key={k} onClick={() => setTab(k)} className="flex-1 py-2 font-display text-[10px] uppercase tracking-[0.12em]"
                  style={{ color: tab === k ? "var(--text-primary)" : "var(--text-muted)", borderBottom: tab === k ? "2px solid var(--gold)" : "2px solid transparent" }}>{l}</button>
              ))}
            </div>
            <div className="max-h-[420px] overflow-y-auto">
              {loading && items.length === 0 ? <div className="p-6 text-center label-tech" style={{ color: "var(--text-muted)" }}>◈ CHARGEMENT…</div>
                : shown.length === 0 ? (
                  <div className="p-10 text-center">
                    <Bell size={26} className="mx-auto mb-2" style={{ color: "var(--text-muted)" }} />
                    <p className="font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>{tab === "unread" ? "Aucune notification non lue." : "Aucune notification pour le moment."}</p>
                  </div>
                ) : shown.map((a) => <NotificationItem key={a.id} a={a} compact onClick={() => openItem(a)} />)}
            </div>
            <Link to="/notifications" onClick={() => setOpen(false)} className="block text-center py-3 font-display text-[11px] uppercase tracking-[0.12em]" style={{ color: "var(--gold-dark)", borderTop: "1px solid var(--rv-border)", background: "var(--bg-base)" }}>
              VOIR TOUTES LES NOTIFICATIONS →
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
