import { db } from '@/api/client';

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { LogOut, User, Shield, Bell, HardDrive, Palette, Download, Trash2, Loader2, Sun, Moon, Monitor } from "lucide-react";
import { Link } from "react-router-dom";
import { TabBar, SlideSwitch } from "@/components/revone/SlideTabs";
import SecurityPanel from "@/components/SecurityPanel";
import { confirmAction } from "@/lib/confirmDialog";
import { formatBytes } from "@/lib/format";
import { ErrorState } from "@/components/revone/PageState";

const SECTIONS = [
  { key: "profile", label: "PROFIL", icon: User },
  { key: "notifications", label: "NOTIFICATIONS", icon: Bell },
  { key: "security", label: "SÉCURITÉ", icon: Shield },
  { key: "appearance", label: "APPARENCE", icon: Palette },
  { key: "data", label: "MES DONNÉES", icon: HardDrive },
];

export default function Settings() {
  const { user } = useAuth();
  const [activeSection, setActiveSection] = useState(() => {
    const s = new URLSearchParams(window.location.search).get("section");
    return SECTIONS.some((x) => x.key === s) ? s : "profile";
  });
  // L'onglet ouvert est reflété dans l'adresse (?section=…) : lien direct et retour arrière conservent la section
  const selectSection = (key) => {
    setActiveSection(key);
    const url = new URL(window.location.href); url.searchParams.set("section", key);
    window.history.replaceState(window.history.state, "", url.pathname + url.search);
  };
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  async function load() {
    if (!user) return;
    setLoading(true); setError(null);
    try {
      const profiles = await db.entities.Profile.filter({ created_by_id: user.id });
      setProfile(profiles[0] || null);
    } catch (e) { setError(e); }
    setLoading(false);
  }
  useEffect(() => { load(); }, [user]);

  return (
    <div className="space-y-4 md:space-y-6">
      <div>
        <p className="label-tech mb-2">◈ PARAMÈTRES DU COMPTE</p>
        <h1 className="font-display text-[22px] md:text-[28px]" style={{ color: "var(--text-primary)" }}>CONFIGURATION</h1>
      </div>

      {/* Plateau d'onglets et contenu glissant : même mouvement que les onglets Paramètres d'Hotelis */}
      <div className="overflow-x-auto -mx-1 px-1 pb-1" data-no-swipe>
        <TabBar label="Sections des paramètres" items={SECTIONS.map(({ key, label, icon }) => ({ value: key, label, icon }))} value={activeSection} onChange={selectSection} />
      </div>

      {error ? <ErrorState error={error} onRetry={load} /> : (
        <SlideSwitch value={activeSection} order={SECTIONS.map((s) => s.key)} render={(section) => (
          <section className="rv-card p-5 md:p-8" role="tabpanel" aria-label={SECTIONS.find((s) => s.key === section)?.label}>
            {section === "profile" && <ProfileSection user={user} profile={profile} loading={loading} onSaved={setProfile} />}
            {section === "notifications" && <NotificationsSection profile={profile} loading={loading} onSaved={setProfile} />}
            {section === "security" && (
              <>
                <SectionTitle eyebrow="◈ SÉCURITÉ DU COMPTE" title="SÉCURITÉ" />
                <SecurityPanel />
              </>
            )}
            {section === "appearance" && <AppearanceSection />}
            {section === "data" && <DataSection user={user} />}
          </section>
        )} />
      )}
    </div>
  );
}

function SectionTitle({ eyebrow, title, children }) {
  return (
    <div className="mb-5 md:mb-6">
      <div className="label-tech mb-2">{eyebrow}</div>
      <h2 className="font-display text-[18px] md:text-[24px]" style={{ color: "var(--text-primary)" }}>{title}</h2>
      {children && <p className="font-body text-[13px] mt-2" style={{ color: "var(--text-secondary)" }}>{children}</p>}
    </div>
  );
}

const PROFILE_FIELDS = [
  { key: "first_name", label: "PRÉNOM", autoComplete: "given-name" },
  { key: "last_name", label: "NOM", autoComplete: "family-name" },
  { key: "company", label: "ENTREPRISE", autoComplete: "organization" },
  { key: "role", label: "FONCTION", autoComplete: "organization-title" },
  { key: "sector", label: "SECTEUR" },
  { key: "country", label: "PAYS", autoComplete: "country-name" },
];

