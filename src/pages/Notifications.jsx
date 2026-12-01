import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Bell, Trash2, CheckCheck, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { db } from "@/api/client";
import { isNotification, groupOf, GROUP_LABELS, routeFor, notifyChanged } from "@/lib/alertTypes";
import NotificationItem from "@/components/revone/NotificationItem";

const FILTERS = [["all", "TOUTES"], ["unread", "NON LUES"], ["request", "DEMANDES"], ["collaboration", "COLLABORATION"], ["authorization", "AUTORISATIONS"], ["activity", "ACTIVITÉ"]];

function dayLabel(d) {
  const t = new Date(d); const today = new Date(); const y = new Date(Date.now() - 86400000);
  if (t.toDateString() === today.toDateString()) return "AUJOURD'HUI";
  if (t.toDateString() === y.toDateString()) return "HIER";
  return t.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }).toUpperCase();
}

// Centre de notifications : tout ce qui n'est PAS un incident de sécurité (ceux-ci sont dans « Incidents »).
export default function Notifications() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");

  async function load(silent) {
    if (!silent) setLoading(true);
    try { setItems((await db.entities.Alert.list("-created_date", 500)).filter(isNotification)); } catch { /* ignoré */ }
    setLoading(false);
  }
  useEffect(() => { load(); const i = setInterval(() => load(true), 20000); return () => clearInterval(i); }, []);

  const unread = items.filter((a) => !a.is_read).length;
  const filtered = items.filter((a) => (filter === "all" ? true : filter === "unread" ? !a.is_read : groupOf(a) === filter));
  const groups = useMemo(() => {
    const m = new Map();
    for (const a of filtered) { const k = dayLabel(a.created_date); (m.get(k) || m.set(k, []).get(k)).push(a); }
    return [...m.entries()];
  }, [filtered]);

  async function open(a) {
    if (!a.is_read) { await db.entities.Alert.update(a.id, { is_read: true }).catch(() => {}); setItems((p) => p.map((x) => (x.id === a.id ? { ...x, is_read: true } : x))); notifyChanged(); }
    const to = routeFor(a); if (to) navigate(to);
  }
  async function readAll() {
    await Promise.all(items.filter((a) => !a.is_read).map((a) => db.entities.Alert.update(a.id, { is_read: true }).catch(() => {})));
    setItems((p) => p.map((a) => ({ ...a, is_read: true }))); notifyChanged(); toast.success("Toutes les notifications sont lues");
  }
  async function remove(e, a) {
    e.stopPropagation();
    try { await db.entities.Alert.delete(a.id); setItems((p) => p.filter((x) => x.id !== a.id)); notifyChanged(); } catch (err) { toast.error(err.message); }
  }
  async function clearRead() {
    const read = items.filter((a) => a.is_read);
    if (!read.length || !window.confirm(`Supprimer les ${read.length} notification(s) déjà lue(s) ?`)) return;
    await Promise.all(read.map((a) => db.entities.Alert.delete(a.id).catch(() => {})));
    setItems((p) => p.filter((a) => !a.is_read)); notifyChanged();
  }
  const count = (g) => items.filter((a) => groupOf(a) === g).length;

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between flex-wrap gap-3">
        <div>
          <p className="label-tech mb-2">◈ VIE DU COMPTE</p>
          <h1 className="font-display text-[24px] md:text-[28px]" style={{ color: "var(--text-primary)" }}>NOTIFICATIONS</h1>
          <p className="font-body text-[13px] mt-1" style={{ color: "var(--text-secondary)" }}>Demandes, validations de code, collaboration et activité de lecture.</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          {unread > 0 && <button onClick={readAll} className="btn-secondary inline-flex items-center gap-2 text-[11px]"><CheckCheck size={13} /> TOUT MARQUER LU</button>}
          {items.some((a) => a.is_read) && <button onClick={clearRead} className="btn-secondary inline-flex items-center gap-2 text-[11px]"><Trash2 size={13} /> SUPPRIMER LES LUES</button>}
        </div>
      </div>

      <Link to="/alerts" className="flex items-center gap-3 p-4 rv-card transition-colors hover:bg-[var(--bg-hover)]" style={{ borderLeft: "3px solid var(--crimson)" }}>
        <ShieldAlert size={18} style={{ color: "var(--crimson)" }} />
        <div className="flex-1">
          <div className="font-display text-[12px]" style={{ color: "var(--text-primary)" }}>Incidents de sécurité</div>
          <div className="font-body text-[12px]" style={{ color: "var(--text-secondary)" }}>Captures d'écran, copies, impressions sans code, tentatives d'accès suspectes : voir l'espace INCIDENTS.</div>
        </div>
        <span className="font-display text-[11px]" style={{ color: "var(--crimson)" }}>→</span>
      </Link>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[["TOTAL", items.length], ["NON LUES", unread], ["DEMANDES", count("request")], ["COLLABORATION", count("collaboration")]].map(([l, v]) => (
          <div key={l} className="rv-card p-5">
            <div className="label-tech mb-2" style={{ color: "var(--text-muted)" }}>{l}</div>
            <div className="font-display text-[28px]" style={{ color: l === "NON LUES" && v > 0 ? "var(--gold-dark)" : "var(--text-primary)" }}>{v}</div>
          </div>
        ))}
      </div>

      <div className="flex gap-2 flex-wrap">
        {FILTERS.map(([k, l]) => (
          <button key={k} onClick={() => setFilter(k)} className="px-4 py-2 font-display text-[11px] uppercase tracking-[0.1em] transition-colors"
            style={{ background: filter === k ? "var(--text-primary)" : "transparent", color: filter === k ? "var(--bg-base)" : "var(--text-secondary)", border: "1px solid var(--rv-border)", borderRadius: 3 }}>{l}</button>
        ))}
      </div>

      {loading ? <div className="rv-card p-8 text-center label-tech" style={{ color: "var(--text-muted)" }}>◈ CHARGEMENT…</div>
        : groups.length === 0 ? (
          <div className="rv-card p-14 text-center">
            <Bell size={32} className="mx-auto mb-3" style={{ color: "var(--text-muted)" }} />
            <p className="font-display text-[13px] mb-1" style={{ color: "var(--text-primary)" }}>AUCUNE NOTIFICATION</p>
            <p className="font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>{filter === "all" ? "Vous serez prévenu ici des demandes, validations et invitations." : `Rien dans « ${(FILTERS.find((f) => f[0] === filter) || [])[1]} ».`}</p>
          </div>
        ) : groups.map(([day, list]) => (
          <section key={day}>
            <div className="label-tech mb-2 px-1" style={{ color: "var(--text-muted)" }}>◈ {day}</div>
            <div className="rv-card overflow-hidden">
              {list.map((a) => (
                <NotificationItem key={a.id} a={a} onClick={() => open(a)}
                  right={<button onClick={(e) => remove(e, a)} className="opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity p-1.5" style={{ color: "var(--crimson)" }} title="Supprimer"><Trash2 size={13} /></button>} />
              ))}
            </div>
          </section>
        ))}
    </div>
  );
}
