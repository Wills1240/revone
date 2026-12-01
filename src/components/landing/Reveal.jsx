import { motion, useReducedMotion } from "framer-motion";
import { EASE_IOS } from "@/lib/motion";

// Apparition au défilement : fondu, avec au plus un léger glissement horizontal (jamais de montée verticale).
// Avec « réduire les animations », le contenu est affiché directement.
export default function Reveal({ as = "div", delay = 0, x = 0, duration = 0.9, className, style, children, ...rest }) {
  const reduce = useReducedMotion();
  if (reduce) {
    const Tag = as;
    return <Tag className={className} style={style} {...rest}>{children}</Tag>;
  }
  const Comp = motion[as];
  return (
    <Comp
      className={className}
      style={style}
      initial={{ opacity: 0, x }}
      whileInView={{ opacity: 1, x: 0 }}
      viewport={{ once: true, margin: "0px 0px -12% 0px" }}
      transition={{ duration, ease: EASE_IOS, delay }}
      {...rest}
    >
      {children}
    </Comp>
  );
}

// En-tête de section : surtitre, titre (h2) et chapeau
export function SectionHeading({ id, eyebrow, title, lead, align = "left", className = "" }) {
  const centered = align === "center";
  return (
    <Reveal className={`${centered ? "mx-auto text-center" : ""} max-w-3xl ${className}`}>
      <p className="label-tech mb-4" style={{ color: "var(--gold-dark)", fontSize: 11 }}>◈ {eyebrow}</p>
      <h2 id={id} className="font-display leading-[1.12]" style={{ fontSize: "clamp(1.55rem, 3.4vw, 2.6rem)", color: "var(--text-primary)" }}>
        {title}
      </h2>
      {lead && (
        <p className={`mt-5 font-body text-[15px] md:text-[17px] leading-relaxed ${centered ? "mx-auto" : ""}`} style={{ color: "var(--text-secondary)", maxWidth: 640 }}>
          {lead}
        </p>
      )}
    </Reveal>
  );
}

// Conteneur de section commun : marges latérales de 20 px sur mobile, largeur maximale sur grand écran
export function Section({ id, labelledBy, tone = "base", className = "", children }) {
  const bg = tone === "surface" ? "var(--bg-surface)" : "var(--bg-base)";
  return (
    <section id={id} aria-labelledby={labelledBy} className={`scroll-mt-16 px-5 md:px-10 py-16 md:py-24 lg:py-28 ${className}`} style={{ background: bg }}>
      <div className="max-w-7xl mx-auto">{children}</div>
    </section>
  );
}
