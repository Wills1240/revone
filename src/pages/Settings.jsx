import { db } from '@/api/client';
import { LOCALE } from "@/i18n";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { LogOut, User, Shield, Bell, HardDrive, Palette, Download, Trash2, Loader2, Sun, Moon, Monitor, Type, RotateCcw, Eye, MapPin } from "lucide-react";
import { Link } from "react-router-dom";
import { TabBar, SlideSwitch } from "@/components/revone/SlideTabs";
import SecurityPanel from "@/components/SecurityPanel";
import { confirmAction } from "@/lib/confirmDialog";
import { formatBytes } from "@/lib/format";
import { ErrorState } from "@/components/revone/PageState";
import CountrySelect from "@/components/revone/CountrySelect";
import { FONT_SCALES, DEFAULT_FONT_SCALE, useFontScale } from "@/lib/fontScale";
import { tr } from "@/i18n";

const SECTIONS = [
  { key: "profile", label: tr("PROFIL"), icon: User },
  { key: "notifications", label: tr("NOTIFICATIONS"), icon: Bell },
  { key: "security", label: tr("SÉCURITÉ"), icon: Shield },
  { key: "appearance", label: tr("APPARENCE"), icon: Palette },
  { key: "data", label: tr("MES DONNÉES"), icon: HardDrive },
];

