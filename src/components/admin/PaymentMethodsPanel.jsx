import { db } from '@/api/client';

import { useState, useEffect } from "react";

import { toast } from "sonner";
import { confirmAction } from "@/lib/confirmDialog";
import {
  CreditCard, Smartphone, Plus, Trash2, Loader2, Save, X, Check,
  Power, Upload, Eye, EyeOff, Key, Building2, Globe,
} from "lucide-react";
import { tr } from "@/i18n";

const TYPE_OPTIONS = [
  { value: "card", label: tr("Carte bancaire"), icon: CreditCard },
  { value: "mobile_money", label: tr("Mobile Money"), icon: Smartphone },
  { value: "bank_transfer", label: tr("Virement bancaire"), icon: Building2 },
  { value: "wallet", label: tr("Portefeuille"), icon: CreditCard },
];

const PROVIDER_PRESETS = {
  stripe: { name: "Stripe", api_base_url: "https://api.stripe.com/v1", type: "card" },
  flutterwave: { name: "Flutterwave", api_base_url: "https://api.flutterwave.com/v3", type: "card" },
  cinetpay: { name: "CinetPay", api_base_url: "https://api-checkout.cinetpay.com/v2", type: "mobile_money" },
  paystack: { name: "Paystack", api_base_url: "https://api.paystack.co", type: "card" },
  orange_money: { name: "Orange Money CI", type: "mobile_money" },
  mtn_money: { name: "MTN MoMo", type: "mobile_money" },
  moov_money: { name: "Moov Money", type: "mobile_money" },
  wave: { name: "Wave", type: "mobile_money" },
};

