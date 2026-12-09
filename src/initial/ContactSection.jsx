import { db } from '@/api/client';

import { useState, useEffect } from "react";

import { toast } from "sonner";
import { Mail, Phone, MapPin, Send, Loader2, CheckCircle2, Linkedin, Twitter, Instagram, Facebook, Youtube } from "lucide-react";
import { tr } from "@/i18n";

export default function ContactSection() {
  const [config, setConfig] = useState(null);
  const [form, setForm] = useState({ name: "", email: "", subject: "", message: "" });
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const configs = await db.entities.SiteConfig.list();
        if (configs.length > 0) setConfig(configs[0]);
      } catch {}
    })();
  }, []);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  async function handleSubmit(e) {
    e.preventDefault();
    setSending(true);
    try {
      await db.entities.ContactMessage.create({
        name: form.name,
        email: form.email,
        subject: form.subject,
        message: form.message,
        status: "new",
      });
      setSent(true);
      setForm({ name: "", email: "", subject: "", message: "" });
      toast.success(tr("◈ Message envoyé — nous vous répondrons rapidement"));
    } catch (err) {
      toast.error(err?.message || tr("Erreur lors de l'envoi du message"));
    }
    setSending(false);
  }

  const socials = [
    { url: config?.linkedin, icon: Linkedin, label: tr("LinkedIn") },
    { url: config?.twitter, icon: Twitter, label: tr("Twitter / X") },
    { url: config?.instagram, icon: Instagram, label: tr("Instagram") },
    { url: config?.facebook, icon: Facebook, label: tr("Facebook") },
    { url: config?.youtube, icon: Youtube, label: tr("YouTube") },
  ].filter((s) => s.url);

  return (
    <section id="contact" className="py-12 md:py-24 px-5 md:px-10" style={{ background: "var(--bg-surface)" }}>
      <div className="max-w-7xl mx-auto grid lg:grid-cols-2 gap-8 md:gap-12">
        {/* Infos de contact */}
        <div>
          <p className="label-tech mb-3">{tr("◈ CONTACTEZ-NOUS")}</p>
          <h2 className="font-display mb-5 md:mb-6" style={{ fontSize: "clamp(1.5rem, 3.2vw, 2.6rem)", color: "var(--text-primary)" }}>{tr("PARLONS DE VOTRE")}<br /><span style={{ color: "var(--gold)" }}>{tr("PROJET")}</span>
          </h2>
          <p className="font-body text-[14px] mb-6 md:mb-8" style={{ color: "var(--text-secondary)", maxWidth: 420 }}>{tr("Une question, une démo, un partenariat ? Notre équipe vous répond sous 24h.")}</p>

          <div className="space-y-4">
            {config?.email && (
              <ContactRow icon={<Mail size={16} />} label={tr("EMAIL")} value={config.email} href={`mailto:${config.email}`} />
            )}
            {config?.phone && (
              <ContactRow icon={<Phone size={16} />} label={tr("TÉLÉPHONE")} value={config.phone} href={`tel:${config.phone}`} />
            )}
            {config?.address && (
              <ContactRow icon={<MapPin size={16} />} label={tr("ADRESSE")} value={config.address} />
            )}
          </div>

          {socials.length > 0 && (
            <div className="mt-8">
              <div className="label-tech mb-3">{tr("SUIVEZ-NOUS")}</div>
              <div className="flex items-center gap-3">
                {socials.map((s) => {
                  const Icon = s.icon;
                  return (
                    <a key={s.label} href={s.url} target="_blank" rel="noreferrer" title={s.label}
                      className="inline-flex items-center justify-center w-10 h-10 transition-colors"
                      style={{ background: "var(--bg-elevated)", borderRadius: "var(--r-md)", color: "var(--text-secondary)" }}>
                      <Icon size={16} />
                    </a>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Formulaire */}
        <div className="rv-card p-5 md:p-8">
          {sent ? (
            <div className="flex flex-col items-center justify-center text-center py-12">
              <CheckCircle2 size={40} style={{ color: "var(--emerald)", marginBottom: 16 }} />
              <div className="font-display text-[18px]" style={{ color: "var(--text-primary)" }}>{tr("MESSAGE ENVOYÉ")}</div>
              <p className="mt-2 font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>{tr("Merci de nous avoir contactés. Nous vous répondrons dans les plus brefs délais.")}</p>
              <button onClick={() => setSent(false)} className="btn-secondary mt-6">{tr("ENVOYER UN AUTRE MESSAGE")}</button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="label-tech block mb-2">{tr("NOM *")}</label>
                  <input required value={form.name} onChange={(e) => set("name", e.target.value)} className="rv-input" placeholder={tr("Votre nom")} />
                </div>
                <div>
                  <label className="label-tech block mb-2">{tr("EMAIL *")}</label>
                  <input type="email" required value={form.email} onChange={(e) => set("email", e.target.value)} className="rv-input" placeholder={tr("vous@exemple.com")} />
                </div>
              </div>
              <div>
                <label className="label-tech block mb-2">{tr("SUJET")}</label>
                <input value={form.subject} onChange={(e) => set("subject", e.target.value)} className="rv-input" placeholder={tr("Objet de votre message")} />
              </div>
              <div>
                <label className="label-tech block mb-2">{tr("MESSAGE *")}</label>
                <textarea required value={form.message} onChange={(e) => set("message", e.target.value)} rows={5} className="rv-input" placeholder={tr("Votre message...")} />
              </div>
              <button type="submit" disabled={sending} className="btn-primary w-full inline-flex items-center justify-center gap-2">
                <span>{sending ? tr("ENVOI EN COURS…") : tr("◈ ENVOYER LE MESSAGE")}</span>
                {!sending && <Send size={14} style={{ position: "relative", zIndex: 1 }} />}
              </button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}

function ContactRow({ icon, label, value, href }) {
  const content = (
    <div className="flex items-center gap-3">
      <span className="inline-flex items-center justify-center flex-shrink-0"
        style={{ width: 36, height: 36, background: "var(--gold-subtle)", borderRadius: "var(--r-md)", color: "var(--gold-dark)" }}>
        {icon}
      </span>
      <div>
        <div className="label-tech">{label}</div>
        <div className="font-body text-[14px]" style={{ color: "var(--text-primary)" }}>{value}</div>
      </div>
    </div>
  );
  return href ? <a href={href} className="block transition-opacity hover:opacity-70">{content}</a> : content;
}