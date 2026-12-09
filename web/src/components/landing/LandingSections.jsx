import { db } from "@/api/client";

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Anchor, ArrowRight, Briefcase, Check, DatabaseBackup, Fingerprint, KeyRound, Landmark, Link2, Lock, MonitorSmartphone,
  Radar, Scale, ShieldCheck, Share2, Upload, Users, X,
} from "lucide-react";
import Reveal, { Section, SectionHeading } from "./Reveal";
import { BrandOutline, BrandSymbol, Diamond } from "./BrandMark";
import { tr } from "@/i18n";

const iconBox = { background: "var(--gold-subtle)", color: "var(--gold-dark)" };

// Le problème et la solution
const WITHOUT = [
  tr("Le fichier circule en copie intégrale, transférable à l'infini."),
  tr("Vous ignorez qui l'a ouvert, où, quand et sur quel appareil."),
  tr("Une capture d'écran ne laisse aucune trace."),
  tr("En cas de fuite, rien ne permet d'en désigner la source."),
];
const WITH = [
  tr("Le document s'ouvre dans un lecteur sécurisé, sans pièce jointe."),
  tr("Chaque consultation est journalisée : date, lieu, appareil."),
  tr("Les tentatives de capture sont détectées, le document est masqué et vous êtes alerté."),
  tr("Le filigrane au nom du lecteur désigne l'origine d'une fuite."),
  tr("Vous révoquez l'accès à tout moment, en un clic."),
];

export function ProblemSolution() {
  return (
    <Section id="probleme" labelledBy="probleme-titre" tone="surface">
      <SectionHeading
        id="probleme-titre"
        eyebrow={tr("Le constat")}
        title={<>{tr("UNE PIÈCE JOINTE")}<br className="hidden sm:block" />{" "}{tr("NE REVIENT JAMAIS.")}</>}
        lead={tr("Contrats, data rooms, dossiers du personnel, comptes avant publication : une fois envoyés par e-mail ou messagerie, vos fichiers se copient, se transfèrent et s'impriment hors de votre vue. Le jour d'une fuite, il ne reste ni trace ni preuve.")}
      />
      <div className="mt-12 md:mt-16 grid gap-5 lg:grid-cols-2">
        <Reveal x={-18} className="rv-card p-6 md:p-8">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-display text-[13px] uppercase tracking-[0.14em]" style={{ color: "var(--crimson)" }}>{tr("Sans REVONE")}</h3>
            <span className="font-display text-[10px] uppercase tracking-[0.12em] px-2 py-1" style={{ color: "var(--crimson)", background: "var(--crimson-bg)", borderRadius: "var(--r-pill)" }}>{tr("Aucune trace")}</span>
          </div>
          <ul className="mt-6 space-y-4">
            {WITHOUT.map((t) => (
              <li key={t} className="flex gap-3 font-body text-[15px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                <span className="mt-0.5 inline-flex items-center justify-center flex-shrink-0 w-6 h-6 rounded-full" style={{ background: "var(--crimson-bg)", color: "var(--crimson)" }}>
                  <X size={13} aria-hidden />
                </span>
                {t}
              </li>
            ))}
          </ul>
        </Reveal>
        <Reveal x={18} delay={0.08} className="rv-card relative overflow-hidden p-6 md:p-8"
          style={{ boxShadow: "var(--shadow-card-hover)" }}>
          <BrandOutline className="absolute -end-16 -bottom-16 w-64 h-64 opacity-60 pointer-events-none" />
          <div className="relative flex items-center justify-between gap-3">
            <h3 className="font-display text-[13px] uppercase tracking-[0.14em]" style={{ color: "var(--gold-dark)" }}>{tr("Avec REVONE")}</h3>
            <span className="font-display text-[10px] uppercase tracking-[0.12em] px-2 py-1" style={{ color: "var(--emerald)", background: "var(--emerald-bg)", borderRadius: "var(--r-pill)" }}>{tr("Tracé et prouvé")}</span>
          </div>
          <ul className="relative mt-6 space-y-4">
            {WITH.map((t) => (
              <li key={t} className="flex gap-3 font-body text-[15px] leading-relaxed" style={{ color: "var(--text-primary)" }}>
                <span className="mt-0.5 inline-flex items-center justify-center flex-shrink-0 w-6 h-6 rounded-full" style={{ background: "var(--emerald-bg)", color: "var(--emerald)" }}>
                  <Check size={13} aria-hidden />
                </span>
                {t}
              </li>
            ))}
          </ul>
        </Reveal>
      </div>
    </Section>
  );
}