export default function Settings() {
  const { user } = useAuth();
  const [activeSection, setActiveSection] = useState(() => {
    const s = new URLSearchParams(window.location.search).get("section");
    return SECTIONS.some((x) => x.key === s) ? s : "profile";
  });
  // L'onglet ouvert est reflété dans l'adresse (?section=...) : lien direct et retour arrière conservent la section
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
        <p className="label-tech mb-2">{tr("PARAMÈTRES DU COMPTE")}</p>
        <h1 className="font-display text-[22px] md:text-[28px]" style={{ color: "var(--text-primary)" }}>{tr("CONFIGURATION")}</h1>
      </div>

      {/* Plateau d'onglets et contenu glissant : même mouvement que les onglets Paramètres d'Hotelis */}
      <div className="overflow-x-auto -mx-1 px-1 pb-1" data-no-swipe>
        <TabBar label={tr("Sections des paramètres")} items={SECTIONS.map(({ key, label, icon }) => ({ value: key, label, icon }))} value={activeSection} onChange={selectSection} />
      </div>

      {error ? <ErrorState error={error} onRetry={load} /> : (
        <SlideSwitch value={activeSection} order={SECTIONS.map((s) => s.key)} render={(section) => (
          <section className="rv-card p-5 md:p-8" role="tabpanel" aria-label={SECTIONS.find((s) => s.key === section)?.label}>
            {section === "profile" && <ProfileSection user={user} profile={profile} loading={loading} onSaved={setProfile} />}
            {section === "notifications" && <NotificationsSection profile={profile} loading={loading} onSaved={setProfile} />}
            {section === "security" && (
              <>
                <SectionTitle eyebrow={tr("SÉCURITÉ DU COMPTE")} title={tr("SÉCURITÉ")}>{tr("Protégez l'accès à votre espace et aux documents que vous suivez.")}</SectionTitle>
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
  { key: "first_name", label: tr("PRÉNOM"), autoComplete: "given-name" },
  { key: "last_name", label: tr("NOM"), autoComplete: "family-name" },
  { key: "company", label: tr("ENTREPRISE"), autoComplete: "organization" },
  { key: "role", label: tr("FONCTION"), autoComplete: "organization-title" },
  { key: "sector", label: tr("SECTEUR") },
  { key: "country", label: tr("PAYS"), autoComplete: "country-name" },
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
      toast.success(tr("Profil enregistré"));
    } catch (err) { toast.error(err.message || tr("Enregistrement impossible")); }
    setSaving(false);
  }

  return (
    <>
      <SectionTitle eyebrow={tr("IDENTITÉ")} title={tr("PROFIL")} />
      {loading ? <FieldsSkeleton /> : (
        <form onSubmit={save} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            {PROFILE_FIELDS.map(({ key, label, autoComplete }) => (key === "country" ? (
              <CountrySelect key={key} id={`pf-${key}`} label={label} className="" value={form[key] || ""}
                onChange={(v) => setForm((f) => ({ ...f, [key]: v }))} />
            ) : (
              <div key={key}>
                <label htmlFor={`pf-${key}`} className="label-tech block mb-2">{label}</label>
                <input id={`pf-${key}`} className="rv-input" value={form[key] || ""} maxLength={120} autoComplete={autoComplete}
                  onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))} />
              </div>
            )))}
          </div>
          <div>
            <div className="label-tech mb-2">{tr("E-MAIL")}</div>
            <div className="font-body text-[14px] px-3 py-2.5" style={{ background: "var(--fill-input)", borderRadius: "var(--r-sm)", color: "var(--text-secondary)" }}>{user?.email}</div>
          </div>
          <button type="submit" className="btn-primary" disabled={!dirty || saving}><span>{saving ? tr("ENREGISTREMENT EN COURS") : tr("ENREGISTRER")}</span></button>
        </form>
      )}
      <div className="mt-8 pt-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4" style={{ borderTop: "1px solid var(--separator)" }}>
        <div className="font-body text-[12px]" style={{ color: "var(--text-muted)" }}>
          {user?.created_date ? tr("Membre depuis le {p0}", { p0: new Date(user.created_date).toLocaleDateString(LOCALE) }) : tr("Date d'inscription inconnue")}{tr(", formule")}{" "}{(profile?.plan ?? "starter").toUpperCase()}
        </div>
        <div className="flex items-center gap-3 w-full sm:w-auto">
          {user?.role === "admin" && (
            <Link to="/admin" className="btn-secondary inline-flex items-center gap-2 flex-1 sm:flex-none justify-center"><Shield size={14} aria-hidden />{" "}{tr("ADMIN")}</Link>
          )}
          <button className="btn-danger inline-flex items-center gap-2 flex-1 sm:flex-none justify-center" onClick={() => logout(true)}>
            <LogOut size={14} aria-hidden />{" "}{tr("DÉCONNEXION")}</button>
        </div>
      </div>
    </>
  );
}

const NOTIFY = [
  { key: "notify_first_view", title: tr("Première ouverture d'un document"), text: tr("Un e-mail dès qu'un destinataire ouvre pour la première fois un document que vous avez protégé.") },
  { key: "notify_incidents", title: tr("Incidents de sécurité"), text: tr("À chaque action non autorisée (téléchargement, impression, capture, accès refusé) : alerte dans l'application et e-mail avec la position sur la carte.") },
  { key: "weekly_digest", title: tr("Résumé hebdomadaire"), text: tr("Chaque lundi, l'activité de vos documents en un coup d'œil : consultations, incidents, demandes en attente.") },
];

function NotificationsSection({ profile, loading, onSaved }) {
  const [busy, setBusy] = useState(null);
  async function toggle(key, value) {
    if (!profile) { toast.error(tr("Profil introuvable : rechargez la page.")); return; }
    setBusy(key);
    try { onSaved(await db.entities.Profile.update(profile.id, { [key]: value })); }
    catch (err) { toast.error(err.message || tr("Enregistrement impossible")); }
    setBusy(null);
  }
  return (
    <>
      <SectionTitle eyebrow={tr("ALERTES ET E-MAILS")} title={tr("NOTIFICATIONS")}>{tr("Choisissez comment REVONE vous tient informé de l'activité de vos documents.")}</SectionTitle>
      {loading ? <FieldsSkeleton rows={3} /> : (
        <ul className="space-y-3">
          {NOTIFY.map(({ key, title, text }) => {
            const on = profile?.[key] !== false;
            return (
              <li key={key} className="rv-inset flex items-start justify-between gap-4 p-4">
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
      className="relative flex-shrink-0 transition-colors" style={{ width: 44, height: 24, borderRadius: "var(--r-pill)", background: checked ? "var(--gold)" : "color-mix(in srgb, var(--text-muted) 28%, transparent)", opacity: disabled ? 0.6 : 1 }}>
      <span className="absolute top-[3px] transition-all" style={{ left: checked ? 23 : 3, width: 18, height: 18, borderRadius: "50%", background: "var(--bg-base)", boxShadow: "var(--shadow-sm)" }} />
    </button>
  );
}

function AppearanceSection() {
  const { theme, setTheme } = useTheme();
  const options = [
    { key: "light", label: tr("CLAIR"), icon: Sun, text: tr("Ivoire et or, le thème d'origine.") },
    { key: "dark", label: tr("SOMBRE"), icon: Moon, text: tr("Confortable en faible luminosité.") },
    { key: "system", label: tr("SYSTÈME"), icon: Monitor, text: tr("Suit le réglage de votre appareil.") },
  ];
  return (
    <>
      <SectionTitle eyebrow={tr("AFFICHAGE")} title={tr("APPARENCE")}>{tr("Thème et taille de l'affichage. Raccourci : Ctrl + K, puis « Thème ».")}</SectionTitle>
      <h3 className="label-tech mb-3" style={{ color: "var(--text-primary)" }}>{tr("THÈME")}</h3>
      <div className="grid sm:grid-cols-3 gap-3" role="radiogroup" aria-label={tr("Thème de l'interface")}>
        {options.map(({ key, label, icon: Icon, text }) => {
          const active = theme === key;
          return (
            <button key={key} role="radio" aria-checked={active} onClick={() => setTheme(key)} className="text-start p-4 transition-colors"
              style={{ background: active ? "var(--gold-subtle)" : "var(--bg-surface)", boxShadow: active ? "inset 0 0 0 1.5px var(--gold)" : "none", borderRadius: "var(--r-md)" }}>
              <Icon size={18} style={{ color: active ? "var(--gold-dark)" : "var(--text-muted)" }} aria-hidden />
              <div className="font-display text-[12px] uppercase tracking-[0.1em] mt-3" style={{ color: "var(--text-primary)" }}>{label}</div>
              <p className="font-body text-[12px] mt-1" style={{ color: "var(--text-secondary)" }}>{text}</p>
            </button>
          );
        })}
      </div>
      <div className="mt-8 pt-8" style={{ borderTop: "1px solid var(--separator)" }}>
        <FontSizeSection />
      </div>
    </>
  );
}

// Taille de l'affichage de tout le système (onglet Apparence) : cinq tailles, zoom proportionnel, mémorisé sur l'appareil.
// La pastille or glisse d'une taille à l'autre (grammaire des onglets) ; flèches du clavier pour parcourir les tailles.
function FontSizeSection() {
  const [current, setCurrent] = useFontScale();
  const groupRef = useRef(null);
  const [pill, setPill] = useState(null);
  const instant = useRef(true);

  useLayoutEffect(() => {
    const group = groupRef.current;
    if (!group) return undefined;
    const place = () => {
      const el = group.querySelector('[aria-checked="true"]');
      if (!el) return;
      setPill((prev) => {
        const next = { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight };
        instant.current = !prev;
        return prev && prev.x === next.x && prev.y === next.y && prev.w === next.w && prev.h === next.h ? prev : next;
      });
    };
    place();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(place) : null;
    ro?.observe(group);
    return () => ro?.disconnect();
  }, [current]);

  const index = Math.max(0, FONT_SCALES.findIndex((x) => x.key === current));
  const choose = (key) => { if (key !== current) setCurrent(key); };
  const onKeyDown = (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = FONT_SCALES[Math.min(FONT_SCALES.length - 1, Math.max(0, index + step))];
    choose(next.key);
    window.requestAnimationFrame(() => groupRef.current?.querySelector(`[data-key="${next.key}"]`)?.focus());
  };

  return (
    <>
      <div className="mb-4 flex items-start gap-3">
        <span aria-hidden className="rv-icon-tile w-9 h-9" style={{ background: "var(--gold-subtle)", color: "var(--gold-dark)" }}><Type size={16} /></span>
        <div className="min-w-0">
          <h3 id="rv-font-size-title" className="label-tech" style={{ color: "var(--text-primary)" }}>{tr("TAILLE DE L'AFFICHAGE")}</h3>
          <p className="mt-1 font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>{tr("Taille de toute l'interface : texte, icônes, boutons et espacements s'agrandissent ensemble, dans les mêmes proportions, partout dans REVONE. Le réglage s'applique immédiatement et reste mémorisé sur cet appareil.")}</p>
        </div>
      </div>

      <div ref={groupRef} role="radiogroup" aria-labelledby="rv-font-size-title" onKeyDown={onKeyDown} className="rv-fontscale relative grid grid-cols-2 sm:grid-cols-5 gap-2 p-2">
        <span aria-hidden className="rv-fontscale__pill" data-instant={instant.current || undefined}
          style={pill ? { transform: `translate(${pill.x}px, ${pill.y}px)`, width: pill.w, height: pill.h, opacity: 1 } : undefined} />
        {FONT_SCALES.map((opt) => {
          const active = opt.key === current;
          return (
            <button key={opt.key} type="button" role="radio" aria-checked={active} data-key={opt.key} tabIndex={active ? 0 : -1}
              onClick={() => choose(opt.key)} className="rv-fontscale__opt relative z-[1] flex flex-col items-center justify-center gap-2 px-3 py-5 text-center">
              <span aria-hidden className="rv-fontscale__sample font-display leading-none" style={{ fontSize: opt.sample }}>{tr("Aa")}</span>
              <span className="label-tech" style={{ color: active ? "var(--on-gold)" : "var(--text-primary)" }}>{opt.label}</span>
              <span className="font-body text-[11px] tabular-nums" style={{ color: active ? "var(--on-gold)" : "var(--text-muted)", opacity: active ? 0.75 : 1 }}>{Math.round(opt.scale * 100)} %</span>
            </button>
          );
        })}
      </div>

      <div className="mt-5 rv-inset p-5 md:p-6" aria-label={tr("Aperçu de la taille choisie")}>
        <div className="flex items-center justify-between gap-3">
          <span className="label-tech">{tr("APERÇU")}</span>
          {current !== DEFAULT_FONT_SCALE && (
            <button type="button" onClick={() => choose(DEFAULT_FONT_SCALE)} className="btn-secondary inline-flex items-center gap-2" style={{ padding: "7px 12px", fontSize: 11 }}>
              <RotateCcw size={12} aria-hidden />{" "}{tr("TAILLE NORMALE")}</button>
          )}
        </div>
        <h3 className="mt-3 font-display text-[18px] md:text-[20px]" style={{ color: "var(--text-primary)" }}>{tr("VOTRE FICHIER A VOYAGÉ. NOUS L'AVONS SUIVI.")}</h3>
        <p className="mt-2 font-body text-[14px] leading-relaxed max-w-2xl" style={{ color: "var(--text-secondary)" }}>{tr("Chaque ouverture de vos documents est inscrite dans un journal infalsifiable : qui, quand, où et sur quel appareil.")}</p>
        <div className="mt-4 flex items-start gap-3 p-3 max-w-md" style={{ background: "var(--bg-card)", borderRadius: "var(--r-md)", boxShadow: "var(--shadow-card)" }}>
          <span aria-hidden className="rv-icon-tile w-8 h-8" style={{ background: "var(--gold-subtle)", color: "var(--gold-dark)" }}><Eye size={14} /></span>
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline gap-3">
              <span className="font-display text-[11px] uppercase tracking-[0.1em]" style={{ color: "var(--text-primary)" }}>{tr("CONSULTATION")}</span>
              <span className="ms-auto font-body text-[11px]" style={{ color: "var(--text-muted)" }}>{tr("à l'instant")}</span>
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 font-body text-[12px]" style={{ color: "var(--text-secondary)" }}>
              <MapPin size={11} aria-hidden />{" "}{tr("Abidjan, Côte d'Ivoire")}</div>
          </div>
        </div>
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
    try { const r = await db.account.exportData(); toast.success(tr("Export téléchargé ({p0})", { p0: formatBytes(r.size) })); }
    catch (err) { toast.error(err.message || tr("Export impossible")); }
    setExporting(false);
  }
  async function doDelete(e) {
    e.preventDefault();
    const ok = await confirmAction({
      title: tr("SUPPRIMER DÉFINITIVEMENT LE COMPTE"),
      message: tr("Tous vos fichiers, liens protégés, journaux et alertes seront effacés. Les liens déjà partagés cesseront de fonctionner."),
      detail: tr("Cette action est irréversible. Pensez à exporter vos données avant."),
      confirmLabel: tr("SUPPRIMER MON COMPTE"),
      variant: "danger",
    });
    if (!ok) return;
    setBusy(true);
    try {
      await db.account.deleteAccount({ ...form, confirm: "SUPPRIMER" }); // le serveur attend ce mot, quelle que soit la langue affichée
      toast.success(tr("Compte supprimé. Un e-mail de confirmation vous a été envoyé."));
      setTimeout(() => { window.location.href = "/"; }, 1200);
    } catch (err) { toast.error(err.message || tr("Suppression impossible")); setBusy(false); }
  }

  const pct = storage?.quota_bytes ? Math.min(100, Math.round((storage.used_bytes / storage.quota_bytes) * 100)) : null;
  return (
    <>
      <SectionTitle eyebrow={tr("ESPACE ET DROITS RGPD")} title={tr("MES DONNÉES")} />
      <div className="rv-inset p-4 mb-5">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="font-display text-[12px] uppercase tracking-[0.08em]" style={{ color: "var(--text-primary)" }}>{tr("ESPACE DE STOCKAGE")}</div>
          <div className="font-body text-[13px] tabular-nums" style={{ color: "var(--text-secondary)" }}>
            {storage ? `${formatBytes(storage.used_bytes)}${storage.quota_bytes ? tr(" sur {p0}", { p0: formatBytes(storage.quota_bytes) }) : tr(" utilisés (illimité)")}` : tr("Calcul en cours")}
          </div>
        </div>
        {pct !== null && (
          <div className="mt-3 h-2 overflow-hidden" style={{ background: "var(--bg-elevated)", borderRadius: "var(--r-pill)" }} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={tr("Espace utilisé")}>
            <div className="h-full transition-all" style={{ width: `${pct}%`, borderRadius: "var(--r-pill)", background: pct > 90 ? "var(--crimson)" : pct > 75 ? "var(--amber)" : "var(--gold)" }} />
          </div>
        )}
        {storage && <p className="font-body text-[12px] mt-2" style={{ color: "var(--text-muted)" }}>{tr("Taille maximale par fichier :")}{" "}{formatBytes(storage.max_upload_bytes)}{tr(". Tous les fichiers sont chiffrés sur nos serveurs.")}</p>}
      </div>

      <div className="rv-inset p-4 mb-5 flex items-start justify-between gap-4 flex-wrap">
        <div className="max-w-xl">
          <div className="font-display text-[12px] uppercase tracking-[0.08em]" style={{ color: "var(--text-primary)" }}>{tr("EXPORTER MES DONNÉES")}</div>
          <p className="font-body text-[13px] mt-1" style={{ color: "var(--text-secondary)" }}>{tr("Un fichier JSON avec votre compte, vos fichiers suivis, liens, journaux de traçabilité, alertes et demandes (droit d'accès et de portabilité).")}</p>
        </div>
        <button className="btn-secondary inline-flex items-center gap-2" onClick={doExport} disabled={exporting}>
          {exporting ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Download size={14} aria-hidden />}{" "}{tr("EXPORTER")}</button>
      </div>

      <div className="p-4" style={{ background: "var(--crimson-bg)", borderRadius: "var(--r-md)" }}>
        <div className="font-display text-[12px] uppercase tracking-[0.08em]" style={{ color: "var(--crimson)" }}>{tr("SUPPRIMER MON COMPTE")}</div>
        <p className="font-body text-[13px] mt-1" style={{ color: "var(--text-secondary)" }}>{tr("Effacement définitif du compte et de toutes les données associées (droit à l'effacement).")}</p>
        {!deleting ? (
          <button className="btn-danger mt-3 inline-flex items-center gap-2" onClick={() => setDeleting(true)}><Trash2 size={14} aria-hidden />{" "}{tr("SUPPRIMER MON COMPTE")}</button>
        ) : (
          <form onSubmit={doDelete} className="mt-4 space-y-3 max-w-md">
            <div>
              <label htmlFor="del-pw" className="label-tech block mb-1">{tr("MOT DE PASSE")}</label>
              <input id="del-pw" type="password" className="rv-input" required autoComplete="current-password" value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} />
            </div>
            {user?.mfa_enabled && (
              <div>
                <label htmlFor="del-code" className="label-tech block mb-1">{tr("CODE DE DOUBLE AUTHENTIFICATION")}</label>
                <input id="del-code" className="rv-input text-center" inputMode="numeric" maxLength={6} required value={form.code} onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.replace(/\D/g, "") }))} style={{ letterSpacing: "0.3em" }} />
              </div>
            )}
            <div>
              <label htmlFor="del-confirm" className="label-tech block mb-1">{tr("SAISISSEZ « SUPPRIMER »")}</label>
              <input id="del-confirm" className="rv-input" required value={form.confirm} onChange={(e) => setForm((f) => ({ ...f, confirm: e.target.value }))} autoComplete="off" />
            </div>
            <div className="flex gap-2 flex-wrap">
              <button className="btn-danger" disabled={busy || !["SUPPRIMER", tr("SUPPRIMER").toUpperCase()].includes(form.confirm.trim().toUpperCase()) || !form.password}>{busy ? tr("SUPPRESSION EN COURS") : tr("SUPPRIMER DÉFINITIVEMENT")}</button>
              <button type="button" className="btn-secondary" onClick={() => { setDeleting(false); setForm({ password: "", code: "", confirm: "" }); }}>{tr("ANNULER")}</button>
            </div>
          </form>
        )}
      </div>
    </>
  );
}

function FieldsSkeleton({ rows = 6 }) {
  return (
    <div className="space-y-4" aria-busy="true" aria-label={tr("Chargement")}>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i}>
          <div className="rv-skeleton h-3 w-24 mb-2" />
          <div className="rv-skeleton h-10 w-full" />
        </div>
      ))}
    </div>
  );
}
