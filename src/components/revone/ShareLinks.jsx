import { db } from '@/api/client';
import { useId, useState } from "react";
import { toast } from "sonner";
import { Loader2, Mail } from "lucide-react";
import { GmailLogo, OutlookLogo, WhatsAppLogo, TelegramLogo } from "@/components/revone/BrandLogos";
import { tr } from "@/i18n";

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

// Canaux de partage : pastille aux couleurs de la marque sur un bouton neutre (contraste AA dans les deux thèmes).
function ChannelButton({ color, logo, label, onClick, className = "" }) {
  return (
    <button type="button" onClick={onClick}
      className={`rv-press inline-flex items-center justify-center gap-2 py-2.5 px-3 font-display text-[11px] uppercase tracking-[0.08em] transition-colors bg-[var(--fill-input)] hover:bg-[var(--bg-hover)] ${className}`}
      style={{ color: "var(--text-primary)", borderRadius: "var(--r-sm)", cursor: "pointer" }}>
      <span className="inline-flex items-center justify-center" style={{ width: 22, height: 22, background: color, borderRadius: "var(--r-xs)" }} aria-hidden>{logo}</span>
      {label}
    </button>
  );
}

export default function ShareLinks({ linkId, url, code, recipientEmail, fileName }) {
  const [sending, setSending] = useState(false);
  const [email, setEmail] = useState(recipientEmail || "");
  const [note, setNote] = useState("");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const emailId = useId();
  const noteId = useId();
  const phoneId = useId();

  const subject = tr("REVONE : document protégé, {p0}", { p0: fileName });

  function buildMessage() {
    const lines = [
      tr("REVONE : DOCUMENT PROTÉGÉ"),
      "",
      tr("Document : {p0}", { p0: fileName }),
      "",
      tr("Vous avez reçu un document sécurisé via REVONE."),
      tr("Chaque consultation est tracée et journalisée."),
    ];
    if (note.trim()) lines.push("", note.trim());
    lines.push("", tr("LIEN D'ACCÈS :"), url);
    if (code) {
      lines.push("", tr("CODE D'ACCÈS :"), code);
      lines.push("", tr("Important : ce code est personnel et limité dans le temps. Ne le partagez pas."));
    }
    lines.push(
      "",
      tr("Comment accéder :"),
      tr("1. Cliquez sur le lien d'accès"),
      tr("2. Saisissez votre identité (prénom, nom, e-mail)"),
      tr("3. Entrez le code d'accès reçu"),
      "",
      tr("REVONE : traçabilité et sécurité documentaire")
    );
    return lines.join("\n");
  }

  async function sendViaRevone() {
    if (!linkId || !EMAIL_RE.test(email.trim())) { toast.error(tr("Saisissez une adresse e-mail valide.")); return; }
    setSending(true);
    try {
      const r = await db.links.send(linkId, { to: email.trim(), code, ...(note.trim() ? { message: note.trim() } : {}) });
      toast.success(r.delivered ? tr("E-mail envoyé") : tr("E-mail simulé : SMTP non configuré (voir la console du serveur)"));
    } catch (err) {
      toast.error(err?.message || tr("Envoi impossible."));
    }
    setSending(false);
  }

  function shareGmail() {
    const to = encodeURIComponent(email || "");
    const su = encodeURIComponent(subject);
    const body = encodeURIComponent(buildMessage());
    window.open(`https://mail.google.com/mail/?view=cm&fs=1&to=${to}&su=${su}&body=${body}`, "_blank", "noopener");
  }

  function shareOutlook() {
    const to = encodeURIComponent(email || "");
    const su = encodeURIComponent(subject);
    const body = encodeURIComponent(buildMessage());
    window.open(`https://outlook.live.com/mail/0/deeplink/compose?to=${to}&subject=${su}&body=${body}`, "_blank", "noopener");
  }

  function shareWhatsApp() {
    const cleaned = whatsappNumber.replace(/[^0-9]/g, "");
    if (!cleaned || cleaned.length < 8) {
      toast.error(tr("Veuillez saisir un numéro WhatsApp valide"));
      return;
    }
    const text = encodeURIComponent(buildMessage());
    window.open(`https://wa.me/${cleaned}?text=${text}`, "_blank", "noopener");
  }

  function shareTelegram() {
    const text = encodeURIComponent(buildMessage());
    window.open(`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${text}`, "_blank", "noopener");
  }

  return (
    <div className="rv-inset p-4">
      <div className="label-tech mb-3" style={{ color: "var(--gold-dark)" }}>{tr("ENVOYER LE LIEN ET LE CODE")}</div>

      {/* Adresse e-mail (envoi REVONE, Gmail et Outlook) */}
      <label htmlFor={emailId} className="label-tech block mb-1.5">{tr("EMAIL DESTINATAIRE")}</label>
      <input
        id={emailId}
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        className="rv-input mb-3"
        placeholder={tr("destinataire@email.com")}
        autoComplete="off"
      />

      <label htmlFor={noteId} className="label-tech block mb-1.5">{tr("MESSAGE PERSONNEL (FACULTATIF)")}</label>
      <textarea
        id={noteId}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        className="rv-input mb-3 resize-none"
        rows={2}
        maxLength={500}
        placeholder={tr("Quelques mots pour le destinataire")}
      />

      {linkId && (
        <button type="button" onClick={sendViaRevone} disabled={sending}
          className="btn-primary w-full inline-flex items-center justify-center gap-2 mb-3">
          {sending ? <Loader2 size={14} className="animate-spin" style={{ position: "relative", zIndex: 1 }} aria-hidden /> : <Mail size={14} style={{ position: "relative", zIndex: 1 }} aria-hidden />}
          <span>{sending ? tr("ENVOI EN COURS") : tr("ENVOYER PAR E-MAIL (REVONE)")}</span>
        </button>
      )}

      {/* Messageries */}
      <div className="grid grid-cols-2 gap-2 mb-3">
        <ChannelButton color="#EA4335" logo={<GmailLogo size={14} />} label={tr("GMAIL")} onClick={shareGmail} />
        <ChannelButton color="#0078D4" logo={<OutlookLogo size={14} />} label={tr("OUTLOOK")} onClick={shareOutlook} />
      </div>

      {/* WhatsApp */}
      <label htmlFor={phoneId} className="label-tech block mb-1.5">{tr("WHATSAPP (INDICATIF ET NUMÉRO)")}</label>
      <div className="flex gap-2 mb-3">
        <input
          id={phoneId}
          type="tel"
          value={whatsappNumber}
          onChange={(e) => setWhatsappNumber(e.target.value)}
          className="rv-input flex-1 min-w-0"
          placeholder="+225 07 00 00 00 00"
          autoComplete="off"
        />
        <ChannelButton color="#25D366" logo={<WhatsAppLogo size={14} />} label={tr("WHATSAPP")} onClick={shareWhatsApp} className="flex-shrink-0" />
      </div>

      {/* Telegram */}
      <ChannelButton color="#0088cc" logo={<TelegramLogo size={14} />} label={tr("TELEGRAM")} onClick={shareTelegram} className="w-full" />
    </div>
  );
}