// Comment ça marche
const STEPS = [
  {
    n: "01", icon: Upload, title: tr("Importer"),
    text: tr("Déposez un PDF, un document Office ou une image. Le fichier est chiffré dès sa réception, avec une clé qui lui est propre."),
  },
  {
    n: "02", icon: Share2, title: tr("Protéger et partager"),
    text: tr("Choisissez les protections : filigrane nominatif, code d'accès, expiration, zone géographique, impression et téléchargement. Puis envoyez un lien personnel à chaque destinataire."),
  },
  {
    n: "03", icon: Radar, title: tr("Suivre en temps réel"),
    text: tr("Chaque ouverture et chaque action bloquée remontent aussitôt dans votre tableau de bord, avec alerte par e-mail. L'accès se révoque en un clic."),
  },
];

export function HowItWorks() {
  return (
    <Section id="fonctionnement" labelledBy="fonctionnement-titre">
      <SectionHeading
        id="fonctionnement-titre"
        eyebrow={tr("Comment ça marche")}
        title={tr("TROIS ÉTAPES, AUCUN LOGICIEL À INSTALLER.")}
        lead={tr("Vos destinataires ouvrent le document dans leur navigateur. Vous gardez la main du premier envoi à la dernière consultation.")}
      />
      <div className="relative mt-12 md:mt-16">
      <span aria-hidden="true" className="hidden lg:block absolute start-[8%] end-[8%] top-[52px] h-px" style={{ background: "linear-gradient(90deg, transparent, var(--border-strong), transparent)" }} />
      <ol className="relative grid gap-5 lg:grid-cols-3">
        {STEPS.map((s, i) => {
          const Icon = s.icon;
          return (
            <Reveal as="li" key={s.n} x={-16} delay={i * 0.1} className="relative rv-card p-6 md:p-7">
              <div className="flex items-center justify-between">
                <span className="rv-icon-tile rounded-rv-md w-12 h-12" style={iconBox}><Icon size={20} aria-hidden /></span>
                <span aria-hidden="true" className="font-display text-[40px] leading-none" style={{ color: "var(--gold)", opacity: 0.35 }}>{s.n}</span>
              </div>
              <h3 className="mt-6 font-display text-[16px] uppercase" style={{ color: "var(--text-primary)" }}>
                <span className="sr-only">{tr("Étape")}{" "}{i + 1} : </span>{s.title}
              </h3>
              <p className="mt-3 font-body text-[15px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>{s.text}</p>
            </Reveal>
          );
        })}
      </ol>
      </div>
    </Section>
  );
}

// La preuve
const PROOFS = [
  {
    icon: Link2, title: tr("Journal chaîné SHA-256"),
    text: tr("Chaque événement porte l'empreinte du précédent. Modifier ou supprimer une ligne rompt la chaîne : l'altération apparaît à la vérification."),
  },
  {
    icon: Anchor, title: tr("Ancrage externe"),
    text: tr("Une empreinte globale du journal est publiée régulièrement hors du serveur. Même un accès complet à la base ne permet pas de réécrire l'historique sans que la comparaison le révèle."),
  },
  {
    icon: KeyRound, title: tr("Chiffrement AES-256"),
    text: tr("Vos fichiers sont chiffrés au repos en AES-256-GCM, avec une clé distincte pour chaque fichier."),
  },
  {
    icon: MonitorSmartphone, title: tr("Sessions liées à l'appareil"),
    text: tr("Une session de lecture reste attachée à l'appareil qui l'a ouverte. Reprise sur un autre appareil, elle est refusée."),
  },
];

const CHAIN = [
  { seq: "1041", event: "Consultation", hash: "3f9a2c", prev: "91be07" },
  { seq: "1042", event: tr("Capture bloquée"), hash: "b71e04", prev: "3f9a2c" },
  { seq: "1043", event: tr("Accès refusé"), hash: "0c58d9", prev: "b71e04" },
];

