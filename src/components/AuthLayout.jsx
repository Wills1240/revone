import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowLeft, Fingerprint, Link2, ScanEye } from "lucide-react";
import Logo from "@/components/revone/Logo";
import { BrandOutline, BrandSymbol } from "@/components/landing/BrandMark";
import { EASE_IOS } from "@/lib/motion";

const POINTS = [
  { icon: Fingerprint, text: "Un filigrane au nom de chaque lecteur" },
  { icon: ScanEye, text: "Tentatives de capture détectées et signalées" },
  { icon: Link2, text: "Un journal chaîné SHA-256, ancré hors du serveur" },
];

// Gabarit des écrans d'authentification : panneau de marque à gauche (grand écran), formulaire à droite.
// `contentKey` : changer sa valeur (ex. formulaire puis code OTP) remplace le contenu par un fondu.
export default function AuthLayout({ icon: Icon, eyebrow, title, subtitle, footer, children, contentKey = "main" }) {
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; }, []);
  const animateChange = mounted.current;

  return (
    <div className="min-h-screen grid lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]" style={{ background: "var(--bg-base)" }}>
      <BrandPanel />

      <main className="flex flex-col min-h-screen px-5 py-5 sm:px-8 md:px-12 md:py-8">
        <div className="flex items-center justify-between gap-4">
          <span className="lg:hidden"><Logo size={20} /></span>
          <Link to="/" className="ml-auto inline-flex items-center gap-1.5 py-2 font-display text-[11px] uppercase tracking-[0.12em] transition-colors hover:text-[var(--text-primary)]" style={{ color: "var(--text-secondary)" }}>
            <ArrowLeft size={14} aria-hidden /> Accueil
          </Link>
        </div>

        <div className="flex-1 flex items-center justify-center py-10 md:py-14">
          <motion.div
            key={contentKey}
            initial={animateChange ? { opacity: 0, x: 14 } : false}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.55, ease: EASE_IOS }}
            className="w-full max-w-[440px]"
          >
            {Icon && (
              <span className="inline-flex items-center justify-center w-12 h-12 mb-6" style={{ background: "var(--gold-subtle)", border: "1px solid var(--border-strong)", borderRadius: 12, color: "var(--gold-dark)" }}>
                <Icon size={21} aria-hidden />
              </span>
            )}
            {eyebrow && <p className="label-tech mb-3" style={{ color: "var(--gold-dark)", fontSize: 11 }}>{eyebrow}</p>}
            <h1 className="font-display leading-[1.15]" style={{ fontSize: "clamp(1.4rem, 4.6vw, 1.85rem)", color: "var(--text-primary)" }}>{title}</h1>
            {subtitle && <p className="mt-3 font-body text-[15px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>{subtitle}</p>}
            <div className="mt-8">{children}</div>
            {footer && (
              <div className="mt-8 pt-6 text-center font-body text-[14px]" style={{ borderTop: "1px solid var(--rv-border)", color: "var(--text-secondary)" }}>
                {footer}
              </div>
            )}
          </motion.div>
        </div>

        <p className="text-center font-body text-[12px]" style={{ color: "var(--text-muted)" }}>
          <Link to="/cgu" className="hover:underline underline-offset-4">Conditions d'utilisation</Link>
          <span aria-hidden="true" className="mx-2">◈</span>
          <Link to="/privacy" className="hover:underline underline-offset-4">Confidentialité</Link>
        </p>
      </main>
    </div>
  );
}

function BrandPanel() {
  return (
    <aside aria-label="REVONE en bref" className="hidden lg:flex sticky top-0 self-start h-screen overflow-hidden flex-col justify-between p-12 xl:p-16"
      style={{ background: "var(--bg-surface)", borderRight: "1px solid var(--rv-border)" }}>
      <div aria-hidden="true" className="absolute inset-0 pointer-events-none" style={{
        backgroundImage: "radial-gradient(var(--rv-border) 1px, transparent 1px)", backgroundSize: "26px 26px",
        maskImage: "radial-gradient(ellipse 75% 65% at 40% 45%, #000 25%, transparent 75%)",
        WebkitMaskImage: "radial-gradient(ellipse 75% 65% at 40% 45%, #000 25%, transparent 75%)",
      }} />
      <div aria-hidden="true" className="absolute inset-0 pointer-events-none" style={{ background: "radial-gradient(50% 45% at 30% 40%, var(--gold-glow), transparent 70%)" }} />
      <BrandOutline className="absolute -left-40 top-1/2 -translate-y-1/2 w-[640px] h-[640px] opacity-60 pointer-events-none" />

      <div className="relative"><Logo size={22} /></div>

      <div className="relative max-w-md">
        <BrandSymbol size={44} />
        <p className="mt-8 label-tech" style={{ color: "var(--gold-dark)", fontSize: 11 }}>◈ Dissuasion, traçabilité, preuve</p>
        <p className="mt-4 font-display leading-[1.2]" style={{ fontSize: "clamp(1.6rem, 2.4vw, 2.2rem)", color: "var(--text-primary)" }}>
          CHAQUE DOCUMENT PARTAGÉ GARDE UNE MÉMOIRE.
        </p>
        <ul className="mt-9 space-y-4">
          {POINTS.map((p) => {
            const Icon = p.icon;
            return (
              <li key={p.text} className="flex items-center gap-3 font-body text-[15px]" style={{ color: "var(--text-secondary)" }}>
                <span className="inline-flex items-center justify-center flex-shrink-0 w-9 h-9" style={{ background: "var(--bg-elevated)", border: "1px solid var(--rv-border)", borderRadius: 9, color: "var(--gold-dark)" }}>
                  <Icon size={16} aria-hidden />
                </span>
                {p.text}
              </li>
            );
          })}
        </ul>
      </div>

      <p className="relative font-body text-[13px] italic" style={{ color: "var(--text-muted)" }}>
        « Chaque fichier a une mémoire. REVONE aussi. »
      </p>
    </aside>
  );
}
