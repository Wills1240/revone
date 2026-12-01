import { db } from '@/api/client';

import { useState, useEffect } from "react";
import { Link } from "react-router-dom";

import Logo from "@/components/revone/Logo";
import NetworkTreeSVG from "@/components/revone/NetworkTreeSVG";
import ContactSection from "@/components/landing/ContactSection";
import { ArrowRight } from "lucide-react";

const TICKER_ITEMS = [
"FILE_ID: f7a2-4b8c ◈ EVENT: OPEN ◈ DEVICE: MacBook Pro ◈ IP: 92.168.45.12 ◈ LOCATION: Abidjan, CI ◈ STATUS: AUTHORIZED",
"FILE_ID: a1b3-9c2d ◈ EVENT: COPY_RESTRICTED ◈ DEVICE: Android Phone ◈ IP: 197.210.54.32 ◈ LOCATION: Lagos, NG ◈ STATUS: JOURNALISÉ",
"FILE_ID: e5d7-2f1a ◈ EVENT: PRINT_ATTEMPT ◈ STATUS: JOURNALISÉ ◈ 14:15:02 UTC",
"FILE_ID: 3c8b-7e2f ◈ EVENT: CAPTURE_ATTEMPT ◈ LOCATION: Dakar, SN ◈ STATUS: JOURNALISÉ",
"FILE_ID: b9d4-1a5c ◈ EVENT: DOWNLOAD_REQUEST ◈ DEVICE: iPhone 14 ◈ STATUS: PENDING"];

const PROTECTIONS = [
{ n: "01", t: "Carte de Voyage", d: "Visualisez chaque ouverture, chaque appareil, chaque ville. Graphe interactif en temps réel.", span: "2x1" },
{ n: "02", t: "Empreinte Forensique", d: "Combinaison unique gravée par copie. Chaque fuite reste attribuable à son destinataire d'origine.", span: "2x1" },
{ n: "03", t: "Suivi des Ouvertures", d: "Alerte e-mail et push à chaque consultation. Plages horaires autorisées." },
{ n: "04", t: "Détection de Capture", d: "Détection et journalisation des tentatives de capture (PrintScreen, raccourcis). Toute copie reste identifiable." },
{ n: "05", t: "Code Unique", d: "Code d'autorisation à usage unique généré par le système pour chaque action sensible." },
{ n: "06", t: "Révocation Instantanée", d: "Coupez l'accès à tout instant. Les lecteurs en cours sont éjectés." },
{ n: "07", t: "Expiration", d: "Date fixe, nombre d'ouvertures ou inactivité." },
{ n: "08", t: "Watermark Dynamique", d: "Filigrane personnalisé par destinataire." }];