export function ProofSection() {
  return (
    <Section id="preuve" labelledBy="preuve-titre" tone="surface">
      <SectionHeading
        id="preuve-titre"
        eyebrow={tr("La preuve")}
        title={tr("UN JOURNAL QUE PERSONNE NE PEUT RÉÉCRIRE.")}
        lead={tr("Savoir qui a ouvert un document ne suffit pas : en cas de litige, il faut pouvoir le démontrer. REVONE conserve des faits datés, attribués et vérifiables.")}
      />
      <div className="mt-12 md:mt-16 grid gap-8 lg:gap-12 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] items-start">
        <ChainVisual />
        <div className="grid gap-4 sm:grid-cols-2">
          {PROOFS.map((p, i) => {
            const Icon = p.icon;
            return (
              <Reveal key={p.title} x={16} delay={i * 0.07} className="rv-card p-6">
                <span className="rv-icon-tile w-11 h-11" style={iconBox}><Icon size={19} aria-hidden /></span>
                <h3 className="mt-5 font-display text-[14px] uppercase" style={{ color: "var(--text-primary)" }}>{p.title}</h3>
                <p className="mt-2.5 font-body text-[14px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>{p.text}</p>
              </Reveal>
            );
          })}
          <Reveal delay={0.3} className="sm:col-span-2 font-body text-[13px] leading-relaxed px-1" style={{ color: "var(--text-muted)" }}>{tr("Ces éléments appuient votre démarche ; leur valeur probante reste appréciée par le juge. REVONE ne remplace pas le conseil d'un avocat.")}</Reveal>
        </div>
      </div>
    </Section>
  );
}

// Illustration du chaînage : chaque bloc reprend l'empreinte du précédent
function ChainVisual() {
  return (
    <div aria-hidden="true" className="relative">
      {CHAIN.map((b, i) => (
        <Reveal key={b.seq} x={-18} delay={i * 0.12}>
          {i > 0 && (
            <div className="flex items-center gap-2 h-9 ps-7">
              <span className="w-px h-full" style={{ background: "var(--border-strong)" }} />
              <Link2 size={12} style={{ color: "var(--gold-dark)" }} />
            </div>
          )}
          <div className="rv-card p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <span className="font-display text-[11px] uppercase tracking-[0.12em]" style={{ color: "var(--text-primary)" }}>{tr("Événement")}{" "}{b.seq}</span>
              <span className="font-display text-[10px] uppercase tracking-[0.1em]" style={{ color: "var(--text-muted)" }}>{b.event}</span>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3 font-display text-[11px]">
              <div>
                <div className="text-[9px] uppercase tracking-[0.14em]" style={{ color: "var(--text-muted)" }}>{tr("Précédent")}</div>
                <div className="mt-1 px-2 py-1 inline-block" style={{ color: i > 0 ? "var(--gold-dark)" : "var(--text-secondary)", background: i > 0 ? "var(--gold-subtle)" : "transparent", borderRadius: "var(--r-xs)" }}>{b.prev}</div>
              </div>
              <div>
                <div className="text-[9px] uppercase tracking-[0.14em]" style={{ color: "var(--text-muted)" }}>{tr("Empreinte")}</div>
                <div className="mt-1 px-2 py-1 inline-block" style={{ color: "var(--gold-dark)", background: "var(--gold-subtle)", borderRadius: "var(--r-xs)" }}>{b.hash}</div>
              </div>
            </div>
          </div>
        </Reveal>
      ))}
      <Reveal x={-18} delay={0.4}>
        <div className="flex items-center gap-2 h-9 ps-7">
          <span className="w-px h-full" style={{ borderLeft: "1px dashed var(--border-strong)" }} />
          <Anchor size={12} style={{ color: "var(--gold-dark)" }} />
        </div>
        <div className="flex items-center gap-4 p-4 sm:p-5" style={{ background: "var(--gold-subtle)", borderRadius: "var(--r-lg)" }}>
          <BrandSymbol size={30} />
          <div className="min-w-0">
            <div className="font-display text-[11px] uppercase tracking-[0.12em]" style={{ color: "var(--text-primary)" }}>{tr("Ancrage externe")}</div>
            <div className="mt-1 font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>{tr("Empreinte globale 7d2e91, publiée hors du serveur")}</div>
          </div>
        </div>
      </Reveal>
    </div>
  );
}

