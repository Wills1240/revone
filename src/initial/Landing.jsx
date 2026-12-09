import { db } from '@/api/client';

import { useState, useEffect } from "react";
import { Link } from "react-router-dom";

import Logo from "@/initial/Logo";
import NetworkTreeSVG from "@/initial/NetworkTreeSVG";
import ContactSection from "@/initial/ContactSection";
import { ArrowRight } from "lucide-react";
import { PublicNav } from "@/components/landing/LandingChrome";
import { tr } from "@/i18n";

const TICKER_ITEMS = [
tr("ID FICHIER : f7a2-4b8c | ÉVÉNEMENT : OUVERTURE | APPAREIL : MacBook Pro | IP : 92.168.45.12 | LIEU : Abidjan, CI | STATUT : AUTORISÉ"),
tr("ID FICHIER : a1b3-9c2d | ÉVÉNEMENT : COPIE BLOQUÉE | APPAREIL : Téléphone Android | IP : 197.210.54.32 | LIEU : Lagos, NG | STATUT : JOURNALISÉ"),
tr("ID FICHIER : e5d7-2f1a | ÉVÉNEMENT : TENTATIVE D'IMPRESSION | STATUT : JOURNALISÉ | 14:15:02 UTC"),
tr("ID FICHIER : 3c8b-7e2f | ÉVÉNEMENT : TENTATIVE DE CAPTURE | LIEU : Dakar, SN | STATUT : JOURNALISÉ"),
tr("ID FICHIER : b9d4-1a5c | ÉVÉNEMENT : DEMANDE DE TÉLÉCHARGEMENT | APPAREIL : iPhone 14 | STATUT : EN ATTENTE")];

const PROTECTIONS = [
{ n: "01", t: tr("Carte de Voyage"), d: tr("Visualisez chaque ouverture, chaque appareil, chaque ville. Graphe interactif en temps réel."), span: "2x1" },
{ n: "02", t: tr("Empreinte Forensique"), d: tr("Combinaison unique gravée par copie. Chaque fuite reste attribuable à son destinataire d'origine."), span: "2x1" },
{ n: "03", t: tr("Suivi des Ouvertures"), d: tr("Alerte e-mail et push à chaque consultation. Plages horaires autorisées.") },
{ n: "04", t: tr("Détection de Capture"), d: tr("Détection et journalisation des tentatives de capture (PrintScreen, raccourcis). Toute copie reste identifiable.") },
{ n: "05", t: tr("Code Unique"), d: tr("Code d'autorisation à usage unique généré par le système pour chaque action sensible.") },
{ n: "06", t: tr("Révocation Instantanée"), d: tr("Coupez l'accès à tout instant. Les lecteurs en cours sont éjectés.") },
{ n: "07", t: tr("Expiration"), d: tr("Date fixe, nombre d'ouvertures ou inactivité.") },
{ n: "08", t: tr("Watermark Dynamique"), d: tr("Filigrane personnalisé par destinataire.") }];

export default function Landing() {
  return (
    <div className="min-h-screen">
      <PublicNav links={MENU} />
      <Hero />
      <Ticker />
      <RealitySection />
      <ProtectionsGrid />
      <StatsSection />
      <PricingSection />
      <ContactSection />
      <Footer />
    </div>);

}

// Sections du menu (en-tête commun : défilement glissant et pastille)
const MENU = [
  { href: "#realite", label: tr("La réalité") },
  { href: "#protections", label: tr("Protections") },
  { href: "#tarifs", label: tr("Tarifs") },
  { href: "#contact", label: tr("Contact") },
];
function Hero() {
  return (
    <section className="relative pt-6 md:pt-16 pb-10 md:pb-20 px-5 md:px-10" style={{ minHeight: "100vh" }}>
      <HexBackground />
      <div className="relative max-w-7xl mx-auto grid lg:grid-cols-2 gap-8 md:gap-12 items-center">
        <div className="animate-slide-up">

          <h1 className="font-display leading-[1.08] mb-5 md:mb-8" style={{ fontSize: "clamp(1.85rem, 5vw, 4rem)", color: "var(--text-primary)" }}>{tr("VOTRE FICHIER")}<br />{tr("A VOYAGÉ.")}<br />
            <span style={{ color: "var(--gold)" }}>{tr("NOUS L'AVONS SUIVI.")}</span>
          </h1>
          <p className="font-body text-[15px] md:text-lg mb-8 md:mb-10" style={{ color: "var(--text-secondary)", maxWidth: 480 }}>{tr("Revone appose une empreinte numérique invisible sur chaque document que vous partagez. En temps réel, vous savez où il est, sur quel appareil, par quel chemin.")}</p>
          <div className="flex flex-col sm:flex-row gap-3">
            <Link to="/login" className="btn-primary inline-flex items-center justify-center gap-2">
              <span>{tr("ACCÉDER À L'ESPACE")}</span>
              <ArrowRight size={16} style={{ position: "relative", zIndex: 1 }} />
            </Link>
            <a href="#protections" className="btn-secondary text-center">{tr("VOIR LES PROTECTIONS")}</a>
          </div>
        </div>
        <div className="hidden lg:block animate-slide-up stagger-2" style={{ height: 520 }}>
          <NetworkTreeSVG />
        </div>
      </div>
    </section>);

}

