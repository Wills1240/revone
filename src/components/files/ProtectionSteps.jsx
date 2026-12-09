import { useId } from "react";
import { AlertTriangle, Copy, Download, Eye, FileText, Fingerprint, Lock, Send, Shield } from "lucide-react";
import CustomSelect from "@/components/revone/CustomSelect";
import Collapse from "@/components/revone/Collapse";
import { ChoiceGroup, TextField, Toggle } from "./formControls";
import { CODE_TTL_OPTIONS, EXPIRY_OPTIONS, MAX_VIEWS_OPTIONS, formatMinutes, riskWarnings, withValueOption } from "./fileUtils";
import { tr } from "@/i18n";

/* Étape 1 : destinataire */
export function RecipientStep({ cfg, up }) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <TextField label={tr("PRÉNOM DU DESTINATAIRE *")} required autoComplete="off" value={cfg.recipient_first_name} onChange={(v) => up("recipient_first_name", v)} />
        <TextField label={tr("NOM DU DESTINATAIRE *")} required autoComplete="off" value={cfg.recipient_last_name} onChange={(v) => up("recipient_last_name", v)} />
      </div>
      <TextField label={tr("EMAIL DESTINATAIRE")} type="email" autoComplete="off" value={cfg.recipient_email} onChange={(v) => up("recipient_email", v)} />
    </div>
  );
}

/* Étape 2 : protections. Les réglages qui dépendent d'une protection se déroulent sous elle (Collapse). */
export function ProtectionsStep({ cfg, up, upWm }) {
  const uid = useId();
  const wmTextId = `${uid}-wm-text`;
  const wmPanelId = `${uid}-wm`;
  const stegoPanelId = `${uid}-stego`;
  const requestPanelId = `${uid}-request`;
  const relaxedRisks = riskWarnings(cfg);
  return (
    <div className="space-y-3">
      <div className="label-tech mb-2">{tr("9 PROTECTIONS GRANULAIRES")}</div>
      <Toggle icon={<Eye size={14} />} label={tr("Watermark dynamique sur toutes les pages")} value={cfg.watermark} onChange={(v) => up("watermark", v)} controls={wmPanelId} />
      {/* !mt-0 : un dépliant replié ne doit pas laisser d'espace ; l'écart est porté par son contenu */}
      <Collapse open={!!cfg.watermark} id={wmPanelId} className="!mt-0">
        <div className="pt-3 ps-2 pe-1 space-y-3">
          <div>
            <label htmlFor={wmTextId} className="label-tech block mb-2">{tr("PHRASE DU WATERMARK")}</label>
            <input id={wmTextId} value={cfg.watermark_text} onChange={(e) => up("watermark_text", e.target.value)} className="rv-input" placeholder={tr("Ex : CONFIDENTIEL, NE PAS DIFFUSER")} maxLength={80} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <ChoiceGroup label={tr("TAILLE")} value={cfg.wm_config?.size || "medium"} onChange={(v) => upWm("size", v)}
              options={[{ v: "small", l: "Petit" }, { v: "medium", l: "Moyen" }, { v: "large", l: "Grand" }]} />
            <ChoiceGroup label={tr("OPACITÉ")} value={cfg.wm_config?.opacity ?? 0.5} onChange={(v) => upWm("opacity", v)}
              options={[{ v: 0.25, l: tr("Léger") }, { v: 0.5, l: "Moyen" }, { v: 0.75, l: "Fort" }]} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <ChoiceGroup label={tr("ROTATION")} uppercase={false} value={cfg.wm_config?.rotation ?? -30} onChange={(v) => upWm("rotation", v)}
              options={[{ v: -45, l: "-45°" }, { v: -30, l: "-30°" }, { v: 0, l: "0°" }, { v: 45, l: "45°" }]} />
            <ChoiceGroup label={tr("DISPOSITION")} value={cfg.wm_config?.pattern ?? "tiled"} onChange={(v) => upWm("pattern", v)}
              options={[{ v: "tiled", l: tr("Mosaïque") }, { v: "center", l: tr("Centré") }]} />
          </div>
          <div className="font-body text-[11px]" style={{ color: "var(--text-muted)" }}>{tr("Le watermark est gravé dans le fichier téléchargé ou imprimé (PDF, images, Word, Excel, PowerPoint, texte) et reste visible hors plateforme.")}</div>
        </div>
      </Collapse>
      <Toggle icon={<Download size={14} />} label={tr("Bloquer le téléchargement")} value={cfg.block_download} onChange={(v) => up("block_download", v)} />
      <Toggle icon={<Copy size={14} />} label={tr("Bloquer le copier-coller")} value={cfg.block_copy} onChange={(v) => up("block_copy", v)} />
      <Toggle icon={<FileText size={14} />} label={tr("Bloquer l'impression")} value={cfg.block_print} onChange={(v) => up("block_print", v)} />
      <Toggle icon={<AlertTriangle size={14} />} label={tr("Détection et journalisation des captures")} value={cfg.block_screenshot} onChange={(v) => up("block_screenshot", v)} />
      <Toggle icon={<Lock size={14} />} label={tr("Détection des outils développeur")} value={cfg.block_devtools} onChange={(v) => up("block_devtools", v)} />
      <Toggle icon={<Lock size={14} />} label={tr("Exiger l'email avant accès")} value={cfg.require_email} onChange={(v) => up("require_email", v)} />
      <Toggle icon={<Shield size={14} />} label={tr("Verrouillage géographique")} value={cfg.geo_lock} onChange={(v) => up("geo_lock", v)} />
      <Toggle icon={<Fingerprint size={14} />} label={tr("Empreinte invisible (12 caractères gravés sur chaque copie)")} value={cfg.stego_combination} onChange={(v) => up("stego_combination", v)} controls={stegoPanelId} />
      <Collapse open={!!cfg.stego_combination} id={stegoPanelId} className="!mt-0">
        <div className="pt-3 ps-2 pe-1 font-body text-[11px]" style={{ color: "var(--text-muted)" }}>{tr("Une empreinte unique de 12 caractères est gravée de façon invisible sur chaque copie. Elle est")}{" "}<strong>{tr("permanente")}</strong>{" "}{tr("pour ce fichier et peut être extraite depuis l'espace Empreinte invisible pour prouver la propriété en cas de fuite.")}</div>
      </Collapse>

      <div className="pt-3 mt-1" style={{ borderTop: "1px solid var(--separator)" }}>
        <div className="label-tech mb-2" style={{ color: "var(--gold-dark)" }}>{tr("DEMANDES D'AUTORISATION")}</div>
        <Toggle icon={<Send size={14} />} label={tr("Autoriser le lecteur à faire une demande (téléchargement, copie, impression)")} value={cfg.allow_request} onChange={(v) => up("allow_request", v)} controls={requestPanelId} />
        <Collapse open={!cfg.allow_request} id={requestPanelId}>
          <div className="pt-1 ps-2 pe-1 flex items-start gap-1.5 font-body text-[11px]" style={{ color: "var(--amber)" }}>
            <AlertTriangle size={12} className="mt-[2px] flex-shrink-0" aria-hidden />
            <span>{tr("Le lecteur ne pourra pas faire de demande : les actions bloquées seront simplement refusées, sans recours.")}</span>
          </div>
        </Collapse>
      </div>
      <Collapse open={relaxedRisks.length > 0} className="!mt-0">
        <div className="pt-4">
          <div className="p-4" style={{ background: "var(--crimson-bg)", borderRadius: "var(--r-md)" }}>
            <div className="flex items-center gap-2 label-tech mb-2" style={{ color: "var(--crimson)" }}><AlertTriangle size={14} aria-hidden />{" "}{tr("RISQUES SI VOUS AUTORISEZ CES ACTIONS")}</div>
            <ul className="space-y-1 font-body text-[12px] list-disc ps-4" style={{ color: "var(--text-secondary)" }}>
              {relaxedRisks.map((r) => <li key={r}>{r}</li>)}
            </ul>
          </div>
        </div>
      </Collapse>
    </div>
  );
}