// Cas d'usage
const USES = [
  {
    icon: Scale, title: tr("Juridique"), who: "Cabinets d'avocats, directions juridiques",
    text: tr("Projets de contrats, protocoles transactionnels, pièces sensibles. Vous savez quand chaque partie a ouvert le document, et vous pouvez le démontrer."),
    tags: ["Contrats", "Due diligence", "Contentieux"],
  },
  {
    icon: Landmark, title: tr("Finance"), who: tr("Levées de fonds, banques, conseil"),
    text: tr("Data rooms, mémorandums d'information, états financiers avant publication. Chaque investisseur reçoit une copie à son nom."),
    tags: ["Data room", tr("Levée de fonds"), "Reporting"],
  },
  {
    icon: Users, title: tr("Ressources humaines"), who: "DRH, cabinets de recrutement",
    text: tr("Grilles de rémunération, contrats, dossiers individuels. Une diffusion restreinte, limitée dans le temps et révocable."),
    tags: [tr("Rémunérations"), "Contrats", "Dossiers"],
  },
  {
    icon: Briefcase, title: tr("Direction"), who: tr("Comités de direction, conseils d'administration"),
    text: tr("Plans stratégiques, procès-verbaux, projets de rapprochement. Les documents qui ne doivent pas sortir du cercle restent identifiables."),
    tags: [tr("Stratégie"), "Conseil", "Fusions"],
  },
];

export function UseCases() {
  return (
    <Section id="usages" labelledBy="usages-titre">
      <SectionHeading
        id="usages-titre"
        eyebrow={tr("Cas d'usage")}
        title={tr("POUR LES DOCUMENTS QUI NE DOIVENT PAS CIRCULER.")}
        lead={tr("REVONE s'adresse aux équipes qui partagent chaque jour des informations dont la fuite coûterait cher.")}
      />
      <div className="mt-12 md:mt-16 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {USES.map((u, i) => {
          const Icon = u.icon;
          return (
            <Reveal key={u.title} x={-14} delay={i * 0.08} className="rv-card p-6 flex flex-col">
              <span className="rv-icon-tile w-11 h-11" style={iconBox}><Icon size={19} aria-hidden /></span>
              <h3 className="mt-5 font-display text-[15px] uppercase" style={{ color: "var(--text-primary)" }}>{u.title}</h3>
              <p className="mt-1 font-body text-[12px]" style={{ color: "var(--text-muted)" }}>{u.who}</p>
              <p className="mt-4 font-body text-[14px] leading-relaxed flex-1" style={{ color: "var(--text-secondary)" }}>{u.text}</p>
              <ul className="mt-5 flex flex-wrap gap-1.5" aria-label={tr("Exemples, {p0}", { p0: u.title })}>
                {u.tags.map((t) => (
                  <li key={t} className="px-2 py-1 font-display text-[10px] uppercase tracking-[0.08em]" style={{ color: "var(--text-secondary)", background: "var(--bg-surface)", borderRadius: "var(--r-xs)" }}>{t}</li>
                ))}
              </ul>
            </Reveal>
          );
        })}
      </div>
    </Section>
  );
}

// Sécurité
const MEASURES = [
  { icon: Lock, title: tr("Fichiers chiffrés"), text: tr("Fichiers chiffrés au repos en AES-256-GCM, une clé par fichier ; échanges protégés par HTTPS.") },
  { icon: ShieldCheck, title: tr("Session protégée"), text: tr("Connexion par cookie HttpOnly, inaccessible aux scripts, avec protection contre la falsification de requêtes.") },
  { icon: Fingerprint, title: tr("Double authentification"), text: tr("Application d'authentification et codes de secours. Verrouillage temporaire après plusieurs échecs.") },
  { icon: KeyRound, title: tr("Mots de passe hachés"), text: tr("Jamais conservés en clair : seule une empreinte scrypt salée est stockée.") },
  { icon: DatabaseBackup, title: tr("Sauvegardes chiffrées"), text: tr("Sauvegardes chiffrées et renouvelées sur 14 jours.") },
];

const PILLARS = [
  { title: tr("Dissuasion"), text: tr("Le lecteur voit son nom sur chaque page : il sait que le document est tracé.") },
  { title: tr("Traçabilité"), text: tr("Chaque ouverture et chaque action bloquée sont datées, localisées et attribuées.") },
  { title: tr("Preuve"), text: tr("Un journal chaîné et ancré hors du serveur, à présenter en cas de litige.") },
];

