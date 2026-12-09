import { useEffect, useState } from "react";
import { toast } from "sonner";
import { REGEXP_ONLY_DIGITS } from "input-otp";
import { Shield, KeyRound, Smartphone, Copy, LogOut, MonitorSmartphone, ShieldCheck, Loader2 } from "lucide-react";
import { db } from "@/api/client";
import { confirmAction } from "@/lib/confirmDialog";
import { useAuth } from "@/lib/AuthContext";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import Collapse from "@/components/revone/Collapse";
import { tr } from "@/i18n";

// Sécurité du compte : double authentification (TOTP), mot de passe, déconnexion de tous les appareils.
export default function SecurityPanel() {
  return (
    <div className="space-y-4">
      <MfaSection />
      <PasswordSection />
      <SessionsSection />
    </div>
  );
}

const TONES = {
  gold: { background: "var(--gold-subtle)", color: "var(--gold-dark)" },
  emerald: { background: "var(--emerald-bg)", color: "var(--emerald)" },
  amber: { background: "var(--amber-bg)", color: "var(--amber)" },
  crimson: { background: "var(--crimson-bg)", color: "var(--crimson)" },
};

// Même gabarit pour chaque réglage : icône, titre et état, explication, action à droite, détail en dessous
function Block({ icon: Icon, tone = "gold", title, badge, text, action, children }) {
  return (
    <section className="rv-inset p-4 md:p-6">
      <div className="flex flex-col sm:flex-row sm:items-center gap-4">
        {/* Mobile : l'explication passe sous l'icône, sur toute la largeur */}
        <div className="grid grid-cols-[auto_1fr] items-center sm:items-start content-start gap-x-3 sm:gap-x-4 flex-1 min-w-0">
          <span aria-hidden className="rv-icon-tile w-9 h-9 sm:w-11 sm:h-11 sm:row-span-2" style={TONES[tone]}><Icon size={18} /></span>
          <div className="flex items-center gap-x-2.5 gap-y-1.5 flex-wrap min-w-0">
            <h3 className="font-display text-[13px] uppercase tracking-[0.1em]" style={{ color: "var(--text-primary)" }}>{title}</h3>
            {badge}
          </div>
          <p className="col-span-2 sm:col-span-1 sm:col-start-2 mt-2 sm:mt-1.5 font-body text-[13px] leading-relaxed max-w-2xl" style={{ color: "var(--text-secondary)" }}>{text}</p>
        </div>
        {action && <div className="flex-shrink-0">{action}</div>}
      </div>
      {children}
    </section>
  );
}

function Badge({ tone, children }) {
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 font-body text-[11px] font-semibold" style={{ ...TONES[tone], borderRadius: "var(--r-pill)" }}>
      <span aria-hidden className="w-1.5 h-1.5 rounded-full" style={{ background: "currentColor" }} />
      {children}
    </span>
  );
}

// Surface claire posée dans un bloc (détail d'un réglage)
const sheet = { background: "var(--bg-card)", borderRadius: "var(--r-lg)", boxShadow: "var(--shadow-card)" };

function Step({ number, title, children }) {
  return (
    <li className="grid grid-cols-[auto_1fr] items-start gap-x-3.5">
      <span aria-hidden className="flex-shrink-0 w-7 h-7 rounded-full flex items-center justify-center font-body text-[12px] font-semibold" style={TONES.gold}>{number}</span>
      <div className="font-body text-[14px] font-medium leading-7 min-w-0" style={{ color: "var(--text-primary)" }}>{title}</div>
      <div className="col-span-2 sm:col-span-1 sm:col-start-2 min-w-0">{children}</div>
    </li>
  );
}

