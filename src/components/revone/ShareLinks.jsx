import { db } from '@/api/client';
import { useState } from "react";
import { toast } from "sonner";
import { GmailLogo, OutlookLogo, WhatsAppLogo, TelegramLogo } from "@/components/revone/BrandLogos";

export default function ShareLinks({ linkId, url, code, recipientEmail, fileName }) {
  const [sending, setSending] = useState(false);
  const [email, setEmail] = useState(recipientEmail || "");
  const [whatsappNumber, setWhatsappNumber] = useState("");

  const subject = `◈ REVONE — Document protégé : ${fileName}`;

  function buildMessage() {
    const lines = [
      "◈ REVONE — DOCUMENT PROTÉGÉ ◈",
      "",
      `Document : ${fileName}`,
      "",
      "Vous avez reçu un document sécurisé via REVONE.",
      "Chaque consultation est tracée et journalisée.",
      "",
      "LIEN D'ACCÈS :",
      url,
    ];
    if (code) {
      lines.push("", "CODE D'ACCÈS :", code);
      lines.push("", "⚠ Ce code est personnel et limité dans le temps. Ne le partagez pas.");
    }
    lines.push(
      "",
      "Comment accéder :",
      "1. Cliquez sur le lien d'accès",
      "2. Saisissez votre identité (prénom, nom, email)",
      "3. Entrez le code d'accès reçu",
      "",
      "◈ Revone — Traçabilité & Sécurité Documentaire"
    );
    return lines.join("\n");
  }

  async function sendViaRevone() {
    if (!linkId || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { toast.error("Saisissez une adresse e-mail valide."); return; }
    setSending(true);
    try {
      const r = await db.links.send(linkId, { to: email, code });
      toast.success(r.delivered ? "● E-mail envoyé" : "● E-mail simulé (SMTP non configuré — voir la console du serveur)");
    } catch (err) {
      toast.error(err?.message || "Envoi impossible.");
    }
    setSending(false);
  }

  function shareGmail() {
    const to = encodeURIComponent(email || "");
    const su = encodeURIComponent(subject);
    const body = encodeURIComponent(buildMessage());
    window.open(
      `https://mail.google.com/mail/?view=cm&fs=1&to=${to}&su=${su}&body=${body}`,
      "_blank"
    );
  }

  function shareOutlook() {
    const to = encodeURIComponent(email || "");
    const su = encodeURIComponent(subject);
    const body = encodeURIComponent(buildMessage());
    window.open(
      `https://outlook.live.com/mail/0/deeplink/compose?to=${to}&subject=${su}&body=${body}`,
      "_blank"
    );
  }

  function shareWhatsApp() {
    const cleaned = whatsappNumber.replace(/[^0-9]/g, "");
    if (!cleaned || cleaned.length < 8) {
      toast.error("Veuillez saisir un numéro WhatsApp valide");
      return;
    }
    const text = encodeURIComponent(buildMessage());
    window.open(`https://wa.me/${cleaned}?text=${text}`, "_blank");
  }

  function shareTelegram() {
    const text = encodeURIComponent(buildMessage());
    window.open(
      `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${text}`,
      "_blank"
    );
  }

  return (
    <div className="p-4" style={{ background: "var(--bg-base)", border: "1px solid var(--rv-border)", borderRadius: 4 }}>
      <div className="label-tech mb-3" style={{ color: "var(--gold-dark)" }}>◈ ENVOYER LE LIEN & LE CODE</div>

      {/* Email field (shared by Gmail & Outlook) */}
      <label className="label-tech block mb-1.5">EMAIL DESTINATAIRE</label>
      <input
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        className="rv-input mb-3"
        placeholder="destinataire@email.com"
      />

      {linkId && (
        <button onClick={sendViaRevone} disabled={sending}
          className="btn-primary w-full inline-flex items-center justify-center gap-2 mb-3">
          <span>{sending ? "ENVOI..." : "ENVOYER PAR E-MAIL (REVONE)"}</span>
        </button>
      )}

      {/* Email channels */}
      <div className="grid grid-cols-2 gap-2 mb-3">
        <button
          onClick={shareGmail}
          className="inline-flex items-center justify-center gap-2 py-2.5 font-display text-[11px] uppercase tracking-[0.08em] transition-opacity hover:opacity-85"
          style={{ background: "#EA4335", color: "#fff", border: "none", borderRadius: 3, cursor: "pointer" }}
        >
          <GmailLogo size={16} /> GMAIL
        </button>
        <button
          onClick={shareOutlook}
          className="inline-flex items-center justify-center gap-2 py-2.5 font-display text-[11px] uppercase tracking-[0.08em] transition-opacity hover:opacity-85"
          style={{ background: "#0078D4", color: "#fff", border: "none", borderRadius: 3, cursor: "pointer" }}
        >
          <OutlookLogo size={16} /> OUTLOOK
        </button>
      </div>

      {/* WhatsApp */}
      <label className="label-tech block mb-1.5">WHATSAPP (INDICATIF + NUMÉRO)</label>
      <div className="flex gap-2 mb-3">
        <input
          type="tel"
          value={whatsappNumber}
          onChange={(e) => setWhatsappNumber(e.target.value)}
          className="rv-input flex-1"
          placeholder="+225 07 00 00 00 00"
        />
        <button
          onClick={shareWhatsApp}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 font-display text-[11px] uppercase tracking-[0.08em] transition-opacity hover:opacity-85 flex-shrink-0"
          style={{ background: "#25D366", color: "#fff", border: "none", borderRadius: 3, cursor: "pointer" }}
        >
          <WhatsAppLogo size={16} /> WHATSAPP
        </button>
      </div>

      {/* Telegram */}
      <button
        onClick={shareTelegram}
        className="inline-flex items-center justify-center gap-2 w-full py-2.5 font-display text-[11px] uppercase tracking-[0.08em] transition-opacity hover:opacity-85"
        style={{ background: "#0088cc", color: "#fff", border: "none", borderRadius: 3, cursor: "pointer" }}
      >
        <TelegramLogo size={16} /> TELEGRAM
      </button>
    </div>
  );
}