function HexBackground() {
  return (
    <svg className="absolute inset-0 w-full h-full pointer-events-none" style={{ opacity: 0.5 }} preserveAspectRatio="xMidYMid slice">
      <defs>
        <pattern id="hex" x="0" y="0" width="60" height="52" patternUnits="userSpaceOnUse">
          <polygon points="30,2 56,17 56,47 30,62 4,47 4,17" fill="none" stroke="rgba(26,26,26,0.05)" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#hex)" />
    </svg>);

}

function Ticker() {
  const items = [...TICKER_ITEMS, ...TICKER_ITEMS];
  return (
    <div className="relative overflow-hidden" style={{ height: 36, background: "var(--bg-surface)", borderTop: "1px solid var(--border-strong)", borderBottom: "1px solid var(--border-strong)" }}>
      <div className="absolute inset-0 flex items-center whitespace-nowrap animate-marquee">
        {items.map((t, i) =>
        <span key={i} className="font-display text-[11px] mx-8" style={{ color: "var(--text-muted)", letterSpacing: "0.05em" }}>{t}</span>
        )}
      </div>
    </div>);

}

function RealitySection() {
  return (
    <section id="realite" className="py-12 md:py-24 px-5 md:px-10" style={{ background: "var(--bg-surface)" }}>
      <div className="max-w-7xl mx-auto grid lg:grid-cols-2 gap-6 md:gap-12 items-start">
        <div>
          <p className="label-tech mb-6">{tr("LA RÉALITÉ")}</p>
          <h2 className="font-display leading-[1.1]" style={{ fontSize: "clamp(1.5rem, 3.2vw, 2.6rem)", color: "var(--text-primary)" }}>{tr("LE FICHIER EST PARTI.")}<br /><span style={{ color: "var(--gold)" }}>{tr("VOUS NE SAVEZ PLUS OÙ.")}</span>
          </h2>
          <p className="mt-4 md:mt-6 font-body text-[14px] md:text-base" style={{ color: "var(--text-secondary)", maxWidth: 480 }}>{tr("Vos NDA, business plans, prototypes, contrats. Une fois envoyés, leur trajet vous échappe. Aucune preuve, aucun retour. Revone change cela.")}</p>
        </div>
        <div className="grid gap-4">
          <IncidentCard n="001" type={tr("Fuite via WhatsApp")} file={tr("Business Plan v2.pdf")} dest={tr("Inconnu")} country={tr("Inconnu")} proof={tr("AUCUNE")} mode="without" />
          <IncidentCard n="002" type={tr("Consultation tracée")} file={tr("NDA Confidentiel.docx")} dest={tr("Identifié")} country={tr("Abidjan, CI")} proof={tr("GÉNÉRÉES")} mode="with" />
        </div>
      </div>
    </section>);

}

function IncidentCard({ n, type, file, dest, country, proof, mode }) {
  const isWith = mode === "with";
  return (
    <div className="rv-card overflow-hidden" style={{ borderRadius: "var(--r-lg)" }}>
      <div className="p-5">
        <p className="font-display text-[10px] uppercase tracking-[0.15em] mb-3" style={{ color: "var(--text-muted)" }}>{tr("INCIDENT #")}{n} </p>
        <Row label={tr("TYPE")} value={type} />
        <Row label={tr("FICHIER")} value={file} />
        <Row label={tr("DESTINATAIRE")} value={dest} />
        <Row label={tr("LOCALISATION")} value={country} />
        <Row label={tr("PREUVES")} value={proof} />
      </div>
      <div className="px-5 py-3 font-display text-[11px] uppercase tracking-[0.12em]"
      style={{ background: isWith ? "var(--emerald-bg)" : "var(--crimson-bg)", color: isWith ? "var(--emerald)" : "var(--crimson)", borderTop: "1px solid var(--rv-border)" }}>
        {isWith ? tr("AVEC REVONE") : tr("SANS REVONE")}
      </div>
    </div>);

}

function Row({ label, value }) {
  return (
    <div className="flex justify-between py-1.5 font-display text-[11px]" style={{ borderBottom: "1px dashed var(--border-subtle)" }}>
      <span style={{ color: "var(--text-muted)" }}>{label}</span>
      <span style={{ color: "var(--text-primary)" }}>{value}</span>
    </div>);

}