// Six cases pour le code de l'application d'authentification
function CodeSlots({ value, onChange, label, autoFocus }) {
  return (
    <InputOTP maxLength={6} value={value} onChange={onChange} pattern={REGEXP_ONLY_DIGITS} inputMode="numeric"
      autoComplete="one-time-code" aria-label={label} autoFocus={autoFocus} containerClassName="justify-start w-full">
      <InputOTPGroup className="w-full max-w-[304px] gap-1 sm:gap-2">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <InputOTPSlot key={i} index={i} className="h-12 w-auto flex-1 min-w-0 border rounded-rv-sm text-[20px] font-medium tabular-nums"
            style={{ background: "var(--fill-input)", borderColor: "transparent", color: "var(--text-primary)" }} />
        ))}
      </InputOTPGroup>
    </InputOTP>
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
      try { const QR = (await import("qrcode")).default; qr = await QR.toDataURL(s.otpauth_uri, { margin: 1, width: 360 }); } catch { /* repli : clé manuelle */ }
      setSetup({ ...s, qr });
    } catch (e) { toast.error(e.message); }
    setBusy(false);
  }
  async function enable(e) {
    e.preventDefault(); setBusy(true);
    try {
      const r = await db.auth.mfa.enable(code.trim());
      setBackup(r.backup_codes); setSetup(null); setCode(""); refresh();
      toast.success(tr("Double authentification activée"));
    } catch (err) { toast.error(err.message); }
    setBusy(false);
  }
  async function disable(e) {
    e.preventDefault(); setBusy(true);
    try {
      await db.auth.mfa.disable(password, code.trim());
      setDisabling(false); setPassword(""); setCode(""); refresh();
      toast.success(tr("Double authentification désactivée"));
    } catch (err) { toast.error(err.message); }
    setBusy(false);
  }
  const copy = (t) => { navigator.clipboard?.writeText(t); toast.success(tr("Copié")); };
  const cancel = () => { setSetup(null); setDisabling(false); setCode(""); setPassword(""); };
  const enabled = !!status?.enabled;

  let action = null;
  if (status && !enabled && !setup) {
    action = (
      <button className="btn-primary" onClick={start} disabled={busy}>
        <span className="inline-flex items-center gap-2">{busy ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <ShieldCheck size={14} aria-hidden />}{" "}{tr("ACTIVER")}</span>
      </button>
    );
  } else if (enabled && !disabling) {
    action = <button className="btn-danger" onClick={() => setDisabling(true)}>{tr("DÉSACTIVER")}</button>;
  }

  return (
    <Block icon={Smartphone} tone={enabled ? "emerald" : "gold"} title={tr("DOUBLE AUTHENTIFICATION")}
      badge={status && <Badge tone={enabled ? "emerald" : "amber"}>{enabled ? tr("Active") : tr("Inactive")}</Badge>}
      text={<>{tr("Un code à 6 chiffres est demandé à chaque connexion, depuis Google Authenticator, Microsoft Authenticator, Authy ou une application équivalente.")}{enabled && <>{" "}{tr("Codes de secours restants :")}{" "}<strong style={{ color: "var(--text-primary)" }}>{status.backup_codes_left}</strong>.</>}
      </>}
      action={action}>

      {backup && (
        <div className="mt-5 p-3.5 md:p-6 animate-fade-in" style={sheet}>
          <div className="font-body text-[14px] font-medium" style={{ color: "var(--text-primary)" }}>{tr("Conservez vos codes de secours")}</div>
          <p className="mt-1 font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>{tr("Ils remplacent le code si vous perdez votre téléphone. Ils ne seront plus jamais affichés.")}</p>
          <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-2">
            {backup.map((c) => <span key={c} className="rv-inset py-2.5 text-center font-mono text-[13px]" style={{ color: "var(--text-primary)" }}>{c}</span>)}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className="btn-secondary inline-flex items-center gap-2" onClick={() => copy(backup.join("\n"))}><Copy size={13} aria-hidden />{" "}{tr("COPIER LES CODES")}</button>
            <button type="button" className="btn-primary" onClick={() => setBackup(null)}><span>{tr("JE LES AI NOTÉS")}</span></button>
          </div>
        </div>
      )}

      {setup && (
        <form onSubmit={enable} className="mt-5 p-3.5 md:p-6 animate-fade-in" style={sheet}>
          <div className="flex flex-col md:flex-row gap-6 md:gap-10">
            {setup.qr && (
              <figure className="flex flex-col items-center gap-3 flex-shrink-0 self-center md:self-start">
                <div className="p-3" style={{ background: "#fff", borderRadius: "var(--r-lg)", boxShadow: "var(--shadow-card)" }}>
                  <img src={setup.qr} alt={tr("QR code d'enrôlement")} width={180} height={180} />
                </div>
                <figcaption className="font-body text-[12px]" style={{ color: "var(--text-muted)" }}>{tr("À scanner avec votre téléphone")}</figcaption>
              </figure>
            )}
            <ol className="flex-1 min-w-0 space-y-5">
              <Step number={1} title={tr("Ouvrez votre application d'authentification")}>
                <p className="font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>{tr("Ajoutez un compte, puis scannez le QR code.")}</p>
              </Step>
              <Step number={2} title={tr("Ou saisissez la clé à la main")}>
                <div className="mt-2 flex items-center gap-3 ps-3.5 pe-2 py-2 rv-inset max-w-lg">
                  <KeyRound size={14} aria-hidden className="flex-shrink-0" style={{ color: "var(--gold-dark)" }} />
                  <span className="flex-1 min-w-0 font-mono text-[13px] leading-relaxed" style={{ color: "var(--text-primary)", wordSpacing: "0.2em" }}>{(setup.secret.match(/.{1,4}/g) || []).join(" ")}</span>
                  <button type="button" className="rv-iconbtn flex-shrink-0 w-9 h-9 inline-flex items-center justify-center" onClick={() => copy(setup.secret)} aria-label={tr("Copier la clé")} title={tr("Copier la clé")}><Copy size={14} aria-hidden /></button>
                </div>
              </Step>
              <Step number={3} title={tr("Entrez le code affiché par l'application")}>
                <div className="mt-2"><CodeSlots value={code} onChange={setCode} label={tr("Code à 6 chiffres")} /></div>
              </Step>
            </ol>
          </div>
          <div className="mt-6 pt-4 flex justify-end gap-2" style={{ borderTop: "1px solid var(--separator)" }}>
            <button type="button" className="btn-secondary" onClick={cancel}>{tr("ANNULER")}</button>
            <button className="btn-primary" disabled={busy || code.length !== 6}><span>{tr("CONFIRMER")}</span></button>
          </div>
        </form>
      )}

      {disabling && (
        <form onSubmit={disable} className="mt-5 p-3.5 md:p-6 space-y-4 animate-fade-in" style={sheet}>
          <div className="max-w-md">
            <label htmlFor="mfa-off-password" className="label-tech block mb-2">{tr("MOT DE PASSE ACTUEL")}</label>
            <input id="mfa-off-password" type="password" className="rv-input" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
          </div>
          <div>
            <div className="label-tech mb-2">{tr("CODE À 6 CHIFFRES")}</div>
            <CodeSlots value={code} onChange={setCode} label={tr("Code à 6 chiffres")} />
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="btn-danger" disabled={busy || !password || code.length !== 6}>{tr("CONFIRMER LA DÉSACTIVATION")}</button>
            <button type="button" className="btn-secondary" onClick={cancel}>{tr("ANNULER")}</button>
          </div>
        </form>
      )}
    </Block>
  );
}

