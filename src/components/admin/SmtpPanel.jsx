import { useEffect, useState } from "react";
import { db } from "@/api/client";
import { toast } from "sonner";
import { Mail, Send } from "lucide-react";
import { tr } from "@/i18n";

const MASK = "••••••••";
const PRESETS = [
  { label: tr("Soluweb"), host: "mail.soluweb-digital.com", port: 465, secure: true },
  { label: tr("Gmail"), host: "smtp.gmail.com", port: 587, secure: false },
  { label: tr("Outlook / Office 365"), host: "smtp.office365.com", port: 587, secure: false },
  { label: tr("OVH"), host: "ssl0.ovh.net", port: 465, secure: true },
  { label: tr("Brevo"), host: "smtp-relay.brevo.com", port: 587, secure: false },
];

// Configuration SMTP enregistrée côté serveur (mot de passe chiffré). Prioritaire sur le fichier .env.
export default function SmtpPanel() {
  const [f, setF] = useState({ host: "", port: 587, secure: false, user: "", pass: "", from: "" });
  const [info, setInfo] = useState(null);
  const [testTo, setTestTo] = useState("");
  const [busy, setBusy] = useState(false);
  const up = (k, v) => setF((p) => ({ ...p, [k]: v }));

  const apply = (c) => { setInfo(c); setF({ host: c.host || "", port: c.port || 587, secure: !!c.secure, user: c.user || "", pass: c.has_password ? MASK : "", from: c.from || "" }); };
  useEffect(() => { db.admin.smtp().then(apply).catch((e) => toast.error(e.message)); }, []);

  async function save(e) {
    e.preventDefault(); setBusy(true);
    try { apply(await db.admin.saveSmtp({ ...f, port: Number(f.port) })); toast.success(tr("Configuration SMTP enregistrée")); }
    catch (err) { toast.error(err.message); }
    setBusy(false);
  }
  async function test() {
    setBusy(true);
    try {
      const r = await db.admin.testSmtp(testTo.trim() || undefined);
      toast[r.delivered ? "success" : "warning"](r.delivered ? tr("E-mail de test envoyé") : tr("SMTP non configuré : message simulé dans la console du serveur"));
    } catch (err) { toast.error(err.message); }
    setBusy(false);
  }

  return (
    <div className="rv-card">
      <div className="px-5 py-3 flex items-center gap-2" style={{ borderBottom: "1px solid var(--separator)" }}>
        <Mail size={14} style={{ color: "var(--gold-dark)" }} />
        <div className="label-tech">{tr("SERVEUR E-MAIL (SMTP)")}</div>
        {info && <span className="ms-auto label-tech" style={{ color: info.mode === "smtp" ? "var(--emerald)" : "var(--crimson)" }}>{info.mode === "smtp" ? tr("ACTIF ({p0})", { p0: info.source === "admin" ? "admin" : ".env" }) : tr("NON CONFIGURÉ (MODE CONSOLE)")}</span>}
      </div>
      <form onSubmit={save} className="p-5 space-y-4">
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <button key={p.label} type="button" className="btn-secondary" onClick={() => setF((x) => ({ ...x, host: p.host, port: p.port, secure: p.secure }))}>{p.label}</button>
          ))}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2"><label className="label-tech block mb-2">{tr("SERVEUR (HÔTE)")}</label><input className="rv-input" value={f.host} onChange={(e) => up("host", e.target.value)} placeholder={tr("smtp.exemple.com")} /></div>
          <div><label className="label-tech block mb-2">{tr("PORT")}</label><input className="rv-input" type="number" value={f.port} onChange={(e) => up("port", e.target.value)} /></div>
          <div><label className="label-tech block mb-2">{tr("UTILISATEUR")}</label><input className="rv-input" value={f.user} onChange={(e) => up("user", e.target.value)} autoComplete="off" /></div>
          <div><label className="label-tech block mb-2">{tr("MOT DE PASSE / CLÉ D'APPLICATION")}</label><input className="rv-input" type="password" value={f.pass} onChange={(e) => up("pass", e.target.value)} autoComplete="new-password" /></div>
          <div><label className="label-tech block mb-2">{tr("EXPÉDITEUR")}</label><input className="rv-input" value={f.from} onChange={(e) => up("from", e.target.value)} placeholder={tr("REVONE <no-reply@domaine.com>")} /></div>
        </div>
        <label className="flex items-center gap-2 font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>
          <input type="checkbox" checked={f.secure} onChange={(e) => up("secure", e.target.checked)} />{" "}{tr("Connexion TLS directe (port 465). Laissé décoché : STARTTLS (port 587).")}</label>
        <div className="flex gap-3 flex-wrap">
          <button className="btn-primary" disabled={busy}><span>{tr("ENREGISTRER")}</span></button>
        </div>
        <p className="font-body text-[12px]" style={{ color: "var(--text-muted)" }}>{tr("Le mot de passe est chiffré en base et n'est jamais réaffiché. Hôte vide = retour au fichier .env (ou mode console). Gmail/Outlook exigent un « mot de passe d'application ».")}</p>
      </form>
      <div className="px-5 pb-5 pt-4 flex gap-2 flex-wrap items-end" style={{ borderTop: "1px solid var(--separator)" }}>
        <div className="flex-1 min-w-[220px]"><label className="label-tech block mb-2">{tr("ENVOYER UN E-MAIL DE TEST À")}</label><input className="rv-input" type="email" value={testTo} onChange={(e) => setTestTo(e.target.value)} placeholder={tr("Votre adresse (par défaut : votre compte)")} /></div>
        <button type="button" className="btn-secondary inline-flex items-center gap-2" onClick={test} disabled={busy}><Send size={14} />{" "}{tr("TESTER")}</button>
      </div>
    </div>
  );
}
