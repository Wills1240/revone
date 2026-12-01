import { db } from '@/api/client';

import { useState, useEffect } from "react";
import { Link } from "react-router-dom";

import { toast } from "sonner";
import { Mail, Phone, MapPin, Send, CheckCircle2, Linkedin, Twitter, Instagram, Facebook, Youtube } from "lucide-react";

export default function ContactSection() {
  const [config, setConfig] = useState(null);
  const [form, setForm] = useState({ name: "", email: "", subject: "", message: "" });
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const configs = await db.entities.SiteConfig.list();
        if (alive && configs.length > 0) setConfig(configs[0]);
      } catch { /* coordonnées facultatives */ }
    })();
    return () => { alive = false; };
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
      toast.success("◈ Message envoyé. Nous vous répondrons rapidement.");
    } catch (err) {
      toast.error(err?.status === 0 ? "Connexion au serveur impossible. Vérifiez votre connexion internet, puis réessayez." : (err?.message || "Le message n'a pas pu être envoyé. Réessayez."));
    }
    setSending(false);
  }

  const socials = [
    { url: config?.linkedin, icon: Linkedin, label: "LinkedIn" },
    { url: config?.twitter, icon: Twitter, label: "X (Twitter)" },
    { url: config?.instagram, icon: Instagram, label: "Instagram" },
    { url: config?.facebook, icon: Facebook, label: "Facebook" },
    { url: config?.youtube, icon: Youtube, label: "YouTube" },
  ].filter((s) => s.url);

  return (
    <section id="contact" aria-labelledby="contact-titre" className="scroll-mt-16 py-16 md:py-24 px-5 md:px-10" style={{ background: "var(--bg-surface)" }}>
      <div className="max-w-7xl mx-auto grid lg:grid-cols-2 gap-10 md:gap-12">
        {/* Coordonnées */}
        <div>
          <p className="label-tech mb-4" style={{ color: "var(--gold-dark)", fontSize: 11 }}>◈ Contactez-nous</p>
          <h2 id="contact-titre" className="font-display leading-[1.12] mb-5 md:mb-6" style={{ fontSize: "clamp(1.55rem, 3.4vw, 2.6rem)", color: "var(--text-primary)" }}>
            PARLONS DE VOTRE<br /><span style={{ color: "var(--gold-dark)" }}>PROJET.</span>
          </h2>
          <p className="font-body text-[15px] md:text-[17px] leading-relaxed mb-8" style={{ color: "var(--text-secondary)", maxWidth: 460 }}>
            Une question, une démonstration, un partenariat ? Notre équipe vous répond sous 24 heures ouvrées.
          </p>

          <div className="space-y-4">
            {config?.email && (
              <ContactRow icon={<Mail size={16} aria-hidden />} label="E-mail" value={config.email} href={`mailto:${config.email}`} />
            )}
            {config?.phone && (
              <ContactRow icon={<Phone size={16} aria-hidden />} label="Téléphone" value={config.phone} href={`tel:${config.phone}`} />
            )}
            {config?.address && (
              <ContactRow icon={<MapPin size={16} aria-hidden />} label="Adresse" value={config.address} />
            )}
          </div>

          {socials.length > 0 && (
            <div className="mt-8">
              <div className="label-tech mb-3">Suivez-nous</div>
              <ul className="flex items-center gap-3">
                {socials.map((s) => {
                  const Icon = s.icon;
                  return (
                    <li key={s.label}>
                      <a href={s.url} target="_blank" rel="noopener noreferrer" aria-label={`${s.label} (nouvel onglet)`} title={s.label}
                        className="rv-press inline-flex items-center justify-center w-10 h-10 transition-colors hover:text-[var(--text-primary)]"
                        style={{ background: "var(--bg-elevated)", border: "1px solid var(--rv-border)", borderRadius: 8, color: "var(--text-secondary)" }}>
                        <Icon size={16} aria-hidden />
                      </a>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>

        {/* Formulaire */}
        <div className="rv-card p-5 md:p-8" style={{ borderRadius: 12, background: "var(--bg-elevated)" }}>
          {sent ? (
            <div className="flex flex-col items-center justify-center text-center py-12" role="status">
              <CheckCircle2 size={40} aria-hidden style={{ color: "var(--emerald)", marginBottom: 16 }} />
              <h3 className="font-display text-[18px]" style={{ color: "var(--text-primary)" }}>MESSAGE ENVOYÉ</h3>
              <p className="mt-2 font-body text-[14px]" style={{ color: "var(--text-secondary)" }}>
                Merci de nous avoir écrit. Nous vous répondrons dans les meilleurs délais.
              </p>
              <button type="button" onClick={() => setSent(false)} className="btn-secondary mt-6">
                Envoyer un autre message
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="contact-nom" className="label-tech block mb-2" style={{ fontSize: 11, color: "var(--text-secondary)" }}>Nom *</label>
                  <input id="contact-nom" required autoComplete="name" value={form.name} onChange={(e) => set("name", e.target.value)} className="rv-input" />
                </div>
                <div>
                  <label htmlFor="contact-email" className="label-tech block mb-2" style={{ fontSize: 11, color: "var(--text-secondary)" }}>E-mail *</label>
                  <input id="contact-email" type="email" required autoComplete="email" value={form.email} onChange={(e) => set("email", e.target.value)} className="rv-input" />
                </div>
              </div>
              <div>
                <label htmlFor="contact-sujet" className="label-tech block mb-2" style={{ fontSize: 11, color: "var(--text-secondary)" }}>Sujet</label>
                <input id="contact-sujet" value={form.subject} onChange={(e) => set("subject", e.target.value)} className="rv-input" />
              </div>
              <div>
                <label htmlFor="contact-message" className="label-tech block mb-2" style={{ fontSize: 11, color: "var(--text-secondary)" }}>Message *</label>
                <textarea id="contact-message" required value={form.message} onChange={(e) => set("message", e.target.value)} rows={5} className="rv-input" />
              </div>
              <p className="font-body text-[12px]" style={{ color: "var(--text-muted)" }}>
                * Champs obligatoires. Vos coordonnées servent uniquement à vous répondre (<Link to="/privacy" className="underline underline-offset-2" style={{ color: "var(--gold-dark)" }}>politique de confidentialité</Link>).
              </p>
              <button type="submit" disabled={sending} className="btn-primary w-full inline-flex items-center justify-center gap-2">
                <span>{sending ? "Envoi en cours" : "Envoyer le message"}</span>
                {!sending && <Send size={14} aria-hidden style={{ position: "relative", zIndex: 1 }} />}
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
        style={{ width: 40, height: 40, background: "var(--gold-subtle)", border: "1px solid var(--border-strong)", borderRadius: 10, color: "var(--gold-dark)" }}>
        {icon}
      </span>
      <div>
        <div className="label-tech">{label}</div>
        <div className="font-body text-[15px]" style={{ color: "var(--text-primary)" }}>{value}</div>
      </div>
    </div>
  );
  return href ? <a href={href} className="block transition-opacity hover:opacity-75">{content}</a> : content;
}
