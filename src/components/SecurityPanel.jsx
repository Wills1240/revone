import { useEffect, useState } from "react";
import { toast } from "sonner";
import { db } from "@/api/client";
import { confirmAction } from "@/lib/confirmDialog";
import { Shield, KeyRound, Smartphone, Copy, LogOut } from "lucide-react";

const box = { background: "var(--bg-input)", border: "1px solid var(--rv-border)", borderRadius: 3 };

// Sécurité du compte : double authentification (TOTP), mot de passe, déconnexion de tous les appareils.
export default function SecurityPanel() {
  return (
    <div className="space-y-6">
      <MfaSection />
      <PasswordSection />
      <SessionsSection />
    </div>
  );
}

function MfaSection() {
  const [status, setStatus] = useState(null);
  const [setup, setSetup] = useState(null); // { secret, otpauth_uri, qr }
  const [code, setCode] = useState("");
  const [backup, setBackup] = useState(null);
  const [disabling, setDisabling] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  const refresh = () => db.auth.mfa.status().then(setStatus).catch(() => setStatus({ enabled: false }));
  useEffect(() => { refresh(); }, []);

  async function start() {
    setBusy(true);
    try {
      const s = await db.auth.mfa.setup();
      let qr = null;
      try { const QR = (await import("qrcode")).default; qr = await QR.toDataURL(s.otpauth_uri, { margin: 1, width: 180 }); } catch { /* repli : clé manuelle */ }
      setSetup({ ...s, qr });
    } catch (e) { toast.error(e.message); }
    setBusy(false);
  }
  async function enable(e) {
    e.preventDefault(); setBusy(true);
    try {
      const r = await db.auth.mfa.enable(code.trim());
      setBackup(r.backup_codes); setSetup(null); setCode(""); refresh();
      toast.success("● Double authentification activée");
    } catch (err) { toast.error(err.message); }
    setBusy(false);
  }
  async function disable(e) {
    e.preventDefault(); setBusy(true);
    try {
      await db.auth.mfa.disable(password, code.trim());
      setDisabling(false); setPassword(""); setCode(""); refresh();
      toast.success("● Double authentification désactivée");
    } catch (err) { toast.error(err.message); }
    setBusy(false);
  }
  const copy = (t) => { navigator.clipboard?.writeText(t); toast.success("Copié"); };

  return (
    <div className="p-4 rv-card" style={{ borderLeft: `4px solid ${status?.enabled ? "var(--emerald)" : "var(--gold)"}` }}>
      <div className="flex items-center gap-2 mb-1 font-display text-[12px] uppercase tracking-[0.1em]" style={{ color: status?.enabled ? "var(--emerald)" : "var(--gold-dark)" }}>
        <Smartphone size={14} /> DOUBLE AUTHENTIFICATION {status?.enabled ? "— ACTIVE" : "— INACTIVE"}
      </div>
      <p className="font-body text-[13px] mb-3" style={{ color: "var(--text-secondary)" }}>
        Ajoute un code à 6 chiffres (Google Authenticator, Microsoft Authenticator, Authy…) à chaque connexion.
      </p>

      {backup && (
        <div className="p-3 mb-3" style={{ background: "var(--gold-subtle)", border: "1px solid var(--border-strong)", borderRadius: 3 }}>
          <div className="label-tech mb-2">CODES DE SECOURS — À CONSERVER MAINTENANT (non réaffichables)</div>
          <div className="grid grid-cols-2 gap-1 font-mono text-[13px]" style={{ color: "var(--text-primary)" }}>{backup.map((c) => <span key={c}>{c}</span>)}</div>
          <button className="mt-2 inline-flex items-center gap-1 font-display text-[10px] uppercase tracking-[0.1em]" style={{ color: "var(--gold-dark)" }} onClick={() => copy(backup.join("\n"))}><Copy size={11} /> COPIER</button>
          <button className="ml-4 font-display text-[10px] uppercase tracking-[0.1em]" style={{ color: "var(--text-muted)" }} onClick={() => setBackup(null)}>J'ai noté mes codes</button>
        </div>
      )}

      {status && !status.enabled && !setup && <button className="btn-primary" onClick={start} disabled={busy}><span>ACTIVER</span></button>}

      {setup && (
        <form onSubmit={enable} className="space-y-3">
          <p className="font-body text-[12px]" style={{ color: "var(--text-secondary)" }}>1. Scannez ce QR code (ou saisissez la clé) dans votre application. 2. Entrez le code affiché.</p>
          {setup.qr && <img src={setup.qr} alt="QR code d'enrôlement" width={180} height={180} style={{ background: "#fff", padding: 6, borderRadius: 3 }} />}
          <div className="flex items-center gap-2 px-3 py-2 font-mono text-[13px]" style={{ ...box, color: "var(--text-primary)" }}>
            <KeyRound size={13} /> <span className="break-all flex-1">{setup.secret}</span>
            <button type="button" onClick={() => copy(setup.secret)}><Copy size={13} /></button>
          </div>
          <input className="rv-input text-center" inputMode="numeric" maxLength={6} placeholder="000000" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} style={{ letterSpacing: "0.3em" }} />
          <div className="flex gap-2">
            <button className="btn-primary" disabled={busy || code.length !== 6}><span>CONFIRMER</span></button>
            <button type="button" className="btn-secondary" onClick={() => { setSetup(null); setCode(""); }}>ANNULER</button>
          </div>
        </form>
      )}

      {status?.enabled && !disabling && (
        <div className="flex items-center gap-3 flex-wrap">
          <span className="font-body text-[12px]" style={{ color: "var(--text-muted)" }}>{status.backup_codes_left} code(s) de secours restant(s)</span>
          <button className="btn-danger" onClick={() => setDisabling(true)}>DÉSACTIVER</button>
        </div>
      )}
      {disabling && (
        <form onSubmit={disable} className="space-y-3">
          <input type="password" className="rv-input" placeholder="Mot de passe actuel" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
          <input className="rv-input text-center" inputMode="numeric" maxLength={6} placeholder="Code à 6 chiffres" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} required />
          <div className="flex gap-2">
            <button className="btn-danger" disabled={busy}>CONFIRMER LA DÉSACTIVATION</button>
            <button type="button" className="btn-secondary" onClick={() => { setDisabling(false); setCode(""); setPassword(""); }}>ANNULER</button>
          </div>
        </form>
      )}
    </div>
  );
}