function ProfileSection({ user, profile, loading, onSaved }) {
  const { logout } = useAuth();
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    const parts = (user?.full_name || "").split(" ");
    setForm(Object.fromEntries(PROFILE_FIELDS.map(({ key }) => [key, profile?.[key] ?? (key === "first_name" ? parts[0] || "" : key === "last_name" ? parts.slice(1).join(" ") : "")])));
  }, [profile, user]);
  const dirty = PROFILE_FIELDS.some(({ key }) => (form[key] || "") !== (profile?.[key] || ""));

  async function save(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const saved = profile ? await db.entities.Profile.update(profile.id, form) : await db.entities.Profile.create(form);
      onSaved(saved);
      toast.success("Profil enregistré");
    } catch (err) { toast.error(err.message || "Enregistrement impossible"); }
    setSaving(false);
  }

  return (
    <>
      <SectionTitle eyebrow="◈ IDENTITÉ" title="PROFIL" />
      {loading ? <FieldsSkeleton /> : (
        <form onSubmit={save} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            {PROFILE_FIELDS.map(({ key, label, autoComplete }) => (
              <div key={key}>
                <label htmlFor={`pf-${key}`} className="label-tech block mb-1">{label}</label>
                <input id={`pf-${key}`} className="rv-input" value={form[key] || ""} maxLength={120} autoComplete={autoComplete}
                  onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))} />
              </div>
            ))}
          </div>
          <div>
            <div className="label-tech mb-1">E-MAIL</div>
            <div className="font-body text-[14px] px-3 py-2.5" style={{ background: "var(--bg-input)", border: "1px solid var(--rv-border)", borderRadius: 3, color: "var(--text-secondary)" }}>{user?.email}</div>
          </div>
          <button type="submit" className="btn-primary" disabled={!dirty || saving}><span>{saving ? "ENREGISTREMENT…" : "ENREGISTRER"}</span></button>
        </form>
      )}
      <div className="mt-8 pt-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4" style={{ borderTop: "1px solid var(--rv-border)" }}>
        <div className="font-body text-[12px]" style={{ color: "var(--text-muted)" }}>
          Membre depuis le {user?.created_date ? new Date(user.created_date).toLocaleDateString("fr-FR") : "—"} · Formule {(profile?.plan ?? "starter").toUpperCase()}
        </div>
        <div className="flex items-center gap-3 w-full sm:w-auto">
          {user?.role === "admin" && (
            <Link to="/admin" className="btn-secondary inline-flex items-center gap-2 flex-1 sm:flex-none justify-center"><Shield size={14} aria-hidden /> ADMIN</Link>
          )}
          <button className="btn-danger inline-flex items-center gap-2 flex-1 sm:flex-none justify-center" onClick={() => logout(true)}>
            <LogOut size={14} aria-hidden /> DÉCONNEXION
          </button>
        </div>
      </div>
    </>
  );
}

const NOTIFY = [
  { key: "notify_first_view", title: "Première ouverture d'un document", text: "Un e-mail dès qu'un destinataire ouvre pour la première fois un document que vous avez protégé." },
  { key: "notify_incidents", title: "Incidents de sécurité", text: "Alertes immédiates dans l'application lors d'une tentative bloquée (capture, impression, accès refusé)." },
  { key: "weekly_digest", title: "Résumé hebdomadaire", text: "Chaque lundi, l'activité de vos documents en un coup d'œil : consultations, incidents, demandes en attente." },
];

