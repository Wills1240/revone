import { db } from '@/api/client';

import { useState, useEffect } from "react";

import { toast } from "sonner";
import { confirmAction } from "@/lib/confirmDialog";
import {
  Shield, Lock, Users, FileText, Link as LinkIcon, AlertTriangle,
  Loader2, Trash2, Search, Activity, Eye, EyeOff, UserCog,
  CheckCircle2, TrendingUp
} from "lucide-react";
import Logo from "@/components/revone/Logo";
import { useAuth } from "@/lib/AuthContext";
import SiteConfigPanel from "@/components/admin/SiteConfigPanel";
import ContactMessagesPanel from "@/components/admin/ContactMessagesPanel";
import PaymentMethodsPanel from "@/components/admin/PaymentMethodsPanel";
import AdminSecurityPanel from "@/components/admin/AdminSecurityPanel";
import SmtpPanel from "@/components/admin/SmtpPanel";
import PlatformPanel from "@/components/admin/PlatformPanel";
import { TabBar, SlideSwitch } from "@/components/revone/SlideTabs";
import { formatBytes } from "@/lib/format";

const ADMIN_TABS = [
  { value: "users", label: "UTILISATEURS" },
  { value: "platform", label: "PLATEFORME" },
  { value: "securite", label: "SÉCURITÉ" },
  { value: "config", label: "CONFIGURATION" },
  { value: "payments", label: "PAIEMENT" },
  { value: "smtp", label: "E-MAIL (SMTP)" },
  { value: "messages", label: "MESSAGES" },
];