/* Étape 3 : durée et code d'accès */
export function DurationStep({ cfg, up }) {
  const ttlPanelId = `${useId()}-ttl`;
  const expiryOptions = withValueOption(EXPIRY_OPTIONS, String(cfg.expires_in_days), (v) => `${v} jour${Number(v) > 1 ? "s" : ""}`);
  const viewOptions = withValueOption(MAX_VIEWS_OPTIONS, String(cfg.max_views || 0), (v) => `${v} consultation${Number(v) > 1 ? "s" : ""}`);
  const ttlOptions = withValueOption(CODE_TTL_OPTIONS.map((o) => ({ value: String(o.minutes), label: o.label })), String(cfg.code_ttl_minutes), formatMinutes);
  return (
    <div className="space-y-4">
      <CustomSelect label={tr("EXPIRATION DU LIEN")} value={String(cfg.expires_in_days)} onChange={(v) => up("expires_in_days", Number(v))} options={expiryOptions} />
      <CustomSelect label={tr("NOMBRE MAXIMAL DE CONSULTATIONS")} value={String(cfg.max_views || 0)} onChange={(v) => up("max_views", Number(v))} options={viewOptions} />
      <div className="font-body text-[11px]" style={{ color: "var(--text-muted)", marginTop: -10 }}>
        {cfg.expires_in_days === 0 ? tr("Aucune expiration") : tr("Expire dans {p0} jour(s)", { p0: cfg.expires_in_days })}
      </div>
      <div className="pt-4" style={{ borderTop: "1px solid var(--separator)" }}>
        <div className="label-tech mb-3">{tr("CODE D'ACCÈS : DOUBLE AUTHENTIFICATION")}</div>
        <Toggle icon={<Lock size={14} />} label={tr("Exiger un code d'accès")} value={cfg.code_required} onChange={(v) => up("code_required", v)} controls={ttlPanelId} />
        <Collapse open={!!cfg.code_required} id={ttlPanelId}>
          <div className="pt-3">
            <CustomSelect label={tr("DURÉE DE VIE DU CODE")} value={String(cfg.code_ttl_minutes)} onChange={(v) => up("code_ttl_minutes", Number(v))} options={ttlOptions} />
          </div>
        </Collapse>
      </div>
    </div>
  );
}
