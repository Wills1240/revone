import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight } from "lucide-react";

import { EASE_IOS } from "@/lib/motion";
import ContactSection from "@/components/landing/ContactSection";
import HeroDemo from "@/components/landing/HeroDemo";
import Reveal from "@/components/landing/Reveal";
import { BrandOutline, Diamond } from "@/components/landing/BrandMark";
import { LandingFooter, PublicNav } from "@/components/landing/LandingChrome";
import {
  FinalCta, HowItWorks, PricingSection, ProblemSolution, ProofSection, SecuritySection, UseCases,
} from "@/components/landing/LandingSections";
import { tr } from "@/i18n";

// Page d'accueil publique. Message de marque : dissuasion, traçabilité, preuve.
// Aucune affirmation d'impossibilité de capture : détection, masquage et alerte quand c'est possible, filigrane identifiant.
// Mouvement : fondus et légers glissements horizontaux uniquement (la transition de page est gérée ailleurs).
export default function Landing() {
  return (
    <div className="min-h-screen" style={{ background: "var(--bg-base)" }}>
      <a href="#contenu" className="rv-skip-link">{tr("Aller au contenu")}</a>
      <PublicNav />
      <main id="contenu" tabIndex={-1} className="outline-none">
        <Hero />
        <ProblemSolution />
        <HowItWorks />
        <ProofSection />
        <UseCases />
        <SecuritySection />
        <PricingSection />
        <FinalCta />
        <Reveal><ContactSection /></Reveal>
      </main>
      <LandingFooter />
    </div>
  );
}

const PILLARS = ["Dissuasion", tr("Traçabilité"), "Preuve"];

function Hero() {
  const reduce = useReducedMotion();
  // Entrée du héros : fondu en cascade, sans déplacement vertical
  const fade = (delay) => (reduce ? {} : {
    initial: { opacity: 0 },
    animate: { opacity: 1 },
    transition: { duration: 0.9, ease: EASE_IOS, delay },
  });

  return (
    <section id="demonstration" aria-labelledby="hero-titre" className="relative overflow-hidden scroll-mt-16 px-5 md:px-10 pt-12 pb-16 md:pt-20 md:pb-24 lg:pt-24 lg:pb-28">
      <HeroBackdrop />
      <div className="relative max-w-7xl mx-auto grid gap-12 lg:gap-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center">
        <div>
          <motion.p {...fade(0.05)} className="label-tech mb-5 md:mb-7" style={{ color: "var(--gold-dark)", fontSize: 11 }}>{tr("Protection et traçabilité documentaire")}</motion.p>
          <motion.h1
            {...fade(0.12)}
            id="hero-titre"
            className="font-display leading-[1.08] text-[clamp(1.7rem,7vw,3rem)] lg:text-[clamp(2.2rem,3.35vw,3.55rem)]"
            style={{ color: "var(--text-primary)" }}
          >
            <span className="block">{tr("VOTRE FICHIER")}</span>
            <span className="block">{tr("A VOYAGÉ.")}</span>
            <span className="block" style={{ color: "var(--gold-dark)" }}>{tr("NOUS L'AVONS SUIVI.")}</span>
          </motion.h1>
          <motion.p {...fade(0.22)} className="mt-6 md:mt-8 font-body text-[16px] md:text-[18px] leading-relaxed max-w-xl" style={{ color: "var(--text-secondary)" }}>{tr("REVONE ouvre vos documents sensibles dans un lecteur sécurisé. Un filigrane au nom de chaque lecteur, les tentatives de capture détectées et signalées, chaque consultation inscrite dans un journal infalsifiable.")}</motion.p>

          <motion.ul {...fade(0.3)} className="mt-7 flex flex-wrap gap-2" aria-label={tr("Nos trois engagements")}>
            {PILLARS.map((p) => (
              <li key={p} className="inline-flex items-center gap-2 px-3 py-1.5 font-display text-[11px] uppercase tracking-[0.12em]"
                style={{ color: "var(--text-primary)", background: "var(--bg-elevated)", borderRadius: "var(--r-pill)" }}>
                <Diamond size={6} />{p}
              </li>
            ))}
          </motion.ul>

          <motion.div {...fade(0.38)} className="mt-9 flex flex-col sm:flex-row gap-3">
            <Link to="/register" className="btn-primary inline-flex items-center justify-center gap-2">
              <span>{tr("Créer un compte")}</span>
              <ArrowRight size={15} aria-hidden style={{ position: "relative", zIndex: 1 }} />
            </Link>
            <a href="#fonctionnement" className="btn-secondary inline-flex items-center justify-center">{tr("Comment ça marche")}</a>
          </motion.div>
          <motion.p {...fade(0.46)} className="mt-5 font-body text-[13px]" style={{ color: "var(--text-muted)" }}>{tr("Déjà inscrit ?")}{" "}<Link to="/login" className="underline underline-offset-4" style={{ color: "var(--gold-dark)" }}>{tr("Se connecter")}</Link>
          </motion.p>
        </div>

        <motion.div {...fade(0.2)}>
          <HeroDemo />
        </motion.div>
      </div>
    </section>
  );
}

// Fond du héros : trame de points, halo doré et grand symbole filaire (variables de thème uniquement)
function HeroBackdrop() {
  return (
    <div aria-hidden="true" className="absolute inset-0 pointer-events-none">
      <div className="absolute inset-0" style={{
        backgroundImage: "radial-gradient(var(--rv-border) 1px, transparent 1px)",
        backgroundSize: "26px 26px",
        maskImage: "radial-gradient(ellipse 80% 70% at 60% 40%, #000 30%, transparent 75%)",
        WebkitMaskImage: "radial-gradient(ellipse 80% 70% at 60% 40%, #000 30%, transparent 75%)",
      }} />
      <div className="absolute inset-0" style={{ background: "radial-gradient(45% 55% at 78% 38%, var(--gold-glow), transparent 70%)" }} />
      <BrandOutline className="absolute -end-40 top-10 w-[720px] h-[720px] opacity-50 hidden md:block" />
    </div>
  );
}
