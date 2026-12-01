import { db } from "@/api/client";

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Menu, X } from "lucide-react";
import Logo from "@/components/revone/Logo";
import { EASE_IOS } from "@/lib/motion";

export const NAV_LINKS = [
  { href: "#fonctionnement", label: "Fonctionnement" },
  { href: "#preuve", label: "Preuve" },
  { href: "#usages", label: "Usages" },
  { href: "#securite", label: "Sécurité" },
  { href: "#contact", label: "Contact" },
];

// ─── Barre de navigation ─────────────────────────────────────────────────────
export function PublicNav() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header className="sticky top-0 z-50" style={{ background: "var(--bg-translucent)", backdropFilter: "blur(16px) saturate(1.2)", WebkitBackdropFilter: "blur(16px) saturate(1.2)", borderBottom: "1px solid var(--rv-border)" }}>
      <nav aria-label="Navigation principale" className="max-w-7xl mx-auto h-16 px-5 md:px-10 flex items-center justify-between gap-4">
        <Logo size={20} />

        <ul className="hidden lg:flex items-center gap-7">
          {NAV_LINKS.map((l) => (
            <li key={l.href}>
              <a href={l.href} className="font-display text-[11px] uppercase tracking-[0.12em] transition-colors hover:text-[var(--text-primary)]" style={{ color: "var(--text-secondary)" }}>
                {l.label}
              </a>
            </li>
          ))}
        </ul>

        <div className="flex items-center gap-2 sm:gap-3">
          <Link to="/login" className="hidden sm:inline-flex px-3 py-2 font-display text-[11px] uppercase tracking-[0.12em] transition-colors hover:text-[var(--text-primary)]" style={{ color: "var(--text-secondary)" }}>
            Connexion
          </Link>
          <Link to="/register" className="btn-primary inline-flex items-center gap-2 px-4 py-2.5 text-[12px]">
            <span><span className="sm:hidden">S'inscrire</span><span className="hidden sm:inline">Créer un compte</span></span>
          </Link>
          <button
            type="button"
            className="lg:hidden rv-iconbtn"
            aria-label={open ? "Fermer le menu" : "Ouvrir le menu"}
            aria-expanded={open}
            aria-controls="menu-public"
            onClick={() => setOpen((o) => !o)}
          >
            {open ? <X size={18} aria-hidden /> : <Menu size={18} aria-hidden />}
          </button>
        </div>
      </nav>

      <AnimatePresence>
        {open && (
          <motion.div
            id="menu-public"
            key="menu"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25, ease: EASE_IOS }}
            className="lg:hidden absolute inset-x-0 top-full px-5 pb-5 pt-2"
            style={{ background: "var(--bg-elevated)", borderBottom: "1px solid var(--rv-border)", boxShadow: "var(--shadow-lg)" }}
          >
            <ul className="divide-y" style={{ borderColor: "var(--rv-border)" }}>
              {NAV_LINKS.map((l) => (
                <li key={l.href}>
                  <a href={l.href} onClick={() => setOpen(false)} className="flex items-center justify-between py-3.5 font-display text-[12px] uppercase tracking-[0.12em]" style={{ color: "var(--text-primary)" }}>
                    {l.label}
                    <ArrowRight size={14} aria-hidden style={{ color: "var(--gold-dark)" }} />
                  </a>
                </li>
              ))}
            </ul>
            <Link to="/login" className="btn-secondary mt-4 w-full inline-flex justify-center">Se connecter</Link>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}

// ─── Pied de page ────────────────────────────────────────────────────────────
export function LandingFooter() {
  const [config, setConfig] = useState(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const configs = await db.entities.SiteConfig.list();
        if (alive && configs.length > 0) setConfig(configs[0]);
      } catch { /* configuration facultative : valeurs par défaut */ }
    })();
    return () => { alive = false; };
  }, []);

  const socials = [
    { url: config?.linkedin, label: "LinkedIn" },
    { url: config?.twitter, label: "X (Twitter)" },
    { url: config?.instagram, label: "Instagram" },
    { url: config?.facebook, label: "Facebook" },
    { url: config?.youtube, label: "YouTube" },
  ].filter((s) => s.url);

  const year = new Date().getFullYear();
  const linkCls = "transition-colors hover:text-[var(--text-primary)]";

  return (
    <footer className="px-5 md:px-10 pt-14 pb-8 md:pt-16" style={{ background: "var(--bg-surface)", borderTop: "1px solid var(--rv-border)" }}>
      <div className="max-w-7xl mx-auto grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <Logo size={20} />
          <p className="mt-4 font-body text-[14px] leading-relaxed max-w-xs" style={{ color: "var(--text-secondary)" }}>
            {config?.footer_text || "« Chaque fichier a une mémoire. REVONE aussi. »"}
          </p>
          {(config?.email || config?.phone) && (
            <div className="mt-4 space-y-1 font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>
              {config.email && <div><a href={`mailto:${config.email}`} className={linkCls}>{config.email}</a></div>}
              {config.phone && <div><a href={`tel:${config.phone}`} className={linkCls}>{config.phone}</a></div>}
            </div>
          )}
        </div>

        <FooterCol title="Produit">
          <li><a href="#demonstration" className={linkCls}>Démonstration</a></li>
          <li><a href="#fonctionnement" className={linkCls}>Fonctionnement</a></li>
          <li><a href="#preuve" className={linkCls}>Preuve et intégrité</a></li>
          <li><a href="#securite" className={linkCls}>Sécurité</a></li>
        </FooterCol>

        <FooterCol title="Légal">
          <li><Link to="/cgu" className={linkCls}>Conditions d'utilisation</Link></li>
          <li><Link to="/privacy" className={linkCls}>Confidentialité</Link></li>
          <li><Link to="/privacy#cookies" className={linkCls}>Cookies</Link></li>
          <li><Link to="/privacy#droits" className={linkCls}>Vos droits</Link></li>
        </FooterCol>

        <FooterCol title="Contact">
          <li><a href="#contact" className={linkCls}>Nous écrire</a></li>
          {config?.support_email && <li><a href={`mailto:${config.support_email}`} className={linkCls}>Support</a></li>}
          {config?.sales_email && <li><a href={`mailto:${config.sales_email}`} className={linkCls}>Commercial</a></li>}
          {socials.map((s) => (
            <li key={s.label}><a href={s.url} target="_blank" rel="noopener noreferrer" className={linkCls}>{s.label}</a></li>
          ))}
        </FooterCol>
      </div>

      <div className="max-w-7xl mx-auto mt-12 pt-6 flex flex-col md:flex-row justify-between gap-2 font-display text-[10px] uppercase tracking-[0.15em]"
        style={{ borderTop: "1px solid var(--rv-border)", color: "var(--text-muted)" }}>
        <span>{config?.copyright_text || `© ${year} REVONE◈. Tous droits réservés.`}</span>
        <span>{config?.footer_description || "◈ Startup ivoirienne, Côte d'Ivoire"}</span>
      </div>
    </footer>
  );
}

function FooterCol({ title, children }) {
  return (
    <div>
      <h2 className="label-tech mb-4" style={{ fontSize: 11 }}>{title}</h2>
      <ul className="space-y-2.5 font-body text-[14px]" style={{ color: "var(--text-secondary)" }}>{children}</ul>
    </div>
  );
}
