// Modèles de protection (UX-11) : appliquer un jeu de réglages enregistré, enregistrer les réglages courants,
// supprimer un modèle (avec confirmation). Le serveur assainit les réglages et limite chaque compte à 50 modèles.
import { useCallback, useEffect, useId, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, Loader2, RefreshCw, Save, Trash2 } from "lucide-react";
import { db } from "@/api/client";
import Modal from "@/components/revone/Modal";
import CustomSelect from "@/components/revone/CustomSelect";
import Collapse from "@/components/revone/Collapse";
import {
  TEMPLATE_DESCRIPTION_MAX, TEMPLATE_LIMIT, TEMPLATE_NAME_MAX,
  defaultTemplateSettings, matchesTemplate, templateSettingsFrom,
} from "./fileUtils";

const byName = (list) => [...list].sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "fr", { sensitivity: "base" }));

export function TemplateBar({ cfg, onApply }) {
  const [templates, setTemplates] = useState([]);
  const [status, setStatus] = useState("loading"); // loading | ready | error
  const [loadError, setLoadError] = useState(null);
  const [selectedId, setSelectedId] = useState("");
  // Fenêtres : { open, session } (la session remonte le formulaire à chaque ouverture)
  const [saveWin, setSaveWin] = useState({ open: false, session: 0 });
  const [deleteWin, setDeleteWin] = useState({ open: false, target: null, session: 0 });

  const load = useCallback(async () => {
    setStatus("loading");
    setLoadError(null);
    try {
      const list = await db.entities.ProtectionTemplate.list("-created_date", TEMPLATE_LIMIT);
      setTemplates(byName(Array.isArray(list) ? list : []));
      setStatus("ready");
    } catch (err) {
      setLoadError(err);
      setStatus("error");
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const selected = templates.find((t) => t.id === selectedId) || null;
  const modified = !!selected && !matchesTemplate(cfg, selected.settings);
  const options = [{ value: "", label: "Réglages par défaut" }, ...templates.map((t) => ({ value: t.id, label: t.name, description: t.description || undefined }))];

  function choose(id) {
    setSelectedId(id);
    const t = templates.find((x) => x.id === id);
    if (t) {
      onApply(t.settings);
      toast.success(`Modèle « ${t.name} » appliqué`);
    } else {
      onApply(defaultTemplateSettings());
      toast.success("Réglages par défaut rétablis");
    }
  }

  function onSaved(saved, replaced) {
    setTemplates((ts) => byName(replaced ? ts.map((t) => (t.id === saved.id ? saved : t)) : [...ts, saved]));
    setSelectedId(saved.id);
    setSaveWin((w) => ({ ...w, open: false }));
  }

  function onDeleted(target) {
    setTemplates((ts) => ts.filter((t) => t.id !== target.id));
    setSelectedId((id) => (id === target.id ? "" : id));
    setDeleteWin((w) => ({ ...w, open: false }));
  }

  return (
    <div className="rv-inset p-4 mb-6">
      <div className="flex items-end gap-2">
        <div className="flex-1 min-w-0">
          <CustomSelect id="protection-template" label="MODÈLE" value={selectedId} onChange={choose} options={options} className=""
            disabled={status === "loading"} placeholder={status === "loading" ? "Chargement des modèles" : "Réglages par défaut"} />
        </div>
        {selected && (
          <button type="button" onClick={() => setDeleteWin((w) => ({ open: true, target: selected, session: w.session + 1 }))} aria-label={`Supprimer le modèle ${selected.name}`} title="Supprimer ce modèle"
            className="inline-flex items-center justify-center flex-shrink-0 transition-colors bg-[var(--fill-input)] hover:bg-[var(--crimson-bg)]"
            style={{ width: 42, height: 42, color: "var(--crimson)", borderRadius: "var(--r-sm)" }}>
            <Trash2 size={14} aria-hidden />
          </button>
        )}
      </div>

      {status === "error" && (
        <div role="alert" className="mt-3 flex items-start gap-2 font-body text-[12px]" style={{ color: "var(--crimson)" }}>
          <AlertTriangle size={13} className="mt-0.5 flex-shrink-0" aria-hidden />
          <span className="flex-1">Modèles indisponibles : {loadError?.message || "erreur inattendue"}.</span>
          <button type="button" onClick={load} className="inline-flex items-center gap-1 font-display text-[10px] uppercase tracking-[0.1em] flex-shrink-0" style={{ color: "var(--gold-dark)" }}>
            <RefreshCw size={11} aria-hidden /> RÉESSAYER
          </button>
        </div>
      )}
      {selected?.description && (
        <p className="mt-2 font-body text-[12px]" style={{ color: "var(--text-secondary)" }}>{selected.description}</p>
      )}
      <Collapse open={modified}>
        {selected && (
          <p className="pt-2 flex items-center gap-2 flex-wrap font-body text-[12px]" style={{ color: "var(--text-muted)" }} role="status">
            Réglages modifiés depuis ce modèle.
            <button type="button" onClick={() => onApply(selected.settings)} className="font-display text-[10px] uppercase tracking-[0.1em] underline underline-offset-2" style={{ color: "var(--gold-dark)" }}>
              RÉAPPLIQUER LE MODÈLE
            </button>
          </p>
        )}
      </Collapse>

      <button type="button" onClick={() => setSaveWin((w) => ({ open: true, session: w.session + 1 }))} disabled={status === "loading"}
        className="btn-secondary mt-3 inline-flex items-center gap-2" style={{ padding: "8px 14px", fontSize: 12 }}>
        <Save size={12} aria-hidden /> ENREGISTRER COMME MODÈLE
      </button>

      <SaveTemplateDialog key={saveWin.session} open={saveWin.open} templates={templates} settings={templateSettingsFrom(cfg)}
        onClose={() => setSaveWin((w) => ({ ...w, open: false }))} onSaved={onSaved} />
      {deleteWin.target && (
        <DeleteTemplateDialog key={deleteWin.session} open={deleteWin.open} template={deleteWin.target}
          onClose={() => setDeleteWin((w) => ({ ...w, open: false }))} onDeleted={onDeleted} />
      )}
    </div>
  );
}

// Fenêtre de saisie du nom (jamais window.prompt) : création, ou remplacement d'un modèle du même nom.
function SaveTemplateDialog({ open, templates, settings, onClose, onSaved }) {
  const formId = useId();
  const nameId = useId();
  const nameHintId = useId();
  const descId = useId();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const trimmed = name.trim();
  const existing = trimmed ? templates.find((t) => String(t.name || "").trim().toLowerCase() === trimmed.toLowerCase()) : null;

  async function submit(e) {
    e.preventDefault();
    if (!trimmed) { setError("Saisissez un nom pour le modèle."); return; }
    if (trimmed.length > TEMPLATE_NAME_MAX) { setError(`Le nom ne peut pas dépasser ${TEMPLATE_NAME_MAX} caractères.`); return; }
    if (!existing && templates.length >= TEMPLATE_LIMIT) {
      setError(`Vous avez atteint la limite de ${TEMPLATE_LIMIT} modèles. Supprimez un modèle, ou reprenez le nom d'un modèle existant pour le remplacer.`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const desc = description.trim();
      let saved;
      if (existing) {
        const payload = { name: trimmed, settings, ...(desc ? { description: desc } : {}) };
        const r = await db.entities.ProtectionTemplate.update(existing.id, payload);
        saved = { ...existing, ...payload, ...(r && typeof r === "object" ? r : {}) };
      } else {
        const payload = { name: trimmed, description: desc, settings };
        const r = await db.entities.ProtectionTemplate.create(payload);
        saved = { ...payload, ...(r && typeof r === "object" ? r : {}) };
      }
      toast.success(existing ? `Modèle « ${saved.name} » mis à jour` : `Modèle « ${saved.name} » enregistré`);
      setBusy(false);
      onSaved(saved, !!existing);
    } catch (err) {
      setError(err?.message || "Enregistrement du modèle impossible.");
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} eyebrow="MODÈLE DE PROTECTION" title="ENREGISTRER COMME MODÈLE" size="md" busy={busy}
      description="Les réglages actuels pourront être réappliqués en un clic à chaque nouvelle protection."
      footer={(
        <>
          <button type="button" onClick={onClose} disabled={busy} className="btn-secondary" style={{ padding: "10px 16px" }}>ANNULER</button>
          <button type="submit" form={formId} disabled={busy || !trimmed} className="btn-primary inline-flex items-center justify-center gap-2" style={{ padding: "10px 16px" }}>
            {busy && <Loader2 size={14} className="animate-spin" style={{ position: "relative", zIndex: 1 }} aria-hidden />}
            <span>{busy ? "ENREGISTREMENT" : existing ? "REMPLACER LE MODÈLE" : "ENREGISTRER"}</span>
          </button>
        </>
      )}>
      <form id={formId} onSubmit={submit} className="space-y-4" noValidate>
        <div>
          <div className="flex items-baseline justify-between gap-2 mb-2">
            <label htmlFor={nameId} className="label-tech">NOM DU MODÈLE *</label>
            <span className="font-display text-[10px]" style={{ color: "var(--text-muted)" }} aria-hidden>{name.length}/{TEMPLATE_NAME_MAX}</span>
          </div>
          <input id={nameId} data-autofocus value={name} onChange={(e) => { setName(e.target.value); setError(null); }} maxLength={TEMPLATE_NAME_MAX}
            required aria-required="true" aria-invalid={!!error && !trimmed} aria-describedby={nameHintId} className="rv-input" placeholder="Ex : Due diligence investisseurs" autoComplete="off" />
          <p id={nameHintId} className="mt-1.5 font-body text-[11px]" style={{ color: existing ? "var(--amber)" : "var(--text-muted)" }}>
            {existing ? "Un modèle porte déjà ce nom : ses réglages seront remplacés par les réglages actuels." : `${TEMPLATE_NAME_MAX} caractères maximum.`}
          </p>
        </div>

        <div>
          <label htmlFor={descId} className="label-tech block mb-2">DESCRIPTION (FACULTATIVE)</label>
          <textarea id={descId} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={TEMPLATE_DESCRIPTION_MAX} rows={2}
            className="rv-input resize-none" placeholder="Usage prévu, destinataires types" />
        </div>

        <p className="font-body text-[12px]" style={{ color: "var(--text-secondary)" }}>
          Sont enregistrés : les protections, la phrase du watermark, l&apos;expiration, le nombre de consultations et le code d&apos;accès. Le destinataire n&apos;est jamais enregistré.
        </p>

        {error && (
          <div role="alert" className="p-3 flex items-start gap-2 font-body text-[12px]" style={{ background: "var(--crimson-bg)", borderRadius: "var(--r-md)", color: "var(--crimson)" }}>
            <AlertTriangle size={13} className="mt-0.5 flex-shrink-0" aria-hidden /> {error}
          </div>
        )}
      </form>
    </Modal>
  );
}

// Confirmation de suppression, au-dessus de la fenêtre de protection.
function DeleteTemplateDialog({ open, template, onClose, onDeleted }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await db.entities.ProtectionTemplate.delete(template.id);
      toast.success(`Modèle « ${template.name} » supprimé`);
      setBusy(false);
      onDeleted(template);
    } catch (err) {
      setError(err?.message || "Suppression du modèle impossible.");
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} tone="danger" size="sm" busy={busy} eyebrow="ACTION IRRÉVERSIBLE" title="SUPPRIMER LE MODÈLE"
      footer={(
        <>
          <button type="button" onClick={onClose} disabled={busy} className="btn-secondary" style={{ padding: "10px 16px" }}>ANNULER</button>
          <button type="button" onClick={remove} disabled={busy} data-autofocus className="btn-danger inline-flex items-center justify-center gap-2" style={{ padding: "10px 16px" }}>
            {busy && <Loader2 size={14} className="animate-spin" aria-hidden />} {busy ? "SUPPRESSION" : "SUPPRIMER"}
          </button>
        </>
      )}>
      <p className="font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>
        Supprimer définitivement le modèle « {template.name} » ?
      </p>
      <p className="mt-3 p-3 font-body text-[12px]" style={{ background: "var(--crimson-bg)", borderRadius: "var(--r-md)", color: "var(--crimson)" }}>
        Les liens déjà créés avec ce modèle ne sont pas modifiés.
      </p>
      {error && (
        <div role="alert" className="mt-3 flex items-start gap-2 font-body text-[12px]" style={{ color: "var(--crimson)" }}>
          <AlertTriangle size={13} className="mt-0.5 flex-shrink-0" aria-hidden /> {error}
        </div>
      )}
    </Modal>
  );
}