function NotificationsSection({ profile, loading, onSaved }) {
  const [busy, setBusy] = useState(null);
  async function toggle(key, value) {
    if (!profile) { toast.error("Profil introuvable : rechargez la page."); return; }
    setBusy(key);
    try { onSaved(await db.entities.Profile.update(profile.id, { [key]: value })); }
    catch (err) { toast.error(err.message || "Enregistrement impossible"); }
    setBusy(null);
  }
  return (
    <>
      <SectionTitle eyebrow="◈ ALERTES ET E-MAILS" title="NOTIFICATIONS">Choisissez comment REVONE vous tient informé de l'activité de vos documents.</SectionTitle>
      {loading ? <FieldsSkeleton rows={3} /> : (
        <ul className="space-y-3">
          {NOTIFY.map(({ key, title, text }) => {
            const on = profile?.[key] !== false;
            return (
              <li key={key} className="flex items-start justify-between gap-4 p-4" style={{ background: "var(--bg-input)", border: "1px solid var(--rv-border)", borderRadius: 3 }}>
                <div>
                  <div className="font-display text-[12px] uppercase tracking-[0.08em]" style={{ color: "var(--text-primary)" }}>{title}</div>
                  <p className="font-body text-[13px] mt-1" style={{ color: "var(--text-secondary)" }}>{text}</p>
                </div>
                <Switch checked={on} disabled={busy === key} onChange={(v) => toggle(key, v)} label={title} />
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

function Switch({ checked, onChange, disabled, label }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)}
      className="relative flex-shrink-0 transition-colors" style={{ width: 44, height: 24, borderRadius: 12, background: checked ? "var(--gold)" : "var(--bg-elevated)", border: "1px solid var(--rv-border)", opacity: disabled ? 0.6 : 1 }}>
      <span className="absolute top-[2px] transition-all" style={{ left: checked ? 22 : 2, width: 18, height: 18, borderRadius: 9, background: "var(--bg-base)", boxShadow: "var(--shadow-sm)" }} />
    </button>
  );
}

function AppearanceSection() {
  const { theme, setTheme } = useTheme();
  const options = [
    { key: "light", label: "CLAIR", icon: Sun, text: "Ivoire et or, le thème d'origine." },
    { key: "dark", label: "SOMBRE", icon: Moon, text: "Confortable en faible luminosité." },
    { key: "system", label: "SYSTÈME", icon: Monitor, text: "Suit le réglage de votre appareil." },
  ];
  return (
    <>
      <SectionTitle eyebrow="◈ AFFICHAGE" title="APPARENCE">Raccourci : Ctrl + K, puis « Thème ».</SectionTitle>
      <div className="grid sm:grid-cols-3 gap-3" role="radiogroup" aria-label="Thème de l'interface">
        {options.map(({ key, label, icon: Icon, text }) => {
          const active = theme === key;
          return (
            <button key={key} role="radio" aria-checked={active} onClick={() => setTheme(key)} className="text-left p-4 transition-colors"
              style={{ background: active ? "var(--gold-subtle)" : "var(--bg-input)", border: `1px solid ${active ? "var(--gold)" : "var(--rv-border)"}`, borderRadius: 3 }}>
              <Icon size={18} style={{ color: active ? "var(--gold-dark)" : "var(--text-muted)" }} aria-hidden />
              <div className="font-display text-[12px] uppercase tracking-[0.1em] mt-3" style={{ color: "var(--text-primary)" }}>{label}</div>
              <p className="font-body text-[12px] mt-1" style={{ color: "var(--text-secondary)" }}>{text}</p>
            </button>
          );
        })}
      </div>
    </>
  );
}

function DataSection({ user }) {
  const [storage, setStorage] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [form, setForm] = useState({ password: "", code: "", confirm: "" });
  const [busy, setBusy] = useState(false);

  useEffect(() => { db.account.storage().then(setStorage).catch(() => setStorage(null)); }, []);

  async function doExport() {
    setExporting(true);
    try { const r = await db.account.exportData(); toast.success(`Export téléchargé (${formatBytes(r.size)})`); }
    catch (err) { toast.error(err.message || "Export impossible"); }
    setExporting(false);
  }
  async function doDelete(e) {
    e.preventDefault();
    const ok = await confirmAction({
      title: "SUPPRIMER DÉFINITIVEMENT LE COMPTE",
      message: "Tous vos fichiers, liens protégés, journaux et alertes seront effacés. Les liens déjà partagés cesseront de fonctionner.",
      detail: "Cette action est irréversible. Pensez à exporter vos données avant.",
      confirmLabel: "SUPPRIMER MON COMPTE",
      variant: "danger",
    });
    if (!ok) return;
    setBusy(true);
    try {
      await db.account.deleteAccount(form);
      toast.success("Compte supprimé. Un e-mail de confirmation vous a été envoyé.");
      setTimeout(() => { window.location.href = "/"; }, 1200);
    } catch (err) { toast.error(err.message || "Suppression impossible"); setBusy(false); }
  }

  const pct = storage?.quota_bytes ? Math.min(100, Math.round((storage.used_bytes / storage.quota_bytes) * 100)) : null;
  return (
    <>
      <SectionTitle eyebrow="◈ ESPACE ET DROITS RGPD" title="MES DONNÉES" />
      <div className="p-4 mb-5" style={{ background: "var(--bg-input)", border: "1px solid var(--rv-border)", borderRadius: 3 }}>
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="font-display text-[12px] uppercase tracking-[0.08em]" style={{ color: "var(--text-primary)" }}>ESPACE DE STOCKAGE</div>
          <div className="font-body text-[13px] tabular-nums" style={{ color: "var(--text-secondary)" }}>
            {storage ? `${formatBytes(storage.used_bytes)}${storage.quota_bytes ? ` sur ${formatBytes(storage.quota_bytes)}` : " utilisés (illimité)"}` : "…"}
          </div>
        </div>
        {pct !== null && (
          <div className="mt-3 h-2 overflow-hidden" style={{ background: "var(--bg-elevated)", borderRadius: 1 }} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Espace utilisé">
            <div className="h-full transition-all" style={{ width: `${pct}%`, background: pct > 90 ? "var(--crimson)" : pct > 75 ? "var(--amber)" : "var(--gold)" }} />
          </div>
        )}
        {storage && <p className="font-body text-[12px] mt-2" style={{ color: "var(--text-muted)" }}>Taille maximale par fichier : {formatBytes(storage.max_upload_bytes)}. Tous les fichiers sont chiffrés sur nos serveurs.</p>}
      </div>

      <div className="p-4 mb-5 flex items-start justify-between gap-4 flex-wrap" style={{ background: "var(--bg-input)", border: "1px solid var(--rv-border)", borderRadius: 3 }}>
        <div className="max-w-xl">
          <div className="font-display text-[12px] uppercase tracking-[0.08em]" style={{ color: "var(--text-primary)" }}>EXPORTER MES DONNÉES</div>
          <p className="font-body text-[13px] mt-1" style={{ color: "var(--text-secondary)" }}>Un fichier JSON avec votre compte, vos fichiers suivis, liens, journaux de traçabilité, alertes et demandes (droit d'accès et de portabilité).</p>
        </div>
        <button className="btn-secondary inline-flex items-center gap-2" onClick={doExport} disabled={exporting}>
          {exporting ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Download size={14} aria-hidden />} EXPORTER
        </button>
      </div>

      <div className="p-4" style={{ border: "1px solid var(--crimson)", borderRadius: 3, background: "var(--crimson-bg)" }}>
        <div className="font-display text-[12px] uppercase tracking-[0.08em]" style={{ color: "var(--crimson)" }}>SUPPRIMER MON COMPTE</div>
        <p className="font-body text-[13px] mt-1" style={{ color: "var(--text-secondary)" }}>Effacement définitif du compte et de toutes les données associées (droit à l'effacement).</p>
        {!deleting ? (
          <button className="btn-danger mt-3 inline-flex items-center gap-2" onClick={() => setDeleting(true)}><Trash2 size={14} aria-hidden /> SUPPRIMER MON COMPTE</button>
        ) : (
          <form onSubmit={doDelete} className="mt-4 space-y-3 max-w-md">
            <div>
              <label htmlFor="del-pw" className="label-tech block mb-1">MOT DE PASSE</label>
              <input id="del-pw" type="password" className="rv-input" required autoComplete="current-password" value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} />
            </div>
            {user?.mfa_enabled && (
              <div>
                <label htmlFor="del-code" className="label-tech block mb-1">CODE DE DOUBLE AUTHENTIFICATION</label>
                <input id="del-code" className="rv-input text-center" inputMode="numeric" maxLength={6} required value={form.code} onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.replace(/\D/g, "") }))} style={{ letterSpacing: "0.3em" }} />
              </div>
            )}
            <div>
              <label htmlFor="del-confirm" className="label-tech block mb-1">SAISISSEZ « SUPPRIMER »</label>
              <input id="del-confirm" className="rv-input" required value={form.confirm} onChange={(e) => setForm((f) => ({ ...f, confirm: e.target.value }))} autoComplete="off" />
            </div>
            <div className="flex gap-2 flex-wrap">
              <button className="btn-danger" disabled={busy || form.confirm.trim().toUpperCase() !== "SUPPRIMER" || !form.password}>{busy ? "SUPPRESSION…" : "SUPPRIMER DÉFINITIVEMENT"}</button>
              <button type="button" className="btn-secondary" onClick={() => { setDeleting(false); setForm({ password: "", code: "", confirm: "" }); }}>ANNULER</button>
            </div>
          </form>
        )}
      </div>
    </>
  );
}

function FieldsSkeleton({ rows = 6 }) {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Chargement">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i}>
          <div className="rv-skeleton h-3 w-24 mb-2" />
          <div className="rv-skeleton h-10 w-full" />
        </div>
      ))}
    </div>
  );
}