export default function Landing() {
  return (
    <div className="min-h-screen">
      <PublicNav />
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

function PublicNav() {
  return (
    <nav className="fixed top-0 left-0 right-0 z-50 flex items-center justify-between px-4 md:px-10"
    style={{ height: 64, background: "rgba(247,247,245,0.92)", backdropFilter: "blur(12px)", borderBottom: "1px solid var(--rv-border)" }}>
      <Logo size={22} />
      <div className="flex items-center gap-3">
        <Link to="/login" className="btn-primary"><span>ACCÉDER</span></Link>
        <Link to="/register" className="hidden sm:inline-block font-display text-[11px] uppercase tracking-[0.1em] px-4 py-2" style={{ color: "var(--text-secondary)" }}>
          CRÉER UN ACCÈS
        </Link>
      </div>
    </nav>);

}

function Hero() {
  return (
    <section className="relative pt-20 md:pt-32 pb-10 md:pb-20 px-5 md:px-10" style={{ minHeight: "100vh" }}>
      <HexBackground />
      <div className="relative max-w-7xl mx-auto grid lg:grid-cols-2 gap-8 md:gap-12 items-center">
        <div className="animate-slide-up">

          <h1 className="font-display leading-[1.08] mb-5 md:mb-8" style={{ fontSize: "clamp(1.85rem, 5vw, 4rem)", color: "var(--text-primary)" }}>
            VOTRE FICHIER<br />A VOYAGÉ.<br />
            <span style={{ color: "var(--gold)" }}>NOUS L'AVONS SUIVI.</span>
          </h1>
          <p className="font-body text-[15px] md:text-lg mb-8 md:mb-10" style={{ color: "var(--text-secondary)", maxWidth: 480 }}>
            Revone appose une empreinte numérique invisible sur chaque document que vous partagez. En temps réel, vous savez où il est, sur quel appareil, par quel chemin.
          </p>
          <div className="flex flex-col sm:flex-row gap-3">
            <Link to="/login" className="btn-primary inline-flex items-center justify-center gap-2">
              <span>ACCÉDER À L'ESPACE</span>
              <ArrowRight size={16} style={{ position: "relative", zIndex: 1 }} />
            </Link>
            <a href="#protections" className="btn-secondary text-center">VOIR LES PROTECTIONS</a>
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
    <section className="py-12 md:py-24 px-5 md:px-10" style={{ background: "var(--bg-surface)" }}>
      <div className="max-w-7xl mx-auto grid lg:grid-cols-2 gap-6 md:gap-12 items-start">
        <div>
          <p className="label-tech mb-6">◈ LA RÉALITÉ</p>
          <h2 className="font-display leading-[1.1]" style={{ fontSize: "clamp(1.5rem, 3.2vw, 2.6rem)", color: "var(--text-primary)" }}>
            LE FICHIER EST PARTI.<br /><span style={{ color: "var(--gold)" }}>VOUS NE SAVEZ PLUS OÙ.</span>
          </h2>
          <p className="mt-4 md:mt-6 font-body text-[14px] md:text-base" style={{ color: "var(--text-secondary)", maxWidth: 480 }}>
            Vos NDA, business plans, prototypes, contrats. Une fois envoyés, leur trajet vous échappe. Aucune preuve, aucun retour. Revone change cela.
          </p>
        </div>
        <div className="grid gap-4">
          <IncidentCard n="001" type="Fuite via WhatsApp" file="Business Plan v2.pdf" dest="Inconnu" country="Inconnu" proof="AUCUNE" mode="without" />
          <IncidentCard n="002" type="Consultation tracée" file="NDA Confidentiel.docx" dest="Identifié" country="Abidjan, CI" proof="GÉNÉRÉES" mode="with" />
        </div>
      </div>
    </section>);

}

function IncidentCard({ n, type, file, dest, country, proof, mode }) {
  const isWith = mode === "with";
  return (
    <div className="rv-card overflow-hidden" style={{ borderRadius: 2 }}>
      <div className="p-5">
        <p className="font-display text-[10px] uppercase tracking-[0.15em] mb-3" style={{ color: "var(--text-muted)" }}>┌─ INCIDENT #{n} ─</p>
        <Row label="TYPE" value={type} />
        <Row label="FICHIER" value={file} />
        <Row label="DESTINATAIRE" value={dest} />
        <Row label="LOCALISATION" value={country} />
        <Row label="PREUVES" value={proof} />
      </div>
      <div className="px-5 py-3 font-display text-[11px] uppercase tracking-[0.12em]"
      style={{ background: isWith ? "var(--emerald-bg)" : "var(--crimson-bg)", color: isWith ? "var(--emerald)" : "var(--crimson)", borderTop: "1px solid var(--rv-border)" }}>
        ├─ {isWith ? "AVEC REVONE◈" : "SANS REVONE"} ─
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
        <p className="label-tech mb-3">◈ HUIT VERROUS</p>
        <h2 className="font-display mb-8 md:mb-12" style={{ fontSize: "clamp(1.6rem, 3.2vw, 2.6rem)", color: "var(--text-primary)" }}>PROTECTIONS GRANULAIRES</h2>
        <div className="grid md:grid-cols-4 gap-3 md:gap-4 auto-rows-[120px] md:auto-rows-[180px]">
          {PROTECTIONS.map((p) =>
          <div key={p.n} className={`rv-card p-4 md:p-6 relative overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[var(--shadow-md)]${p.span === "2x1" ? " md:col-span-2" : ""}`}>
            <span className="absolute top-2 left-3 md:top-3 md:left-4 font-display" style={{ fontSize: 40, color: "var(--gold)", opacity: 0.18, lineHeight: 1 }}>{p.n}</span>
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
  { v: "2,4M+", l: "Événements tracés" },
  { v: "99,8%", l: "Précision detect." },
  { v: "< 3s", l: "Temps de réponse" },
  { v: "100%", l: "Copies traçables" }];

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
  { name: "STARTER", classif: "PUBLIC", access: "20 liens/mois", lvl: "NIVEAU 1", cost: "GRATUIT", recommended: false },
  { name: "PRO", classif: "CONFIDENTIEL", access: "Illimité", lvl: "NIVEAU 3 — TOUTES PROTECTIONS", cost: "29 000 FCFA / mois", recommended: true },
  { name: "ENTERPRISE", classif: "TOP SECRET", access: "Illimité + API", lvl: "NIVEAU 5 + SLA", cost: "Sur devis", recommended: false }];

  return (
    <section className="py-12 md:py-24 px-5 md:px-10">
      <div className="max-w-7xl mx-auto">
        <p className="label-tech mb-3">◈ DOSSIERS CLASSIFIÉS</p>
        <h2 className="font-display mb-8 md:mb-12" style={{ fontSize: "clamp(1.6rem, 3.2vw, 2.6rem)", color: "var(--text-primary)" }}>CHOISISSEZ VOTRE NIVEAU</h2>
        <div className="grid md:grid-cols-3 gap-4 md:gap-5">
          {displayPlans.map((p) =>
          <div key={p.name} className="rv-card p-5 md:p-6 relative" style={{ border: p.recommended ? "1px solid var(--border-strong)" : "1px solid var(--rv-border)" }}>
              {p.recommended &&
            <div className="absolute -top-3 left-4 md:left-6 px-3 py-1 font-display text-[10px] uppercase tracking-[0.15em]" style={{ background: "var(--gold)", color: "var(--bg-base)" }}>RECOMMANDÉ</div>
            }
              <div className="font-display text-[14px] mb-1" style={{ color: "var(--text-primary)" }}>▣ DOSSIER : {p.name}</div>
              <div className="label-tech mb-5">CLASSIFICATION : {p.classif}</div>
              <div style={{ borderTop: "1px dashed var(--rv-border)" }} className="my-4" />
              <div className="space-y-2 font-display text-[12px]" style={{ color: "var(--text-primary)" }}>
                <div className="flex justify-between"><span style={{ color: "var(--text-muted)" }}>ACCÈS</span><span>{p.access}</span></div>
                <div className="flex justify-between"><span style={{ color: "var(--text-muted)" }}>PROTECTION</span><span>{p.lvl}</span></div>
                <div className="flex justify-between"><span style={{ color: "var(--text-muted)" }}>COÛT</span><span style={{ color: "var(--gold)" }}>{p.cost}</span></div>
              </div>
              <div style={{ borderTop: "1px dashed var(--rv-border)" }} className="my-4" />
              <Link to="/register" className="btn-secondary w-full inline-flex justify-center items-center gap-2">
                OUVRIR LE DOSSIER <ArrowRight size={14} />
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
  { url: config?.linkedin, label: "LinkedIn" },
  { url: config?.twitter, label: "Twitter / X" },
  { url: config?.instagram, label: "Instagram" },
  { url: config?.facebook, label: "Facebook" },
  { url: config?.youtube, label: "YouTube" }].
  filter((s) => s.url);

  return (
    <footer className="py-8 md:py-12 px-5 md:px-10" style={{ background: "var(--bg-surface)", borderTop: "1px solid var(--rv-border)" }}>
      <div className="max-w-7xl mx-auto grid md:grid-cols-4 gap-6 md:gap-8">
        <div>
          <Logo size={18} />
          <p className="mt-3 font-body text-[13px] italic" style={{ color: "var(--text-secondary)" }}>
            {config?.footer_text || "« Chaque fichier a une mémoire. Revone aussi. »"}
          </p>
          {config && (config.email || config.phone) &&
          <div className="mt-4 space-y-1 font-body text-[12px]" style={{ color: "var(--text-muted)" }}>
              {config.email && <div>{config.email}</div>}
              {config.phone && <div>{config.phone}</div>}
            </div>
          }
        </div>
        <FooterCol title="PRODUIT" items={["Protections", "Secure Viewer", "Scanner Forensique", "Tarifs"]} />
        <FooterCol title="LÉGAL" items={[{ label: "CGU", to: "/cgu" }, { label: "Confidentialité", to: "/privacy" }, "Cookies", "DPO"]} />
        <div>
          <div className="label-tech mb-4">CONTACT</div>
          <ul className="space-y-2 font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>
            {socials.map((s) =>
            <li key={s.label}><a href={s.url} target="_blank" rel="noreferrer" className="hover:text-[var(--text-primary)] transition-colors">{s.label}</a></li>
            )}
            {config?.support_email && <li><a href={`mailto:${config.support_email}`} className="hover:text-[var(--text-primary)] transition-colors">Support</a></li>}
            {config?.sales_email && <li><a href={`mailto:${config.sales_email}`} className="hover:text-[var(--text-primary)] transition-colors">Commercial</a></li>}
          </ul>
        </div>
      </div>
      <div className="max-w-7xl mx-auto mt-8 md:mt-10 pt-4 md:pt-6 font-display text-[10px] uppercase tracking-[0.15em] flex flex-col md:flex-row justify-between gap-2"
      style={{ borderTop: "1px solid var(--rv-border)", color: "var(--text-muted)" }}>
        <span>{config?.copyright_text || "© 2025 REVONE◈ — TOUS DROITS RÉSERVÉS"}</span>
        <span>{config?.footer_description || "◈ STARTUP IVOIRIENNE — CÔTE D'IVOIRE"}</span>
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
          const label = isObj ? item.label : item;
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