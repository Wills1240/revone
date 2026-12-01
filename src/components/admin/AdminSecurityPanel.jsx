import { useEffect, useState } from "react";
import { db } from "@/api/client";
import { toast } from "sonner";
import { confirmAction } from "@/lib/confirmDialog";
import { KeyRound, Eye, EyeOff, ShieldAlert } from "lucide-react";

// Le code administrateur est stocké haché côté serveur : il n'est plus jamais affiché ni lisible.
export default function AdminSecurityPanel() {
  const [currentCode, setCurrentCode] = useState("");
  const [newCode, setNewCode] = useState("");
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);

  const [caseSensitive, setCaseSensitive] = useState(false);
  useEffect(() => { fetch("/api/admin/access-code/policy", { headers: { Authorization: `Bearer ${localStorage.getItem("revone_token")}`, "X-Admin-Grant": sessionStorage.getItem("revone_admin_grant") || "" } }).then((r) => r.json()).then((p) => setCaseSensitive(!!p.case_sensitive)).catch(() => {}); }, []);
  const valid = /^\S{4,64}$/.test(newCode.trim());

  async function handleSave(e) {
    e.preventDefault();
    if (!valid) { toast.error("Le code doit contenir 4 à 64 caractères, sans espace"); return; }
    const ok = await confirmAction({
      title: "REMPLACER LE CODE D'ACCÈS",
      message: "Le code d'accès administrateur va être remplacé définitivement.",
      detail: "L'ancien code ne fonctionnera plus — seul le nouveau permettra d'accéder au centre de contrôle.",
      confirmLabel: "REMPLACER LE CODE",
      variant: "danger",
    });
    if (!ok) return;
    setSaving(true);
    try {
      await db.admin.changeCode(currentCode.trim(), newCode.trim(), caseSensitive);
      setCurrentCode(""); setNewCode("");
      toast.success("◈ Code d'accès remplacé");
    } catch (err) {
      toast.error(err?.message || "Erreur lors de l'enregistrement du code");
    }
    setSaving(false);
  }

  const field = { letterSpacing: "0.2em", fontWeight: 700 };
  return (
    <div className="rv-card">
      <div className="px-5 py-3 flex items-center gap-2" style={{ borderBottom: "1px solid var(--rv-border)" }}>
        <KeyRound size={14} style={{ color: "var(--gold-dark)" }} />
        <div className="label-tech">◈ CODE D'ACCÈS ADMINISTRATEUR</div>
      </div>
      <div className="p-5 space-y-5">
        <form onSubmit={handleSave} className="space-y-3">
          <div>
            <label className="label-tech block mb-2">CODE ACTUEL</label>
            <div className="relative">
              <input type={show ? "text" : "password"} value={currentCode} onChange={(e) => setCurrentCode(e.target.value)} className="rv-input font-display w-full" style={{ ...field, paddingRight: 44 }} autoComplete="off" required />
              <button type="button" onClick={() => setShow((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 transition-opacity hover:opacity-70" style={{ color: "var(--text-muted)" }} title={show ? "Masquer" : "Afficher"}>
                {show ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>
          <div>
            <label className="label-tech block mb-2">NOUVEAU CODE (4 À 64 CARACTÈRES, SANS ESPACE)</label>
            <input type={show ? "text" : "password"} value={newCode} onChange={(e) => setNewCode(e.target.value)} className="rv-input font-display w-full" style={field} autoComplete="off" maxLength={64} />
          </div>
          <label className="flex items-start gap-2 font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>
            <input type="checkbox" className="mt-1" checked={caseSensitive} onChange={(e) => setCaseSensitive(e.target.checked)} />
            <span>Respecter les majuscules / minuscules. <em style={{ color: "var(--text-muted)" }}>Décoché (recommandé pour éviter les erreurs de frappe) : « Revone123 », « REVONE123 » et « revone123 » sont acceptés.</em></span>
          </label>
          <button type="submit" disabled={saving || !valid || !currentCode} className="btn-primary w-full inline-flex items-center justify-center gap-2">
            <span>{saving ? "ENREGISTREMENT…" : "REMPLACER LE CODE ◈"}</span>
          </button>
        </form>
        <div className="p-4" style={{ background: "var(--bg-base)", border: "1px dashed var(--rv-border)", borderRadius: 3 }}>
          <div className="flex items-start gap-2">
            <ShieldAlert size={14} style={{ color: "var(--crimson)", flexShrink: 0, marginTop: 1 }} />
            <p className="font-body text-[12px]" style={{ color: "var(--text-secondary)" }}>
              Le code est conservé sous forme hachée sur le serveur : il ne peut pas être relu. Code oublié : serveur arrêté, tapez « npm run reset-admin-code » (remet Revone123) ou « npm run reset-admin-code MonCode ».
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