function PasswordSection() {
  const [cur, setCur] = useState(""); const [next, setNext] = useState(""); const [conf, setConf] = useState(""); const [busy, setBusy] = useState(false);
  const strong = next.length >= 8 && [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(next)).length >= 3;
  async function submit(e) {
    e.preventDefault();
    if (next !== conf) { toast.error("Les mots de passe ne correspondent pas."); return; }
    setBusy(true);
    try { await db.auth.changePassword(cur, next); setCur(""); setNext(""); setConf(""); toast.success("Mot de passe modifié. Vos autres appareils ont été déconnectés."); }
    catch (err) { toast.error(err.message); }
    setBusy(false);
  }
  return (
    <form onSubmit={submit} className="p-4 rv-card space-y-3">
      <div className="flex items-center gap-2 font-display text-[12px] uppercase tracking-[0.1em]" style={{ color: "var(--text-primary)" }}><Shield size={14} /> MOT DE PASSE</div>
      <input type="password" className="rv-input" placeholder="Mot de passe actuel" value={cur} onChange={(e) => setCur(e.target.value)} required autoComplete="current-password" />
      <input type="password" className="rv-input" placeholder="Nouveau mot de passe (8+ car., 3 types)" value={next} onChange={(e) => setNext(e.target.value)} required autoComplete="new-password" />
      <input type="password" className="rv-input" placeholder="Confirmer le nouveau mot de passe" value={conf} onChange={(e) => setConf(e.target.value)} required autoComplete="new-password" />
      <button className="btn-primary" disabled={busy || !strong || !cur}><span>MODIFIER LE MOT DE PASSE</span></button>
    </form>
  );
}

function SessionsSection() {
  async function all() {
    const ok = await confirmAction({ title: "DÉCONNECTER TOUS LES APPAREILS", message: "Toutes les sessions ouvertes seront fermées, y compris celle-ci.", confirmLabel: "TOUT DÉCONNECTER", variant: "danger" });
    if (!ok) return;
    await db.auth.logoutAll(); window.location.href = "/login";
  }
  return (
    <div className="p-4 rv-card flex items-center justify-between gap-3 flex-wrap">
      <div>
        <div className="font-display text-[12px] uppercase tracking-[0.1em]" style={{ color: "var(--text-primary)" }}>SESSIONS</div>
        <p className="font-body text-[12px]" style={{ color: "var(--text-muted)" }}>Fermez toutes les sessions ouvertes (en cas de doute sur un appareil).</p>
      </div>
      <button className="btn-danger inline-flex items-center gap-2" onClick={all}><LogOut size={14} /> TOUT DÉCONNECTER</button>
    </div>
  );
}