function ProtectionsGrid() {
  return (
    <section id="protections" className="py-12 md:py-24 px-5 md:px-10">
      <div className="max-w-7xl mx-auto">
        <p className="label-tech mb-3">{tr("HUIT VERROUS")}</p>
        <h2 className="font-display mb-8 md:mb-12" style={{ fontSize: "clamp(1.6rem, 3.2vw, 2.6rem)", color: "var(--text-primary)" }}>{tr("PROTECTIONS GRANULAIRES")}</h2>
        <div className="grid md:grid-cols-4 gap-3 md:gap-4 auto-rows-[120px] md:auto-rows-[180px]">
          {PROTECTIONS.map((p) =>
          <div key={p.n} className={`rv-card p-4 md:p-6 relative overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[var(--shadow-md)]${p.span === "2x1" ? " md:col-span-2" : ""}`}>
            <span className="absolute top-2 start-3 md:top-3 md:start-4 font-display" style={{ fontSize: 40, color: "var(--gold)", opacity: 0.18, lineHeight: 1 }}>{p.n}</span>
              <div className="relative z-10 h-full flex flex-col justify-end">
                <h3 className="font-display text-[15px] mb-2" style={{ color: "var(--text-primary)" }}>{p.t.toUpperCase()}</h3>
                <p className="font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>{p.d}</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>);

}

function StatsSection() {
  const stats = [
  { v: "2,4M+", l: tr("Événements tracés") },
  { v: "99,8%", l: tr("Précision detect.") },
  { v: "< 3s", l: tr("Temps de réponse") },
  { v: "100%", l: tr("Copies traçables") }];

  return (
    <section className="py-10 md:py-20 px-5 md:px-10" style={{ background: "var(--bg-elevated)" }}>
      <div className="max-w-7xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-8 text-center">
        {stats.map((s) =>
        <div key={s.l}>
            <div className="font-display" style={{ fontSize: "clamp(28px, 6vw, 40px)", color: "var(--text-primary)", lineHeight: 1.1 }}>{s.v}</div>
            <div className="label-tech mt-2 md:mt-3" style={{ fontSize: 9 }}>{s.l}</div>
          </div>
        )}
      </div>
    </section>);

}

function PricingSection() {
  const [plans, setPlans] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const configs = await db.entities.SiteConfig.list();
        if (configs.length > 0 && configs[0].pricing_plans?.length > 0) {
          setPlans(configs[0].pricing_plans);
        }
      } catch {}
    })();
  }, []);

  const displayPlans = plans || [
  { name: "STARTER", classif: tr("PUBLIC"), access: tr("20 liens/mois"), lvl: tr("NIVEAU 1"), cost: tr("GRATUIT"), recommended: false },
  { name: "PRO", classif: tr("CONFIDENTIEL"), access: tr("Illimité"), lvl: tr("NIVEAU 3, TOUTES PROTECTIONS"), cost: tr("29 000 FCFA / mois"), recommended: true },
  { name: "ENTERPRISE", classif: tr("TOP SECRET"), access: tr("Illimité + API"), lvl: tr("NIVEAU 5 + SLA"), cost: tr("Sur devis"), recommended: false }];

  return (
    <section id="tarifs" className="py-12 md:py-24 px-5 md:px-10">
      <div className="max-w-7xl mx-auto">
        <p className="label-tech mb-3">{tr("DOSSIERS CLASSIFIÉS")}</p>
        <h2 className="font-display mb-8 md:mb-12" style={{ fontSize: "clamp(1.6rem, 3.2vw, 2.6rem)", color: "var(--text-primary)" }}>{tr("CHOISISSEZ VOTRE NIVEAU")}</h2>
        <div className="grid md:grid-cols-3 gap-4 md:gap-5">
          {displayPlans.map((p) =>
          <div key={p.name} className="rv-card p-5 md:p-6 relative" style={{ boxShadow: p.recommended ? "0 0 0 1.5px var(--gold), var(--shadow-card)" : "var(--shadow-card)" }}>
              {p.recommended &&
            <div className="absolute -top-3 start-4 md:start-6 px-3 py-1 font-display text-[10px] uppercase tracking-[0.15em]" style={{ background: "var(--gold)", color: "var(--bg-base)", borderRadius: "var(--r-xs)" }}>{tr("RECOMMANDÉ")}</div>
            }
              <div className="font-display text-[14px] mb-1" style={{ color: "var(--text-primary)" }}>{tr("DOSSIER :")}{" "}{p.name}</div>
              <div className="label-tech mb-5">{tr("CLASSIFICATION :")}{" "}{tr(p.classif)}</div>
              <div style={{ borderTop: "1px dashed var(--rv-border)" }} className="my-4" />
              <div className="space-y-2 font-display text-[12px]" style={{ color: "var(--text-primary)" }}>
                <div className="flex justify-between"><span style={{ color: "var(--text-muted)" }}>{tr("ACCÈS")}</span><span>{tr(p.access)}</span></div>
                <div className="flex justify-between"><span style={{ color: "var(--text-muted)" }}>{tr("PROTECTION")}</span><span>{tr(p.lvl)}</span></div>
                <div className="flex justify-between"><span style={{ color: "var(--text-muted)" }}>{tr("COÛT")}</span><span style={{ color: "var(--gold)" }}>{tr(p.cost)}</span></div>
              </div>
              <div style={{ borderTop: "1px dashed var(--rv-border)" }} className="my-4" />
              <Link to="/register" className="btn-secondary w-full inline-flex justify-center items-center gap-2">{tr("OUVRIR LE DOSSIER")}{" "}<ArrowRight size={14} />
              </Link>
            </div>
          )}
        </div>
      </div>
    </section>);

}