export default function PaymentMethodsPanel() {
  const [methods, setMethods] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null); // method being created/edited

  async function load() {
    setLoading(true);
    try {
      const data = await db.entities.PaymentMethod.list("display_order");
      setMethods(data);
    } catch {
      toast.error(tr("Erreur lors du chargement des moyens de paiement"));
    }
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  async function toggleActive(method) {
    try {
      await db.entities.PaymentMethod.update(method.id, { is_active: !method.is_active });
      toast.success(method.is_active ? tr("Moyen de paiement désactivé") : tr("Moyen de paiement activé"));
      load();
    } catch {
      toast.error(tr("Erreur lors du changement de statut"));
    }
  }

  async function deleteMethod(method) {
    const ok = await confirmAction({
      title: tr("SUPPRIMER LE MOYEN DE PAIEMENT"),
      message: tr("Supprimer définitivement « {p0} » ?", { p0: method.name }),
      detail: tr("Cette configuration sera retirée de la plateforme."),
      confirmLabel: tr("SUPPRIMER"),
      variant: "danger",
    });
    if (!ok) return;
    try {
      await db.entities.PaymentMethod.delete(method.id);
      toast.success(tr("Moyen de paiement supprimé"));
      load();
    } catch {
      toast.error(tr("Erreur lors de la suppression"));
    }
  }

  function startNew() {
    setEditing({
      name: "",
      type: "card",
      provider: "",
      api_key: "",
      api_secret: "",
      api_base_url: "",
      merchant_id: "",
      webhook_url: "",
      logo_url: "",
      description: "",
      is_active: false,
      display_order: methods.length,
      supported_currencies: ["FCFA"],
      config: { environment: "test", min_amount: null, max_amount: null },
    });
  }

  if (loading) {
    return (
      <div className="p-10 text-center">
        <Loader2 size={24} className="animate-spin mx-auto" style={{ color: "var(--gold)" }} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* En-tête */}
      <div className="rv-card p-5 flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <CreditCard size={20} style={{ color: "var(--gold-dark)" }} />
          <div>
            <div className="font-display text-[14px]" style={{ color: "var(--text-primary)" }}>{tr("MOYENS DE PAIEMENT")}</div>
            <div className="font-body text-[12px]" style={{ color: "var(--text-muted)" }}>{tr("Configurez chaque moyen de paiement de A à Z : API, logo, activation.")}{" "}{methods.filter(m => m.is_active).length}{" "}{tr("actif(s) sur")}{" "}{methods.length}.
            </div>
          </div>
        </div>
        <button onClick={startNew} className="btn-primary inline-flex items-center gap-2">
          <Plus size={14} style={{ position: "relative", zIndex: 1 }} /><span>{tr("AJOUTER")}</span>
        </button>
      </div>

      {/* Liste des moyens de paiement */}
      {methods.length === 0 && !editing ? (
        <div className="rv-card p-10 text-center">
          <div className="font-display text-[12px] uppercase tracking-[0.2em] mb-2" style={{ color: "var(--text-muted)" }}>{tr("AUCUN MOYEN DE PAIEMENT")}</div>
          <p className="font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>{tr("Ajoutez votre premier moyen de paiement (carte bancaire, mobile money, etc.) pour permettre la souscription aux abonnements.")}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {methods.map((m) => {
            const typeOpt = TYPE_OPTIONS.find((t) => t.value === m.type);
            const TypeIcon = typeOpt?.icon || CreditCard;
            return (
              <div key={m.id} className="rv-card p-4 flex items-center gap-4">
                {/* Logo */}
                <div className="flex items-center justify-center flex-shrink-0 overflow-hidden"
                  style={{ width: 56, height: 40, background: "var(--bg-surface)", borderRadius: "var(--r-sm)" }}>
                  {m.logo_url ? (
                    <img src={m.logo_url} alt={m.name} style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }} />
                  ) : (
                    <TypeIcon size={20} style={{ color: "var(--text-muted)" }} />
                  )}
                </div>

                {/* Infos */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-body text-[14px]" style={{ color: "var(--text-primary)" }}>{m.name}</span>
                    <span className="inline-flex items-center gap-1 font-display text-[9px] uppercase tracking-[0.1em] px-2 py-0.5"
                      style={{ background: "var(--bg-surface)", color: "var(--text-muted)", borderRadius: "var(--r-pill)" }}>
                      <TypeIcon size={10} /> {typeOpt?.label || m.type}
                    </span>
                    {m.is_active ? (
                      <span className="inline-flex items-center gap-1 font-display text-[9px] uppercase tracking-[0.1em] px-2 py-0.5"
                        style={{ background: "var(--emerald-bg)", color: "var(--emerald)", borderRadius: "var(--r-pill)" }}>
                        <Check size={10} />{" "}{tr("ACTIF")}</span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-display text-[9px] uppercase tracking-[0.1em] px-2 py-0.5"
                        style={{ background: "var(--bg-surface)", color: "var(--text-muted)", borderRadius: "var(--r-pill)" }}>{tr("INACTIF")}</span>
                    )}
                  </div>
                  <div className="mt-1 flex items-center gap-2 flex-wrap font-display text-[10px] uppercase tracking-[0.1em]" style={{ color: "var(--text-muted)" }}>
                    <span>{m.provider || tr("Sans fournisseur")}</span>
                    <Dot />
                    <span>{(m.supported_currencies || []).join(", ") || tr("Sans devise")}</span>
                    <Dot />
                    <span>{m.config?.environment === "live" ? tr("PRODUCTION") : tr("TEST")}</span>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2 flex-shrink-0">
                  <button onClick={() => setEditing({ ...m, supported_currencies: m.supported_currencies || [], config: m.config || { environment: "test" } })}
                    className="btn-secondary" style={{ padding: "8px 12px" }}>{tr("CONFIGURER")}</button>
                  <button onClick={() => toggleActive(m)}
                    className="inline-flex items-center justify-center transition-colors"
                    style={{
                      width: 36, height: 36, borderRadius: "var(--r-sm)",
                      background: m.is_active ? "var(--emerald-bg)" : "var(--fill-input)",
                      color: m.is_active ? "var(--emerald)" : "var(--text-muted)",
                    }}
                    title={m.is_active ? tr("Désactiver") : tr("Activer")}>
                    <Power size={14} />
                  </button>
                  <button onClick={() => deleteMethod(m)}
                    className="inline-flex items-center justify-center transition-colors hover:bg-[var(--crimson-bg)]"
                    style={{ width: 36, height: 36, borderRadius: "var(--r-sm)", color: "var(--crimson)" }}
                    title={tr("Supprimer")}>
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Formulaire d'édition */}
      {editing && (
        <PaymentMethodEditor
          method={editing}
          isNew={!methods.find((m) => m.id === editing.id)}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); load(); }}
        />
      )}
    </div>
  );
}