export default function Admin() {
  const { user, isLoadingAuth } = useAuth();
  const [unlocked, setUnlocked] = useState(() => db.admin.hasGrant());
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [showCode, setShowCode] = useState(false);

  // L'état du droit d'administration est confirmé par le serveur (cookie HttpOnly), y compris après rechargement.
  useEffect(() => {
    if (!user || user.role !== 'admin') return;
    let alive = true;
    db.admin.grantStatus().then((g) => { if (alive) setUnlocked(!!g.active); }).catch(() => {});
    const onLocked = () => setUnlocked(false);
    window.addEventListener('revone:admin-locked', onLocked);
    return () => { alive = false; window.removeEventListener('revone:admin-locked', onLocked); };
  }, [user]);

  async function handleUnlock(e) {
    e.preventDefault();
    setVerifying(true);
    setError("");
    try {
      // Le code est vérifié par le serveur (haché, limité à 5 essais / 15 min) — jamais côté navigateur
      await db.admin.unlock(code.trim());
      setUnlocked(true);
      toast.success("◈ Accès administrateur autorisé");
    } catch (err) {
      setError(err?.message || "Code d'accès incorrect. Accès refusé.");
    }
    setVerifying(false);
  }

  if (isLoadingAuth) return null;
  if (user && user.role !== "admin") {
    return (
      <div className="min-h-screen flex items-center justify-center px-6" style={{ background: "var(--bg-base)" }}>
        <div className="w-full max-w-md text-center">
          <div className="flex justify-center mb-10"><Logo size={26} to="/" /></div>
          <Lock size={32} className="mx-auto mb-4" style={{ color: "var(--crimson)" }} />
          <h1 className="font-display text-[20px] mb-2" style={{ color: "var(--text-primary)" }}>ACCÈS RÉSERVÉ</h1>
          <p className="font-body text-[13px] mb-6" style={{ color: "var(--text-secondary)" }}>Votre compte n'a pas le rôle administrateur.</p>
          <a href="/dashboard" className="btn-secondary inline-flex">RETOUR AU TABLEAU DE BORD</a>
        </div>
      </div>
    );
  }

  if (!unlocked) {
    return (
      <div className="min-h-screen flex items-center justify-center px-6" style={{ background: "var(--bg-base)" }}>
        <div className="w-full max-w-md">
          <div className="flex justify-center mb-10"><Logo size={26} to="/" /></div>

          <div className="p-8" style={{ background: "var(--bg-elevated)", border: "2px solid var(--border-strong)", borderRadius: 4 }}>
            <div className="flex justify-center mb-6">
              <span className="inline-flex items-center gap-2 px-4 py-1.5 font-display text-[10px] uppercase tracking-[0.2em]"
                style={{ background: "var(--gold-subtle)", color: "var(--gold-dark)", border: "1px solid var(--border-strong)", borderRadius: 2 }}>
                ◈ ZONE ADMINISTRATIVE
              </span>
            </div>

            <div className="flex justify-center mb-6">
              <div className="inline-flex items-center justify-center w-16 h-16 rounded-full"
                style={{ background: "var(--gold-subtle)", border: "2px solid var(--gold)" }}>
                <Lock size={28} style={{ color: "var(--gold-dark)" }} />
              </div>
            </div>

            <h1 className="text-center font-display text-[22px] mb-1" style={{ color: "var(--text-primary)" }}>
              ESPACE ADMINISTRATEUR
            </h1>
            <p className="text-center font-body text-[13px] mb-8" style={{ color: "var(--text-secondary)" }}>
              Saisissez le code d'accès administrateur pour accéder au centre de contrôle de la plateforme.
            </p>

            <form onSubmit={handleUnlock} className="space-y-4">
              <div>
                <label className="label-tech block mb-2">CODE D'ACCÈS ADMINISTRATEUR</label>
                <div className="relative">
                  <input
                    required
                    type={showCode ? "text" : "password"}
                    value={code}
                    onChange={(e) => { setCode(e.target.value); setError(""); }}
                    className="rv-input text-center w-full"
                    style={{ letterSpacing: "0.4em", fontSize: 20, fontWeight: 700, paddingRight: 44 }}
                    placeholder="• • • • • •"
                    maxLength={64}
                    aria-label="Code d'accès administrateur"
                    autoComplete="off"
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => setShowCode(!showCode)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 transition-opacity hover:opacity-70"
                    style={{ color: "var(--text-muted)" }}
                    aria-label={showCode ? "Masquer le code" : "Afficher le code"}
                  >
                    {showCode ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="p-3 font-body text-[12px]" style={{ color: "var(--crimson)", background: "var(--crimson-bg)", borderRadius: 3 }}>
                  ✕ {error}
                </div>
              )}

              <button type="submit" disabled={verifying || code.length < 4}
                className="btn-primary w-full inline-flex items-center justify-center gap-2">
                <span>{verifying ? "VÉRIFICATION…" : "ACCÉDER AU CENTRE DE CONTRÔLE ◈"}</span>
              </button>
            </form>

            <div className="mt-6 p-4" style={{ background: "var(--bg-base)", border: "1px dashed var(--rv-border)", borderRadius: 3 }}>
              <p className="font-display text-[10px] uppercase tracking-[0.15em] mb-2" style={{ color: "var(--text-muted)" }}>◈ ACCÈS RÉSERVÉ</p>
              <p className="font-body text-[12px]" style={{ color: "var(--text-secondary)" }}>
                Cet espace est strictement réservé aux administrateurs de REVONE. Toute action effectuée depuis ce panneau est journalisée et soumise aux lois ivoiriennes de protection des données.
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return <AdminDashboard onLock={() => { db.admin.lock(); setUnlocked(false); }} onExpired={() => setUnlocked(false)} />;
}

// ─── Tableau de bord administrateur ──────────────────────────────────────────
function AdminDashboard({ onLock, onExpired }) {
  const { user: me } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [myFiles, setMyFiles] = useState(0);
  const [myLinks, setMyLinks] = useState(0);
  const [myAlerts, setMyAlerts] = useState(0);
  const [myEvents, setMyEvents] = useState(0);
  const [tab, setTab] = useState("users");

  async function load() {
    setLoading(true);
    try {
      const [u, st] = await Promise.all([db.entities.User.list(), db.admin.stats()]);
      setUsers(u);
      setMyFiles(st.files);
      setMyLinks(st.links);
      setMyAlerts(st.alerts);
      setMyEvents(st.events);
    } catch (err) {
      if (err.status === 403) { onExpired?.(); toast.error("Session administrateur expirée : ressaisissez le code."); }
      else toast.error(err?.message || "Erreur lors du chargement des données");
    }
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  const filteredUsers = users.filter(u => {
    const q = search.toLowerCase();
    return (u.email || "").toLowerCase().includes(q) || (u.full_name || "").toLowerCase().includes(q);
  });

  async function changeRole(userId, newRole) {
    try {
      await db.entities.User.update(userId, { role: newRole });
      toast.success(`Rôle mis à jour : ${newRole === "admin" ? "administrateur" : "utilisateur"}`);
      load();
    } catch (err) {
      toast.error(err?.message || "Erreur lors du changement de rôle");
    }
  }

  async function deleteUser(userId) {
    const ok = await confirmAction({
      title: "SUPPRIMER L'UTILISATEUR",
      message: "Ce compte et toutes ses données (fichiers, liens, journaux) seront définitivement supprimés.",
      detail: "Cette action est irréversible.",
      confirmLabel: "SUPPRIMER",
      variant: "danger",
    });
    if (!ok) return;
    try {
      await db.entities.User.delete(userId);
      toast.success("Utilisateur supprimé avec toutes ses données");
      load();
    } catch (err) {
      toast.error(err?.message || "Erreur lors de la suppression");
    }
  }

  const adminCount = users.filter(u => u.role === "admin").length;
  const recentUsers = users.slice(0, 5);
  const todayStr = new Date().toISOString().slice(0, 10);
  const newToday = users.filter(u => u.created_date?.slice(0, 10) === todayStr).length;

  return (
    <div className="min-h-screen" style={{ background: "var(--bg-base)" }}>
      {/* Header */}
      <div className="sticky top-0 z-10 rv-shell pt-2 md:pt-3">
      <header className="rv-topbar px-5 flex items-center justify-between" style={{ height: 58 }}>
        <div className="flex items-center gap-3">
          <Logo size={20} to="/" />
          <span className="font-display text-[10px] uppercase tracking-[0.2em] px-3 py-1"
            style={{ background: "var(--gold-subtle)", color: "var(--gold-dark)", border: "1px solid var(--border-strong)", borderRadius: 2 }}>
            ◈ CENTRE DE CONTRÔLE
          </span>
        </div>
        <button onClick={onLock} className="btn-secondary" style={{ padding: "8px 14px" }}>
          <span className="inline-flex items-center gap-2"><Lock size={12} aria-hidden /> VERROUILLER</span>
        </button>
      </header>
      </div>

      <div className="rv-shell py-8 space-y-6">
        {/* Titre */}
        <div>
          <p className="label-tech mb-2">◈ ADMINISTRATION PLATEFORME</p>
          <h1 className="font-display text-[28px]" style={{ color: "var(--text-primary)" }}>CENTRE DE CONTRÔLE REVONE</h1>
        </div>

        {/* Onglets : plateau à pastille glissante, contenu glissant (grammaire Hotelis) */}
        <div className="overflow-x-auto -mx-1 px-1 pb-1" data-no-swipe>
          <TabBar label="Sections de l'administration" value={tab} onChange={setTab} items={ADMIN_TABS} />
        </div>

        <SlideSwitch value={tab} order={ADMIN_TABS.map((t) => t.value)} render={(current) => (
        <div className="space-y-6">
        {current === "users" && (
        <>
        {/* Statistiques globales */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <StatCard icon={<Users size={18} />} label="UTILISATEURS TOTAL" value={users.length} sub={`${newToday} aujourd'hui`} color="var(--gold-dark)" />
          <StatCard icon={<Shield size={18} />} label="ADMINISTRATEURS" value={adminCount} sub={`${users.length - adminCount} utilisateurs`} color="var(--emerald)" />
          <StatCard icon={<FileText size={18} />} label="FICHIERS" value={myFiles} sub="Toute la plateforme" color="var(--ice)" />
          <StatCard icon={<Activity size={18} />} label="ÉVÉNEMENTS" value={myEvents} sub="Traçage" color="var(--amber)" />
        </div>

        {/* Second row stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <StatCard icon={<LinkIcon size={18} />} label="LIENS PROTÉGÉS" value={myLinks} sub="Protections créées" color="var(--gold-dark)" />
          <StatCard icon={<AlertTriangle size={18} />} label="ALERTES" value={myAlerts} sub="Notifications" color="var(--crimson)" />
          <StatCard icon={<TrendingUp size={18} />} label="FICHIERS / UTILISATEUR" value={users.length > 0 ? (myFiles / users.length).toFixed(1) : "0"} sub="Fichiers/utilisateur" color="var(--emerald)" />
          <StatCard icon={<CheckCircle2 size={18} />} label="STATUT PLATEFORME" value="ACTIF" sub="Opérationnel" color="var(--emerald)" />
        </div>

        {/* Gestion des utilisateurs */}
        <div className="rv-card">
          <div className="px-5 py-3 flex items-center justify-between" style={{ borderBottom: "1px solid var(--rv-border)" }}>
            <div className="flex items-center gap-2">
              <UserCog size={14} style={{ color: "var(--gold-dark)" }} />
              <div className="label-tech">◈ GESTION DES UTILISATEURS : {users.length} INSCRIT{users.length > 1 ? "S" : ""}</div>
            </div>
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: "var(--text-muted)" }} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Rechercher..."
                className="rv-input"
                style={{ paddingLeft: 36, width: 220, padding: "8px 12px 8px 36px" }}
              />
            </div>
          </div>

          {loading ? (
            <div className="p-10 text-center">
              <Loader2 size={24} className="animate-spin mx-auto" style={{ color: "var(--gold)" }} />
              <div className="mt-3 font-display text-[12px] uppercase tracking-[0.15em] animate-blink" style={{ color: "var(--text-muted)" }}>◈ CHARGEMENT…</div>
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="p-10 text-center">
              <div className="font-display text-[12px] uppercase tracking-[0.2em]" style={{ color: "var(--text-muted)" }}>AUCUN UTILISATEUR</div>
            </div>
          ) : (
            <div className="divide-y" style={{ borderColor: "var(--rv-border)" }}>
              {filteredUsers.map((u) => (
                <div key={u.id} className="px-5 py-4 flex items-center gap-4">
                  <div className="flex items-center justify-center flex-shrink-0"
                    style={{ width: 36, height: 36, background: u.role === "admin" ? "var(--gold-subtle)" : "var(--bg-surface)", border: "1px solid var(--rv-border)", borderRadius: 18, color: u.role === "admin" ? "var(--gold-dark)" : "var(--text-muted)" }}>
                    <span className="font-display text-[12px]">{(u.full_name || u.email || "?")[0]?.toUpperCase()}</span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-body text-[14px] truncate" style={{ color: "var(--text-primary)" }}>
                      {u.full_name || "Nom non renseigné"}
                    </div>
                    <div className="mt-0.5 font-display text-[10px] uppercase tracking-[0.1em]" style={{ color: "var(--text-muted)" }}>
                      {u.email}, inscrit le {u.created_date ? new Date(u.created_date).toLocaleDateString("fr-FR") : "?"}, {formatBytes(u.storage_used_bytes || 0)} stockés
                    </div>
                  </div>
                  {u.role === "admin" && (
                    <span className="font-display text-[9px] uppercase tracking-[0.12em] px-2 py-1"
                      style={{ background: "var(--gold-subtle)", color: "var(--gold-dark)", border: "1px solid var(--border-strong)", borderRadius: 2 }}>
                      ADMIN
                    </span>
                  )}
                  <select
                    aria-label={`Rôle de ${u.email}`}
                    value={u.role || "user"}
                    onChange={(e) => changeRole(u.id, e.target.value)}
                    className="rv-input"
                    style={{ width: 120, padding: "6px 10px", fontSize: 12 }}
                  >
                    <option value="user">Utilisateur</option>
                    <option value="admin">Admin</option>
                  </select>
                  <QuotaEditor user={u} onSaved={load} />
                  <button onClick={() => deleteUser(u.id)} disabled={u.id === me?.id}
                    className="p-2 transition-colors hover:bg-[var(--crimson-bg)]"
                    style={{ color: u.id === me?.id ? "var(--text-muted)" : "var(--crimson)", borderRadius: 3, cursor: u.id === me?.id ? "not-allowed" : "pointer" }}
                    aria-label={u.id === me?.id ? "Votre propre compte se supprime depuis Configuration" : `Supprimer ${u.email}`}
                    title={u.id === me?.id ? "Votre propre compte se supprime depuis Configuration" : "Supprimer"}>
                    <Trash2 size={14} aria-hidden />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Note de conformité */}
        <div className="p-4" style={{ background: "var(--bg-elevated)", border: "1px solid var(--rv-border)", borderRadius: 4 }}>
          <div className="flex items-start gap-3">
            <Shield size={16} style={{ color: "var(--gold-dark)", flexShrink: 0, marginTop: 1 }} />
            <div>
              <p className="font-display text-[10px] uppercase tracking-[0.15em] mb-1" style={{ color: "var(--gold-dark)" }}>◈ CONFORMITÉ : LOI IVOIRIENNE</p>
              <p className="font-body text-[12px]" style={{ color: "var(--text-secondary)" }}>
                Toutes les actions effectuées depuis ce centre de contrôle sont soumises à la loi ivoirienne de protection des données personnelles (Loi n° 2013-450 du 19 juin 2013). Les données personnelles des utilisateurs ne doivent être consultées que dans le cadre strict de la gestion technique de la plateforme et de l'assistance aux utilisateurs.
              </p>
            </div>
          </div>
        </div>
        </>
        )}

        {current === "platform" && <PlatformPanel />}

        {current === "securite" && <AdminSecurityPanel />}

        {current === "config" && <SiteConfigPanel />}

        {current === "payments" && <PaymentMethodsPanel />}

        {current === "smtp" && <SmtpPanel />}

        {current === "messages" && <ContactMessagesPanel />}
        </div>
        )} />
      </div>
    </div>
  );
}

// Quota de stockage d'un utilisateur, en Mo (vide : valeur par défaut du serveur ; 0 : illimité)
function QuotaEditor({ user, onSaved }) {
  const [value, setValue] = useState(user.storage_quota_mb ?? "");
  const [saving, setSaving] = useState(false);
  const dirty = String(value) !== String(user.storage_quota_mb ?? "");
  async function save() {
    setSaving(true);
    try { await db.admin.setQuota(user.id, value === "" ? null : Number(value)); toast.success("Quota enregistré"); onSaved?.(); }
    catch (e) { toast.error(e.message); }
    setSaving(false);
  }
  return (
    <div className="hidden lg:flex items-center gap-1">
      <input type="number" min={0} inputMode="numeric" placeholder="Défaut" value={value} onChange={(e) => setValue(e.target.value)} aria-label={`Quota de ${user.email} en Mo`}
        className="rv-input" style={{ width: 96, padding: "6px 8px", fontSize: 12 }} title="Quota en Mo (vide : défaut, 0 : illimité)" />
      <span className="font-body text-[11px]" style={{ color: "var(--text-muted)" }}>Mo</span>
      {dirty && <button onClick={save} disabled={saving} className="btn-secondary" style={{ padding: "5px 10px", fontSize: 11 }}>{saving ? "..." : "OK"}</button>}
    </div>
  );
}

function StatCard({ icon, label, value, sub, color }) {
  return (
    <div className="rv-card p-5">
      <div className="flex items-center gap-2 mb-3">
        <span style={{ color }}>{icon}</span>
        <span className="label-tech">{label}</span>
      </div>
      <div className="font-display text-[28px]" style={{ color: "var(--text-primary)" }}>{value}</div>
      <div className="font-display text-[10px] uppercase tracking-[0.1em] mt-1" style={{ color: "var(--text-muted)" }}>{sub}</div>
    </div>
  );
}