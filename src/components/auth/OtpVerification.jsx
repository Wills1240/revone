import { db } from "@/api/client";

import { useEffect, useState } from "react";
import { REGEXP_ONLY_DIGITS } from "input-otp";
import { ArrowLeft, MailCheck, RotateCw } from "lucide-react";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { authErrorMessage, authErrorTitle } from "./authErrors";
import { FormAlert, SubmitButton } from "./fields";

const RESEND_DELAY = 60;

function otpErrorMessage(err) {
  if (err?.code === "invalid_otp") return "Code incorrect. Vérifiez le dernier e-mail reçu, puis réessayez.";
  if (err?.code === "expired_otp") return "Ce code a expiré. Demandez-en un nouveau ci-dessous.";
  if (err?.status === 429 && err?.code !== "locked") return "Trop d'essais avec ce code. Demandez un nouveau code ci-dessous.";
  return authErrorMessage(err, "Vérification impossible. Réessayez.");
}

// Saisie du code à 6 chiffres reçu par e-mail. Succès : la session est posée par cookie HttpOnly, puis onVerified(user).
export default function OtpVerification({ email, onVerified, onChangeEmail, changeLabel = "Modifier l'adresse e-mail", notice: initialNotice }) {
  const [code, setCode] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(initialNotice || null);
  const [cooldown, setCooldown] = useState(RESEND_DELAY);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const t = window.setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => window.clearTimeout(t);
  }, [cooldown]);

  async function verify(value = code) {
    if (value.length !== 6 || verifying) return;
    setVerifying(true); setError(null); setNotice(null);
    try {
      const result = await db.auth.verifyOtp({ email, otpCode: value });
      if (!result?.user) throw new Error("Vérification impossible. Réessayez.");
      onVerified?.(result.user); // la redirection suit : le bouton reste en attente
    } catch (err) {
      setError({ title: authErrorTitle(err), message: otpErrorMessage(err) });
      setCode("");
      setVerifying(false);
      window.setTimeout(() => document.getElementById("otp-code")?.focus(), 0); // le champ, désactivé pendant l'envoi, reprend le focus
    }
  }

  async function resend() {
    if (cooldown > 0 || resending) return;
    setResending(true); setError(null); setNotice(null);
    try {
      await db.auth.resendOtp(email);
      setCode("");
      setCooldown(RESEND_DELAY);
      setNotice("Un nouveau code vient d'être envoyé. Utilisez le plus récent.");
    } catch (err) {
      setError({ title: authErrorTitle(err), message: authErrorMessage(err, "Impossible de renvoyer le code pour le moment.") });
    }
    setResending(false);
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); verify(); }} noValidate>
      <div className="flex items-center gap-3 p-3.5 mb-6" style={{ background: "var(--bg-elevated)", border: "1px solid var(--rv-border)", borderRadius: 8 }}>
        <span className="inline-flex items-center justify-center flex-shrink-0 w-9 h-9" style={{ background: "var(--gold-subtle)", color: "var(--gold-dark)", borderRadius: 8 }}>
          <MailCheck size={17} aria-hidden />
        </span>
        <div className="min-w-0">
          <div className="font-body text-[12px]" style={{ color: "var(--text-muted)" }}>Code envoyé à</div>
          <div className="font-body text-[14px] font-medium truncate" style={{ color: "var(--text-primary)" }}>{email}</div>
        </div>
      </div>

      <label htmlFor="otp-code" className="label-tech block mb-3" style={{ fontSize: 11, color: "var(--text-secondary)" }}>Code à 6 chiffres</label>
      <InputOTP
        id="otp-code"
        maxLength={6}
        value={code}
        onChange={(v) => { setCode(v); if (error) setError(null); }}
        onComplete={(v) => verify(v)}
        pattern={REGEXP_ONLY_DIGITS}
        inputMode="numeric"
        autoComplete="one-time-code"
        autoFocus
        disabled={verifying}
        aria-describedby="otp-aide"
        aria-invalid={error ? true : undefined}
        containerClassName="justify-start"
      >
        <InputOTPGroup className="gap-2 sm:gap-2.5">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <InputOTPSlot key={i} index={i}
              className="h-12 w-11 sm:h-14 sm:w-12 border rounded-md font-display text-[20px]"
              style={{ background: "var(--bg-input)", borderColor: error ? "var(--crimson)" : "var(--border-input)", color: "var(--text-primary)" }} />
          ))}
        </InputOTPGroup>
      </InputOTP>
      <p id="otp-aide" className="mt-3 font-body text-[12px]" style={{ color: "var(--text-muted)" }}>
        Le code est valable 15 minutes. Pensez à vérifier vos courriers indésirables.
      </p>

      <div className="mt-5 space-y-3" aria-live="polite">
        {error && <FormAlert title={error.title}>{error.message}</FormAlert>}
        {notice && !error && <FormAlert tone="success">{notice}</FormAlert>}
      </div>

      <SubmitButton className="mt-6" loading={verifying} loadingLabel="Vérification en cours" disabled={verifying || code.length < 6}>
        Valider le code
      </SubmitButton>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        {onChangeEmail ? (
          <button type="button" onClick={onChangeEmail} className="inline-flex items-center gap-1.5 font-display text-[11px] uppercase tracking-[0.1em] hover:underline underline-offset-4" style={{ color: "var(--text-secondary)" }}>
            <ArrowLeft size={13} aria-hidden /> {changeLabel}
          </button>
        ) : <span />}
        {cooldown > 0 ? (
          <span className="font-body text-[13px]" style={{ color: "var(--text-muted)" }}>Nouveau code dans {cooldown} s</span>
        ) : (
          <button type="button" onClick={resend} disabled={resending} className="inline-flex items-center gap-1.5 font-display text-[11px] uppercase tracking-[0.1em] hover:underline underline-offset-4 disabled:opacity-50" style={{ color: "var(--gold-dark)" }}>
            <RotateCw size={13} aria-hidden className={resending ? "animate-spin" : ""} /> Renvoyer le code
          </button>
        )}
      </div>
    </form>
  );
}