/* Éditeur de moyen de paiement */
function PaymentMethodEditor({ method, isNew, onClose, onSaved }) {
  const [form, setForm] = useState(method);
  const [saving, setSaving] = useState(false);
  const [showSecret, setShowSecret] = useState(false);

  function up(k, v) { setForm((f) => ({ ...f, [k]: v })); }
  function upConfig(k, v) { setForm((f) => ({ ...f, config: { ...(f.config || {}), [k]: v } })); }
  function upCurrencies(val) {
    const arr = val.split(",").map((s) => s.trim().toUpperCase()).filter(Boolean);
    up("supported_currencies", arr);
  }

  function applyPreset(presetKey) {
    const p = PROVIDER_PRESETS[presetKey];
    if (!p) return;
    setForm((f) => ({ ...f, provider: p.name, type: p.type, api_base_url: p.api_base_url || f.api_base_url }));
  }

  async function handleSave() {
    if (!form.name.trim()) {
      toast.error(tr("Le nom du moyen de paiement est requis"));
      return;
    }
    setSaving(true);
    try {
      if (form.id) {
        await db.entities.PaymentMethod.update(form.id, form);
      } else {
        await db.entities.PaymentMethod.create(form);
      }
      toast.success(isNew ? tr("Moyen de paiement ajouté") : tr("Moyen de paiement mis à jour"));
      onSaved();
    } catch {
      toast.error(tr("Erreur lors de l'enregistrement"));
    }
    setSaving(false);
  }

  async function handleLogoUpload(file) {
    if (!file) return;
    try {
      const { file_url } = await db.integrations.Core.UploadPublicFile({ file });
      up("logo_url", file_url);
      toast.success(tr("Logo importé"));
    } catch {
      toast.error(tr("Erreur lors de l'import du logo"));
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end animate-fade-in">
      <div className="absolute inset-0" style={{ background: "rgba(0,0,0,0.5)" }} onClick={onClose} />
      <div className="relative w-full max-w-xl h-full overflow-y-auto" style={{ background: "var(--bg-elevated)", borderRadius: "var(--r-xl) 0 0 var(--r-xl)", boxShadow: "var(--shadow-float)" }}>

        {/* Header */}
        <div className="sticky top-0 z-10 px-5 py-4 flex items-center justify-between"
          style={{ background: "var(--bg-elevated)", borderBottom: "1px solid var(--separator)" }}>
          <div>
            <div className="label-tech">{isNew ? tr("NOUVEAU MOYEN DE PAIEMENT") : tr("CONFIGURATION")}</div>
            <div className="font-display text-[15px] mt-1 truncate max-w-xs" style={{ color: "var(--text-primary)" }}>
              {form.name || tr("Nouveau moyen")}
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-rv-sm" style={{ color: "var(--text-muted)" }}><X size={18} /></button>
        </div>

        <div className="p-5 space-y-6">
          {/* Presets rapides */}
          {isNew && (
            <div>
              <label className="label-tech block mb-2">{tr("MODÈLES PRÉCONFIGURÉS")}</label>
              <div className="flex flex-wrap gap-2">
                {Object.keys(PROVIDER_PRESETS).map((key) => {
                  const p = PROVIDER_PRESETS[key];
                  return (
                    <button key={key} type="button" onClick={() => applyPreset(key)}
                      className="font-display text-[10px] uppercase tracking-[0.08em] px-3 py-2 transition-colors"
                      style={{ background: "var(--fill-input)", borderRadius: "var(--r-sm)", color: "var(--text-secondary)" }}>
                      {p.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Identité */}
          <SubSection title={tr("IDENTITÉ")}>
            <Field label={tr("NOM AFFICHÉ *")} value={form.name} onChange={(v) => up("name", v)} placeholder={tr("Ex: Orange Money CI")} />
            <div>
              <label className="label-tech block mb-2">{tr("TYPE")}</label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {TYPE_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = form.type === opt.value;
                  return (
                    <button key={opt.value} type="button" onClick={() => up("type", opt.value)}
                      className="flex flex-col items-center gap-1 py-3 transition-colors"
                      style={{
                        background: active ? "var(--gold-subtle)" : "var(--fill-input)",
                        boxShadow: active ? "inset 0 0 0 1.5px var(--gold)" : "none",
                        borderRadius: "var(--r-sm)", color: active ? "var(--gold-dark)" : "var(--text-muted)",
                      }}>
                      <Icon size={16} />
                      <span className="font-display text-[9px] uppercase tracking-[0.05em]">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            <Field label={tr("FOURNISSEUR / AGRÉGATEUR")} value={form.provider} onChange={(v) => up("provider", v)} placeholder={tr("Ex: CinetPay, Stripe, Flutterwave")} />
            <FieldArea label={tr("DESCRIPTION")} value={form.description} onChange={(v) => up("description", v)} />
          </SubSection>

          {/* Configuration API */}
          <SubSection title={tr("CONFIGURATION API")} icon={<Key size={14} />}>
            <Field label={tr("CLÉ API (PUBLIQUE)")} value={form.api_key} onChange={(v) => up("api_key", v)} placeholder={tr("pk_test_... / API_KEY")} />
            <div>
              <label className="label-tech block mb-2">{tr("CLÉ SECRÈTE")}</label>
              <div className="relative">
                <input type={showSecret ? "text" : "password"} value={form.api_secret || ""} onChange={(e) => up("api_secret", e.target.value)} className="rv-input" style={{ paddingRight: 40 }} placeholder={tr("sk_live_... / SECRET_KEY")} />
                <button type="button" onClick={() => setShowSecret(!showSecret)} className="absolute end-2 top-1/2 -translate-y-1/2 p-1" style={{ color: "var(--text-muted)" }}>
                  {showSecret ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            </div>
            <Field label={tr("URL DE BASE API")} value={form.api_base_url} onChange={(v) => up("api_base_url", v)} placeholder={tr("https://api...")} >
              <Globe size={12} />
            </Field>
            <Field label={tr("IDENTIFIANT MARCHAND")} value={form.merchant_id} onChange={(v) => up("merchant_id", v)} placeholder={tr("Merchant ID / Store ID")} />
            <Field label={tr("URL WEBHOOK")} value={form.webhook_url} onChange={(v) => up("webhook_url", v)} placeholder={tr("https://votre-domaine.com/api/webhooks/...")} />
          </SubSection>

          {/* Logo */}
          <SubSection title={tr("LOGO")}>
            <div className="flex items-center gap-4">
              <div className="flex items-center justify-center flex-shrink-0 overflow-hidden"
                style={{ width: 72, height: 48, background: "var(--bg-surface)", borderRadius: "var(--r-sm)" }}>
                {form.logo_url ? (
                  <img src={form.logo_url} alt={tr("logo")} style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }} />
                ) : (
                  <CreditCard size={24} style={{ color: "var(--text-muted)" }} />
                )}
              </div>
              <div className="flex-1">
                <label className="btn-secondary inline-flex items-center gap-2 cursor-pointer">
                  <Upload size={12} />{" "}{tr("IMPORTER UN LOGO")}<input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleLogoUpload(f); e.target.value = ""; }} />
                </label>
                <div className="mt-2 font-body text-[11px]" style={{ color: "var(--text-muted)" }}>{tr("Ou collez une URL :")}{" "}<input value={form.logo_url || ""} onChange={(e) => up("logo_url", e.target.value)} className="rv-input mt-1" placeholder={tr("https://...")} style={{ fontSize: 11 }} />
                </div>
              </div>
            </div>
          </SubSection>

          {/* Paramètres avancés */}
          <SubSection title={tr("PARAMÈTRES AVANCÉS")}>
            <Field label={tr("DEVISES SUPPORTÉES (séparées par des virgules)")} value={(form.supported_currencies || []).join(", ")} onChange={upCurrencies} placeholder={tr("FCFA, EUR, USD")} />
            <div>
              <label className="label-tech block mb-2">{tr("ENVIRONNEMENT")}</label>
              <div className="flex gap-2">
                {[{ v: "test", l: "TEST / SANDBOX" }, { v: "live", l: "PRODUCTION" }].map((o) => (
                  <button key={o.v} type="button" onClick={() => upConfig("environment", o.v)}
                    className="flex-1 py-2.5 font-display text-[10px] uppercase tracking-[0.08em] transition-colors"
                    style={{
                      background: (form.config?.environment || "test") === o.v ? "var(--gold)" : "var(--fill-input)",
                      color: (form.config?.environment || "test") === o.v ? "#fff" : "var(--text-secondary)",
                      borderRadius: "var(--r-sm)",
                    }}>
                    {o.l}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label={tr("MONTANT MIN.")} value={form.config?.min_amount ?? ""} onChange={(v) => upConfig("min_amount", v ? Number(v) : null)} placeholder="100" type="number" />
              <Field label={tr("MONTANT MAX.")} value={form.config?.max_amount ?? ""} onChange={(v) => upConfig("max_amount", v ? Number(v) : null)} placeholder="5000000" type="number" />
            </div>
            <Field label={tr("ORDRE D'AFFICHAGE")} value={form.display_order ?? 0} onChange={(v) => up("display_order", Number(v) || 0)} type="number" />
          </SubSection>

          {/* Statut */}
          <SubSection title={tr("STATUT")}>
            <button type="button" onClick={() => up("is_active", !form.is_active)}
              className="w-full flex items-center justify-between px-4 py-3 transition-colors"
              style={{ background: form.is_active ? "var(--emerald-bg)" : "var(--fill-input)", borderRadius: "var(--r-md)" }}>
              <span className="flex items-center gap-2 font-body text-[13px]" style={{ color: "var(--text-primary)" }}>
                <Power size={14} style={{ color: form.is_active ? "var(--emerald)" : "var(--text-muted)" }} />
                {form.is_active ? tr("MOYEN DE PAIEMENT ACTIVÉ") : tr("MOYEN DE PAIEMENT DÉSACTIVÉ")}
              </span>
              <span className="inline-flex items-center justify-center" style={{ width: 18, height: 18, background: form.is_active ? "var(--emerald)" : "transparent", boxShadow: form.is_active ? "none" : "inset 0 0 0 1.5px var(--border-input)", borderRadius: "var(--r-xs)" }}>
                {form.is_active && <Check size={12} color="white" />}
              </span>
            </button>
          </SubSection>
        </div>

        {/* Footer actions */}
        <div className="sticky bottom-0 px-5 py-4 flex justify-between gap-3"
          style={{ background: "var(--bg-elevated)", borderTop: "1px solid var(--separator)" }}>
          <button onClick={onClose} className="btn-secondary flex-1">{tr("ANNULER")}</button>
          <button onClick={handleSave} disabled={saving} className="btn-primary inline-flex items-center gap-2 flex-1 justify-center">
            {saving ? <Loader2 size={14} className="animate-spin" style={{ position: "relative", zIndex: 1 }} /> : <Save size={14} style={{ position: "relative", zIndex: 1 }} />}
            <span>{saving ? tr("ENREGISTREMENT EN COURS") : tr("ENREGISTRER")}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/* Éléments d'interface */
function Dot() {
  return <span aria-hidden className="inline-block w-1 h-1 rounded-full" style={{ background: "var(--text-muted)" }} />;
}

function SubSection({ title, icon, children }) {
  return (
    <div>
      <div className="flex items-center gap-2 mb-3 pb-2" style={{ borderBottom: "1px solid var(--separator)" }}>
        {icon && <span style={{ color: "var(--gold-dark)" }}>{icon}</span>}
        <span className="label-tech">{title}</span>
      </div>
      <div className="space-y-3">{children}</div>
    </div>
  );
}

function Field({ label, value, onChange, placeholder, type = "text", children }) {
  return (
    <div>
      <label className="label-tech block mb-2 flex items-center gap-1">{children} {label}</label>
      <input type={type} value={value ?? ""} onChange={(e) => onChange(e.target.value)} className="rv-input" placeholder={placeholder} />
    </div>
  );
}

function FieldArea({ label, value, onChange }) {
  return (
    <div>
      <label className="label-tech block mb-2">{label}</label>
      <textarea value={value || ""} onChange={(e) => onChange(e.target.value)} rows={2} className="rv-input" />
    </div>
  );
}