export function SecuritySection() {
  return (
    <Section id="securite" labelledBy="securite-titre" tone="surface">
      <SectionHeading
        id="securite-titre"
        eyebrow={tr("Sécurité")}
        title={tr("CE QUE REVONE FAIT, ET CE QU'IL NE PRÉTEND PAS FAIRE.")}
        lead={tr("La sécurité commence par l'honnêteté sur ses limites. Voici ce que nous mettons en œuvre, et ce que nous vous promettons vraiment.")}
      />
      <div className="mt-12 md:mt-16 grid gap-8 lg:gap-12 lg:grid-cols-2 items-start">
        <ul className="grid gap-3">
          {MEASURES.map((m, i) => {
            const Icon = m.icon;
            return (
              <Reveal as="li" key={m.title} x={-16} delay={i * 0.06} className="rv-card flex gap-4 p-5">
                <span className="rv-icon-tile w-10 h-10" style={iconBox}><Icon size={18} aria-hidden /></span>
                <div>
                  <h3 className="font-display text-[13px] uppercase" style={{ color: "var(--text-primary)" }}>{m.title}</h3>
                  <p className="mt-1.5 font-body text-[14px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>{m.text}</p>
                </div>
              </Reveal>
            );
          })}
        </ul>

        <Reveal x={16} delay={0.1} className="rv-card relative overflow-hidden p-6 md:p-9"
          style={{ boxShadow: "var(--shadow-card-hover)" }}>
          <BrandOutline className="absolute -end-20 -top-20 w-72 h-72 opacity-50 pointer-events-none" />
          <p className="relative label-tech" style={{ color: "var(--gold-dark)", fontSize: 11 }}>{tr("Notre engagement")}</p>
          <h3 className="relative mt-4 font-display leading-[1.2]" style={{ fontSize: "clamp(1.25rem, 2.2vw, 1.6rem)", color: "var(--text-primary)" }}>{tr("DISSUASION, TRAÇABILITÉ, PREUVE.")}</h3>
          <p className="relative mt-5 font-body text-[15px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>{tr("Aucun logiciel ne peut empêcher à coup sûr une capture d'écran : un téléphone pointé sur l'écran suffit. Nous ne vous promettons donc pas l'impossible.")}</p>
          <p className="relative mt-3 font-body text-[15px] leading-relaxed" style={{ color: "var(--text-primary)" }}>{tr("Quand c'est techniquement possible, la tentative est détectée, le document est masqué et vous êtes alerté. Dans tous les cas, le filigrane nominatif identifie la personne à l'origine de la fuite.")}</p>
          <dl className="relative mt-7 grid gap-4">
            {PILLARS.map((p) => (
              <div key={p.title} className="flex gap-3">
                <Diamond size={7} className="mt-[7px]" />
                <div>
                  <dt className="font-display text-[12px] uppercase tracking-[0.1em]" style={{ color: "var(--gold-dark)" }}>{p.title}</dt>
                  <dd className="mt-1 font-body text-[14px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>{p.text}</dd>
                </div>
              </div>
            ))}
          </dl>
        </Reveal>
      </div>
    </Section>
  );
}

// Offres (contenu modifiable depuis l'administration)
const DEFAULT_PLANS = [
  { name: "STARTER", classif: tr("Découverte"), access: tr("20 liens par mois"), lvl: "Protections essentielles", cost: "Gratuit", recommended: false },
  { name: "PRO", classif: "Confidentiel", access: tr("Liens illimités"), lvl: tr("Toutes les protections"), cost: "29 000 FCFA / mois", recommended: true },
  { name: "ENTERPRISE", classif: tr("Stratégique"), access: tr("Illimité, accès API"), lvl: tr("Toutes les protections, engagement de service"), cost: tr("Sur devis"), recommended: false },
];

