import { db } from '@/api/client';

import { useState, useEffect } from "react";

import { toast } from "sonner";
import { Loader2, Building2, Share2, Phone, FileText, CreditCard, Plus, Check } from "lucide-react";
import { tr } from "@/i18n";

export default function SiteConfigPanel() {
  const [config, setConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const configs = await db.entities.SiteConfig.list();
        // Valeurs de repli affichées sur le landing page, pré-remplies pour être réellement éditables
        const DISPLAY_DEFAULTS = {
          company_name: "REVONE",
          footer_text: tr("« Chaque fichier a une mémoire. Revone aussi. »"),
          copyright_text: tr("© 2025 REVONE. TOUS DROITS RÉSERVÉS"),
          footer_description: tr("STARTUP IVOIRIENNE, CÔTE D'IVOIRE"),
          pricing_plans: [
            { name: "STARTER", classif: "PUBLIC", access: "20 liens/mois", lvl: "NIVEAU 1", cost: "GRATUIT", recommended: false },
            { name: "PRO", classif: "CONFIDENTIEL", access: tr("Illimité"), lvl: "NIVEAU 3 : TOUTES PROTECTIONS", cost: "29 000 FCFA / mois", recommended: true },
            { name: "ENTERPRISE", classif: "TOP SECRET", access: tr("Illimité + API"), lvl: "NIVEAU 5 + SLA", cost: tr("Sur devis"), recommended: false },
          ],
        };

        if (configs.length > 0) {
          const c = configs[0];
          // Pré-remplir chaque champ vide avec la valeur réellement affichée sur le site
          setConfig({
            ...c,
            company_name: c.company_name || DISPLAY_DEFAULTS.company_name,
            footer_text: c.footer_text || DISPLAY_DEFAULTS.footer_text,
            copyright_text: c.copyright_text || DISPLAY_DEFAULTS.copyright_text,
            footer_description: c.footer_description || DISPLAY_DEFAULTS.footer_description,
            pricing_plans: (c.pricing_plans && c.pricing_plans.length > 0) ? c.pricing_plans : DISPLAY_DEFAULTS.pricing_plans,
          });
        } else {
          setConfig({
            ...DISPLAY_DEFAULTS,
            tagline: "",
            description: "",
            email: "",
            phone: "",
            address: "",
            linkedin: "",
            twitter: "",
            instagram: "",
            facebook: "",
            youtube: "",
            support_email: "",
            sales_email: "",
          });
        }
      } catch {
        toast.error(tr("Erreur lors du chargement de la configuration"));
      }
      setLoading(false);
    })();
  }, []);

  const set = (k, v) => setConfig((c) => ({ ...c, [k]: v }));

  function addPlan() {
    setConfig((c) => ({
      ...c,
      pricing_plans: [...(c.pricing_plans || []), { name: "", classif: "", access: "", lvl: "", cost: "", recommended: false }],
    }));
  }

  function updatePlan(index, key, value) {
    setConfig((c) => ({
      ...c,
      pricing_plans: (c.pricing_plans || []).map((p, i) => (i === index ? { ...p, [key]: value } : p)),
    }));
  }

  function removePlan(index) {
    setConfig((c) => ({
      ...c,
      pricing_plans: (c.pricing_plans || []).filter((_, i) => i !== index),
    }));
  }

  async function handleSave() {
    setSaving(true);
    try {
      if (config.id) {
        await db.entities.SiteConfig.update(config.id, config);
      } else {
        await db.entities.SiteConfig.create(config);
      }
      toast.success(tr("Configuration enregistrée, visible par les utilisateurs"));
    } catch {
      toast.error(tr("Erreur lors de l'enregistrement"));
    }
    setSaving(false);
  }

  if (loading) {
    return (
      <div className="p-10 text-center">
        <Loader2 size={24} className="animate-spin mx-auto" style={{ color: "var(--gold)" }} />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Identité de l'entreprise */}
      <Section icon={<Building2 size={16} />} title={tr("IDENTITÉ DE L'ENTREPRISE")} subtitle={tr("Données visibles publiquement sur la page d'accueil")}>
        <Field label={tr("NOM DE L'ENTREPRISE")} value={config.company_name} onChange={(v) => set("company_name", v)} />
        <Field label={tr("SLOGAN / TAGLINE")} value={config.tagline} onChange={(v) => set("tagline", v)} />
        <FieldArea label={tr("DESCRIPTION")} value={config.description} onChange={(v) => set("description", v)} />
        <Field label={tr("TEXTE DU FOOTER")} value={config.footer_text} onChange={(v) => set("footer_text", v)} />
      </Section>

      {/* Coordonnées */}
      <Section icon={<Phone size={16} />} title={tr("COORDONNÉES DE CONTACT")} subtitle={tr("Email et téléphone affichés sur la page d'accueil")}>
        <div className="grid grid-cols-2 gap-4">
          <Field label={tr("EMAIL PRINCIPAL")} value={config.email} onChange={(v) => set("email", v)} />
          <Field label={tr("TÉLÉPHONE")} value={config.phone} onChange={(v) => set("phone", v)} />
          <Field label={tr("EMAIL SUPPORT")} value={config.support_email} onChange={(v) => set("support_email", v)} />
          <Field label={tr("EMAIL COMMERCIAL")} value={config.sales_email} onChange={(v) => set("sales_email", v)} />
        </div>
        <Field label={tr("ADRESSE")} value={config.address} onChange={(v) => set("address", v)} />
      </Section>

      {/* Réseaux sociaux */}
      <Section icon={<Share2 size={16} />} title={tr("RÉSEAUX SOCIAUX")} subtitle={tr("Liens affichés dans le footer de la page d'accueil")}>
        <div className="grid grid-cols-2 gap-4">
          <Field label={tr("LINKEDIN")} value={config.linkedin} onChange={(v) => set("linkedin", v)} placeholder={tr("https://linkedin.com/company/...")} />
          <Field label={tr("TWITTER / X")} value={config.twitter} onChange={(v) => set("twitter", v)} placeholder={tr("https://twitter.com/...")} />
          <Field label={tr("INSTAGRAM")} value={config.instagram} onChange={(v) => set("instagram", v)} placeholder={tr("https://instagram.com/...")} />
          <Field label={tr("FACEBOOK")} value={config.facebook} onChange={(v) => set("facebook", v)} placeholder={tr("https://facebook.com/...")} />
          <Field label={tr("YOUTUBE")} value={config.youtube} onChange={(v) => set("youtube", v)} placeholder={tr("https://youtube.com/...")} />
        </div>
      </Section>

      {/* Pied de page & Copyright */}
      <Section icon={<FileText size={16} />} title={tr("PIED DE PAGE & COPYRIGHT")} subtitle={tr("Texte affiché en bas de la page d'accueil")}>
        <Field label={tr("TEXTE DU COPYRIGHT")} value={config.copyright_text} onChange={(v) => set("copyright_text", v)} placeholder={tr("© 2025 REVONE. TOUS DROITS RÉSERVÉS")} />
        <Field label={tr("DESCRIPTION (BAS DE PAGE DROIT)")} value={config.footer_description} onChange={(v) => set("footer_description", v)} placeholder={tr("STARTUP IVOIRIENNE, CÔTE D'IVOIRE")} />
      </Section>

      {/* Packs d'abonnement */}
      <Section icon={<CreditCard size={16} />} title={tr("PACKS D'ABONNEMENT")} subtitle={tr("Tarifs affichés sur la page d'accueil. Modifiez les prix et les détails ici.")}>
        {(config.pricing_plans || []).map((plan, i) => (
          <div key={i} className="rv-inset p-4">
            <div className="flex items-center justify-between mb-3">
              <span className="label-tech" style={{ color: "var(--gold-dark)" }}>{tr("PLAN")}{" "}{i + 1}</span>
              <button onClick={() => removePlan(i)} className="font-display text-[10px] uppercase tracking-[0.1em] px-2 py-1 transition-colors" style={{ color: "var(--crimson)", background: "var(--crimson-bg)", borderRadius: "var(--r-sm)", cursor: "pointer" }}>{tr("SUPPRIMER")}</button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label={tr("NOM DU PLAN")} value={plan.name} onChange={(v) => updatePlan(i, "name", v)} />
              <Field label={tr("CLASSIFICATION")} value={plan.classif} onChange={(v) => updatePlan(i, "classif", v)} />
              <Field label={tr("ACCÈS")} value={plan.access} onChange={(v) => updatePlan(i, "access", v)} />
              <Field label={tr("NIVEAU DE PROTECTION")} value={plan.lvl} onChange={(v) => updatePlan(i, "lvl", v)} />
              <Field label={tr("COÛT")} value={plan.cost} onChange={(v) => updatePlan(i, "cost", v)} />
              <div>
                <label className="label-tech block mb-2">{tr("RECOMMANDÉ")}</label>
                <button
                  onClick={() => updatePlan(i, "recommended", !plan.recommended)}
                  className="w-full flex items-center justify-between px-3 py-2.5 transition-colors"
                  style={{ background: plan.recommended ? "var(--gold-subtle)" : "var(--fill-input)", boxShadow: plan.recommended ? "inset 0 0 0 1.5px var(--gold)" : "none", borderRadius: "var(--r-sm)", cursor: "pointer" }}
                >
                  <span className="font-body text-[12px]" style={{ color: "var(--text-primary)" }}>{plan.recommended ? tr("OUI") : tr("NON")}</span>
                  <span className="inline-flex items-center justify-center" style={{ width: 18, height: 18, background: plan.recommended ? "var(--gold)" : "transparent", boxShadow: plan.recommended ? "none" : "inset 0 0 0 1.5px var(--border-input)", borderRadius: "var(--r-xs)" }}>
                    {plan.recommended && <Check size={12} color="white" />}
                  </span>
                </button>
              </div>
            </div>
          </div>
        ))}
        <button onClick={addPlan} className="btn-secondary w-full inline-flex items-center justify-center gap-2" style={{ cursor: "pointer" }}>
          <Plus size={14} />{" "}{tr("AJOUTER UN PLAN")}</button>
      </Section>

      {/* Bouton sauvegarder */}
      <div className="flex justify-end">
        <button onClick={handleSave} disabled={saving} className="btn-primary inline-flex items-center gap-2">
          <span>{saving ? tr("ENREGISTREMENT EN COURS") : tr("ENREGISTRER LA CONFIGURATION")}</span>
        </button>
      </div>
    </div>
  );
}

function Section({ icon, title, subtitle, children }) {
  return (
    <div className="rv-card p-6">
      <div className="flex items-start gap-3 mb-5 pb-4" style={{ borderBottom: "1px solid var(--separator)" }}>
        <span style={{ color: "var(--gold-dark)" }}>{icon}</span>
        <div>
          <div className="font-display text-[14px]" style={{ color: "var(--text-primary)" }}>{title}</div>
          <div className="font-body text-[12px] mt-0.5" style={{ color: "var(--text-muted)" }}>{subtitle}</div>
        </div>
      </div>
      <div className="space-y-4">{children}</div>
    </div>
  );
}

function Field({ label, value, onChange, placeholder }) {
  return (
    <div>
      <label className="label-tech block mb-2">{label}</label>
      <input value={value || ""} onChange={(e) => onChange(e.target.value)} className="rv-input" placeholder={placeholder} />
    </div>
  );
}

function FieldArea({ label, value, onChange }) {
  return (
    <div>
      <label className="label-tech block mb-2">{label}</label>
      <textarea value={value || ""} onChange={(e) => onChange(e.target.value)} rows={3} className="rv-input" />
    </div>
  );
}