const PASSWORD_FIELDS = [
  { key: "current", label: tr("MOT DE PASSE ACTUEL"), autoComplete: "current-password" },
  { key: "next", label: tr("NOUVEAU MOT DE PASSE"), autoComplete: "new-password" },
  { key: "confirm", label: tr("CONFIRMATION"), autoComplete: "new-password" },
];
const NO_PASSWORD = { current: "", next: "", confirm: "" };

function PasswordSection() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(NO_PASSWORD);
  const [busy, setBusy] = useState(false);
  const strong = form.next.length >= 8 && [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(form.next)).length >= 3;
  const close = () => { setOpen(false); setForm(NO_PASSWORD); };

  async function submit(e) {
    e.preventDefault();
    if (form.next !== form.confirm) { toast.error(tr("Les mots de passe ne correspondent pas.")); return; }
    setBusy(true);
    try { await db.auth.changePassword(form.current, form.next); close(); toast.success(tr("Mot de passe modifié. Vos autres appareils ont été déconnectés.")); }
    catch (err) { toast.error(err.message); }
    setBusy(false);
  }

  // Compte créé avec Google : le premier mot de passe passe par le lien envoyé par e-mail
  if (user && user.has_password === false) {
    return (
      <Block icon={Shield} title={tr("MOT DE PASSE")} badge={<Badge tone="gold">{tr("Connexion avec Google")}</Badge>}
        text={tr("Vous pouvez aussi définir un mot de passe. Il est nécessaire pour désactiver la double authentification ou supprimer le compte.")}
        action={<a href="/forgot-password" className="btn-secondary inline-block">{tr("DÉFINIR UN MOT DE PASSE")}</a>} />
    );
  }
  return (
    <Block icon={Shield} title={tr("MOT DE PASSE")} text={tr("Le modifier déconnecte vos autres appareils.")}
      action={!open && <button type="button" className="btn-secondary" onClick={() => setOpen(true)}>{tr("MODIFIER")}</button>}>
      <Collapse open={open}>
        <form onSubmit={submit} className="mt-5 p-3.5 md:p-6" style={sheet}>
          <div className="grid md:grid-cols-3 gap-4">
            {PASSWORD_FIELDS.map(({ key, label, autoComplete }) => (
              <div key={key}>
                <label htmlFor={`pw-${key}`} className="label-tech block mb-2">{label}</label>
                <input id={`pw-${key}`} type="password" className="rv-input" required autoComplete={autoComplete}
                  value={form[key]} onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))} />
              </div>
            ))}
          </div>
          <p className="mt-3 font-body text-[12px]" style={{ color: form.next && strong ? "var(--emerald)" : "var(--text-muted)" }}>{tr("8 caractères au minimum, avec 3 types parmi : minuscules, majuscules, chiffres et symboles.")}</p>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={close}>{tr("ANNULER")}</button>
            <button className="btn-primary" disabled={busy || !strong || !form.current || !form.confirm}><span>{tr("ENREGISTRER")}</span></button>
          </div>
        </form>
      </Collapse>
    </Block>
  );
}

function SessionsSection() {
  async function all() {
    const ok = await confirmAction({ title: tr("DÉCONNECTER TOUS LES APPAREILS"), message: tr("Toutes les sessions ouvertes seront fermées, y compris celle-ci."), confirmLabel: tr("TOUT DÉCONNECTER"), variant: "danger" });
    if (!ok) return;
    await db.auth.logoutAll(); window.location.href = "/login";
  }
  return (
    <Block icon={MonitorSmartphone} tone="crimson" title={tr("SESSIONS OUVERTES")} text={tr("En cas de doute sur un appareil, fermez toutes les sessions, y compris celle-ci.")}
      action={<button type="button" className="btn-danger inline-flex items-center gap-2" onClick={all}><LogOut size={14} aria-hidden />{" "}{tr("TOUT DÉCONNECTER")}</button>} />
  );
}