export function PricingSection() {
  const [plans, setPlans] = useState(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const configs = await db.entities.SiteConfig.list();
        if (alive && configs[0]?.pricing_plans?.length > 0) setPlans(configs[0].pricing_plans);
      } catch { /* offres par défaut */ }
    })();
    return () => { alive = false; };
  }, []);

  const list = plans || DEFAULT_PLANS;

  return (
    <Section id="offres" labelledBy="offres-titre">
      <SectionHeading id="offres-titre" eyebrow={tr("Offres")} title={tr("CHOISISSEZ VOTRE NIVEAU DE PROTECTION.")} align="center" />
      <div className={`mt-12 md:mt-16 grid gap-5 ${list.length >= 3 ? "md:grid-cols-3" : "md:grid-cols-2 max-w-4xl mx-auto"}`}>
        {list.map((p, i) => {
          const quote = /devis/i.test(String(p.cost || ""));
          return (
            <Reveal key={`${p.name}-${i}`} x={-14} delay={i * 0.08} className="rv-card relative flex flex-col p-6 md:p-7"
              style={{ boxShadow: p.recommended ? "var(--shadow-card-hover)" : "var(--shadow-card)" }}>
              {p.recommended && (
                <span className="absolute -top-3 start-6 px-3 py-1 font-display text-[10px] uppercase tracking-[0.14em]" style={{ background: "var(--gold)", color: "var(--on-gold)", borderRadius: "var(--r-pill)" }}>{tr("Recommandé")}</span>
              )}
              <h3 className="font-display text-[18px] uppercase" style={{ color: "var(--text-primary)" }}>{p.name}</h3>
              {p.classif && <p className="mt-1 label-tech">{p.classif}</p>}
              <div className="mt-6 font-display text-[22px]" style={{ color: "var(--gold-dark)" }}>{p.cost}</div>
              <dl className="mt-6 space-y-3 flex-1 font-body text-[14px]" style={{ borderTop: "1px solid var(--separator)", paddingTop: 18 }}>
                <div className="flex justify-between gap-4"><dt style={{ color: "var(--text-muted)" }}>{tr("Accès")}</dt><dd className="text-end" style={{ color: "var(--text-primary)" }}>{p.access}</dd></div>
                <div className="flex justify-between gap-4"><dt style={{ color: "var(--text-muted)" }}>{tr("Protection")}</dt><dd className="text-end" style={{ color: "var(--text-primary)" }}>{p.lvl}</dd></div>
              </dl>
              {quote ? (
                <a href="#contact" className="btn-secondary mt-7 w-full inline-flex justify-center items-center gap-2">{tr("Nous contacter")}{" "}<ArrowRight size={14} aria-hidden />
                </a>
              ) : (
                <Link to="/register" className={`${p.recommended ? "btn-primary" : "btn-secondary"} mt-7 w-full inline-flex justify-center items-center gap-2`}>
                  <span>{tr("Commencer")}</span> <ArrowRight size={14} aria-hidden style={{ position: "relative", zIndex: 1 }} />
                </Link>
              )}
            </Reveal>
          );
        })}
      </div>
    </Section>
  );
}

// Appel à l'action
export function FinalCta() {
  return (
    <section aria-labelledby="cta-titre" className="px-5 md:px-10 py-16 md:py-24" style={{ background: "var(--bg-base)" }}>
      <Reveal className="relative overflow-hidden max-w-5xl mx-auto px-6 py-14 md:px-16 md:py-20 text-center"
        style={{ background: "var(--bg-elevated)", borderRadius: "var(--r-xl)", boxShadow: "var(--shadow-lg)" }}>
        <div aria-hidden="true" className="absolute inset-0 pointer-events-none" style={{ background: "radial-gradient(60% 70% at 50% 0%, var(--gold-glow), transparent 70%)" }} />
        <BrandOutline className="absolute start-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[560px] h-[560px] opacity-40 pointer-events-none" />
        <div className="relative">
          <BrandSymbol size={44} className="mx-auto" />
          <h2 id="cta-titre" className="mt-6 font-display leading-[1.15]" style={{ fontSize: "clamp(1.45rem, 3.2vw, 2.4rem)", color: "var(--text-primary)" }}>{tr("VOTRE PROCHAIN DOCUMENT MÉRITE UNE MÉMOIRE.")}</h2>
          <p className="mt-5 mx-auto max-w-xl font-body text-[15px] md:text-[17px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>{tr("Créez votre compte en une étape, protégez un premier fichier et suivez sa consultation en direct. Vos données restent les vôtres : export et suppression en libre-service.")}</p>
          <div className="mt-9 flex flex-col sm:flex-row gap-3 justify-center">
            <Link to="/register" className="btn-primary inline-flex items-center justify-center gap-2">
              <span>{tr("Créer un compte")}</span>
              <ArrowRight size={15} aria-hidden style={{ position: "relative", zIndex: 1 }} />
            </Link>
            <a href="#contact" className="btn-secondary inline-flex items-center justify-center">{tr("Demander une démonstration")}</a>
          </div>
        </div>
      </Reveal>
    </section>
  );
}
