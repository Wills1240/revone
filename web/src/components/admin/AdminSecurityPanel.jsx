import { useEffect, useState } from "react";
import { db } from "@/api/client";
import { toast } from "sonner";
import { confirmAction } from "@/lib/confirmDialog";
import { KeyRound, Eye, EyeOff, ShieldAlert } from "lucide-react";
import { tr } from "@/i18n";

// Règle identique à celle du serveur : 10 à 64 caractères, sans espace, au moins 3 types de caractères.
const classes = (s) => [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((re) => re.test(s)).length;
export const adminCodeValid = (s) => /^\S{10,64}$/.test(s) && classes(s) >= 3;

// Le code administrateur est stocké haché côté serveur : il n'est jamais affiché ni lisible.
export default function AdminSecurityPanel() {
  const [currentCode, setCurrentCode] = useState("");
  const [newCode, setNewCode] = useState("");
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [caseSensitive, setCaseSensitive] = useState(true);

  useEffect(() => {
    let alive = true;
    db.admin.codePolicy().then((p) => { if (alive) setCaseSensitive(!!p.case_sensitive); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  const next = newCode.trim();
  const valid = adminCodeValid(next);

  async function handleSave(e) {
    e.preventDefault();
    if (!valid) { toast.error(tr("Code trop faible : 10 caractères minimum, sans espace, avec 3 types de caractères.")); return; }
    const ok = await confirmAction({
      title: tr("REMPLACER LE CODE D'ACCÈS"),
      message: tr("Le code d'accès administrateur va être remplacé définitivement."),
      detail: tr("L'ancien code ne fonctionnera plus : seul le nouveau permettra d'accéder au centre de contrôle."),
      confirmLabel: tr("REMPLACER LE CODE"),
      variant: "danger",
    });
    if (!ok) return;
    setSaving(true);
    try {
      await db.admin.changeCode(currentCode.trim(), next, caseSensitive);
      setCurrentCode(""); setNewCode("");
      toast.success(tr("Code d'accès remplacé"));
    } catch (err) {
      toast.error(err?.message || tr("Erreur lors de l'enregistrement du code"));
    }
    setSaving(false);
  }

  const field = { letterSpacing: "0.2em", fontWeight: 700 };
  const rules = [
    { ok: next.length >= 10 && next.length <= 64, label: tr("10 à 64 caractères") },
    { ok: next.length > 0 && !/\s/.test(next), label: tr("aucun espace") },
    { ok: classes(next) >= 3, label: tr("3 types : minuscules, majuscules, chiffres, symboles") },
  ];
  return (
    <div className="rv-card">
      <div className="px-5 py-3 flex items-center gap-2" style={{ borderBottom: "1px solid var(--separator)" }}>
        <KeyRound size={14} style={{ color: "var(--gold-dark)" }} aria-hidden />
        <h2 className="label-tech">{tr("CODE D'ACCÈS ADMINISTRATEUR")}</h2>
      </div>
      <div className="p-5 space-y-5">
        <form onSubmit={handleSave} className="space-y-3">
          <div>
            <label htmlFor="adm-current" className="label-tech block mb-2">{tr("CODE ACTUEL")}</label>
            <div className="relative">
              <input id="adm-current" type={show ? "text" : "password"} value={currentCode} onChange={(e) => setCurrentCode(e.target.value)} className="rv-input font-display w-full" style={{ ...field, paddingRight: 44 }} autoComplete="off" required />
              <button type="button" onClick={() => setShow((v) => !v)} className="absolute end-3 top-1/2 -translate-y-1/2 transition-opacity hover:opacity-70" style={{ color: "var(--text-muted)" }} aria-label={show ? tr("Masquer les codes") : tr("Afficher les codes")}>
                {show ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>
          <div>
            <label htmlFor="adm-new" className="label-tech block mb-2">{tr("NOUVEAU CODE")}</label>
            <input id="adm-new" type={show ? "text" : "password"} value={newCode} onChange={(e) => setNewCode(e.target.value)} className="rv-input font-display w-full" style={field} autoComplete="off" maxLength={64} aria-describedby="adm-rules" />
            <ul id="adm-rules" className="mt-2 space-y-1">
              {rules.map((r) => (
                <li key={r.label} className="font-body text-[12px] flex items-center gap-2" style={{ color: r.ok ? "var(--emerald)" : "var(--text-muted)" }}>
                  <span aria-hidden className="inline-block w-1.5 h-1.5 rounded-full" style={{ background: r.ok ? "var(--emerald)" : "var(--rv-border)" }} />
                  {r.label}
                </li>
              ))}
            </ul>
          </div>
          <label className="flex items-start gap-2 font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>
            <input type="checkbox" className="mt-1" checked={caseSensitive} onChange={(e) => setCaseSensitive(e.target.checked)} />
            <span>{tr("Respecter les majuscules et minuscules (recommandé).")}{" "}<em style={{ color: "var(--text-muted)" }}>{tr("Décoché : la casse est ignorée à la saisie.")}</em></span>
          </label>
          <button type="submit" disabled={saving || !valid || !currentCode} className="btn-primary w-full inline-flex items-center justify-center gap-2">
            <span>{saving ? tr("ENREGISTREMENT EN COURS") : tr("REMPLACER LE CODE")}</span>
          </button>
        </form>
        <div className="rv-inset p-4">
          <div className="flex items-start gap-2">
            <ShieldAlert size={14} style={{ color: "var(--crimson)", flexShrink: 0, marginTop: 1 }} aria-hidden />
            <p className="font-body text-[12px]" style={{ color: "var(--text-secondary)" }}>{tr("Le code est conservé sous forme hachée sur le serveur : il ne peut pas être relu. Code oublié : serveur arrêté, exécutez « npm run reset-admin-code -- NouveauCode » sur le serveur.")}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