function Footer() {
  const [config, setConfig] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const configs = await db.entities.SiteConfig.list();
        if (configs.length > 0) setConfig(configs[0]);
      } catch {}
    })();
  }, []);

  const socials = [
  { url: config?.linkedin, label: tr("LinkedIn") },
  { url: config?.twitter, label: tr("Twitter / X") },
  { url: config?.instagram, label: tr("Instagram") },
  { url: config?.facebook, label: tr("Facebook") },
  { url: config?.youtube, label: tr("YouTube") }].
  filter((s) => s.url);

  return (
    <footer className="py-8 md:py-12 px-5 md:px-10" style={{ background: "var(--bg-surface)", borderTop: "1px solid var(--rv-border)" }}>
      <div className="max-w-7xl mx-auto grid md:grid-cols-4 gap-6 md:gap-8">
        <div>
          <Logo size={18} />
          <p className="mt-3 font-body text-[13px] italic" style={{ color: "var(--text-secondary)" }}>
            {config?.footer_text || tr("« Chaque fichier a une mémoire. Revone aussi. »")}
          </p>
          {config && (config.email || config.phone) &&
          <div className="mt-4 space-y-1 font-body text-[12px]" style={{ color: "var(--text-muted)" }}>
              {config.email && <div>{config.email}</div>}
              {config.phone && <div>{config.phone}</div>}
            </div>
          }
        </div>
        <FooterCol title={tr("PRODUIT")} items={["Protections", "Secure Viewer", "Scanner Forensique", "Tarifs"]} />
        <FooterCol title={tr("LÉGAL")} items={[{ label: tr("CGU"), to: "/cgu" }, { label: tr("Confidentialité"), to: "/privacy" }, "Cookies", "DPO"]} />
        <div>
          <div className="label-tech mb-4">{tr("CONTACT")}</div>
          <ul className="space-y-2 font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>
            {socials.map((s) =>
            <li key={s.label}><a href={s.url} target="_blank" rel="noreferrer" className="hover:text-[var(--text-primary)] transition-colors">{s.label}</a></li>
            )}
            {config?.support_email && <li><a href={`mailto:${config.support_email}`} className="hover:text-[var(--text-primary)] transition-colors">{tr("Support")}</a></li>}
            {config?.sales_email && <li><a href={`mailto:${config.sales_email}`} className="hover:text-[var(--text-primary)] transition-colors">{tr("Commercial")}</a></li>}
          </ul>
        </div>
      </div>
      <div className="max-w-7xl mx-auto mt-8 md:mt-10 pt-4 md:pt-6 font-display text-[10px] uppercase tracking-[0.15em] flex flex-col md:flex-row justify-between gap-2"
      style={{ borderTop: "1px solid var(--rv-border)", color: "var(--text-muted)" }}>
        <span>{config?.copyright_text || tr("© 2025 REVONE, TOUS DROITS RÉSERVÉS")}</span>
        <span>{config?.footer_description || tr("STARTUP IVOIRIENNE, CÔTE D'IVOIRE")}</span>
      </div>
    </footer>);

}

function FooterCol({ title, items }) {
  return (
    <div>
      <div className="label-tech mb-4">{title}</div>
      <ul className="space-y-2 font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>
        {items.map((item) => {
          const isObj = typeof item === 'object';
          const label = tr(isObj ? item.label : item);
          const to = isObj ? item.to : '#';
          return (
            <li key={label}>
              {to.startsWith('/') ?
              <Link to={to} className="hover:text-[var(--text-primary)] transition-colors">{label}</Link> :

              <a href={to} className="hover:text-[var(--text-primary)] transition-colors">{label}</a>
              }
            </li>);

        })}
      </ul>
    </div>);

}