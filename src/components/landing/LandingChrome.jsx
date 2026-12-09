import { db } from "@/api/client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Lock, Menu, Plus, X } from "lucide-react";
import Logo from "@/components/revone/Logo";
import { EASE_IOS } from "@/lib/motion";
import { GLIDE_CURVE, currentGlide, useActiveSection, useGlideAnchors } from "@/lib/glideScroll";
import { tr } from "@/i18n";
import LanguageSwitcher from "@/components/revone/LanguageSwitcher";

export const NAV_LINKS = [
  { href: "#fonctionnement", label: tr("Fonctionnement") },
  { href: "#preuve", label: tr("Preuve") },
  { href: "#usages", label: tr("Usages") },
  { href: "#securite", label: tr("Sécurité") },
  { href: "#offres", label: tr("Offres") },
  { href: "#contact", label: tr("Contact") },
];

// Barre de navigation
export function PublicNav({ links = NAV_LINKS }) {
  const [open, setOpen] = useState(false);
  const active = useActiveSection(links.map((l) => l.href.slice(1)));
  useGlideAnchors();

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header className="rv-site sticky top-0 z-50" style={{ background: "var(--bg-translucent)", backdropFilter: "blur(16px) saturate(1.2)", WebkitBackdropFilter: "blur(16px) saturate(1.2)", borderBottom: "1px solid var(--separator)" }}>
      <nav aria-label={tr("Navigation principale")} className="px-5 md:px-10">
       <div className="max-w-7xl mx-auto h-16 flex items-center justify-between gap-4">
        <Logo size={20} />

        <NavLinks active={active} links={links} />

        <div className="flex items-center gap-2 sm:gap-3">
          <Link to="/login" className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 site-nav-link">{tr("Connexion")}{" "}<Lock size={14} aria-hidden />
          </Link>
          <Link to="/register" className="site-btn site-btn--ink site-btn--sm" style={{ gap: 6 }}>
            <span className="sm:hidden">{tr("S'inscrire")}</span><span className="hidden sm:inline">{tr("Créer un compte")}</span>
            <Plus size={15} aria-hidden />
          </Link>
          <LanguageSwitcher className="rv-lang--nav hidden sm:block" id="language-nav" />
          <button
            type="button"
            className="lg:hidden rv-iconbtn"
            aria-label={open ? tr("Fermer le menu") : tr("Ouvrir le menu")}
            aria-expanded={open}
            aria-controls="menu-public"
            onClick={() => setOpen((o) => !o)}
          >
            {open ? <X size={18} aria-hidden /> : <Menu size={18} aria-hidden />}
          </button>
        </div>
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
            style={{ background: "var(--bg-popover)", boxShadow: "var(--shadow-float)" }}
          >
            <ul className="divide-y divide-[var(--separator)]">
              {links.map((l) => (
                <li key={l.href}>
                  <a href={l.href} onClick={() => setOpen(false)} aria-current={active === l.href.slice(1) ? "location" : undefined}
                    className="flex items-center justify-between py-4 text-[17px] transition-colors"
                    style={{ color: active === l.href.slice(1) ? "var(--gold-dark)" : "var(--text-primary)", letterSpacing: "-0.01em" }}>
                    {l.label}
                    <ArrowRight size={14} aria-hidden style={{ color: "var(--gold-dark)" }} />
                  </a>
                </li>
              ))}
            </ul>
            <Link to="/login" className="site-btn site-btn--quiet mt-5 w-full">{tr("Se connecter")}{" "}<Lock size={15} aria-hidden /></Link>
            <LanguageSwitcher className="rv-lang--menu sm:hidden mt-3" id="language-menu" />
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}

// Liens du menu avec une pastille qui glisse vers la section affichée (même courbe que les onglets)
export function NavLinks({ active, links = NAV_LINKS }) {
  const listRef = useRef(null);
  const pillRef = useRef(null);
  const shown = useRef(false);
  const activeRef = useRef(active);

  const place = useCallback((instant) => {
    const list = listRef.current; const pill = pillRef.current;
    if (!list || !pill) return;
    const id = activeRef.current;
    const link = id && list.querySelector(`a[href="#${id}"]`);
    if (!link || !link.offsetWidth) { pill.style.opacity = "0"; shown.current = false; return; }
    const jump = instant || !shown.current; // première apparition : la pastille se pose sans glisser
    const glide = currentGlide();
    // Pendant un glissement de page, la pastille glisse sur la même durée et la même courbe
    const ms = glide && glide.id === id ? glide.duration : 560;
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    pill.style.transition = still ? "none" : jump
      ? "opacity 0.3s ease"
      : `transform ${ms}ms ${GLIDE_CURVE}, width ${ms}ms ${GLIDE_CURVE}, opacity 0.3s ease`;
    pill.style.width = link.offsetWidth + "px";
    pill.style.transform = `translate3d(${link.offsetLeft}px, 0, 0)`;
    pill.style.opacity = "1";
    shown.current = true;
  }, []);

  useLayoutEffect(() => { activeRef.current = active; place(false); }, [active, place]);

  // Largeur du menu modifiée (polices chargées, taille d'affichage, passage en grand écran) : repositionner sans glisser
  useEffect(() => {
    const list = listRef.current;
    if (!list) return undefined;
    let first = true;
    const ro = new ResizeObserver(() => { if (first) { first = false; return; } place(true); });
    ro.observe(list);
    document.fonts?.ready.then(() => place(true));
    return () => ro.disconnect();
  }, [place]);

  return (
    <div ref={listRef} className="site-nav-list hidden lg:block">
      <span ref={pillRef} aria-hidden="true" className="site-nav-pill" />
      <ul className="flex items-center">
      {links.map((l) => {
        const on = active === l.href.slice(1);
        return (
          <li key={l.href}>
            <a href={l.href} aria-current={on ? "location" : undefined} className={`site-nav-link site-nav-item${on ? " is-active" : ""}`}>{l.label}</a>
          </li>
        );
      })}
      </ul>
    </div>
  );
}

// Pied de page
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
    { url: config?.linkedin, label: tr("LinkedIn") },
    { url: config?.twitter, label: tr("X (Twitter)") },
    { url: config?.instagram, label: tr("Instagram") },
    { url: config?.facebook, label: tr("Facebook") },
    { url: config?.youtube, label: tr("YouTube") },
  ].filter((s) => s.url);

  const year = new Date().getFullYear();
  const linkCls = "transition-colors hover:text-[var(--text-primary)]";

  return (
    <footer className="px-5 md:px-10 pt-16 pb-10 md:pt-20" style={{ background: "var(--bg-base)", borderTop: "1px solid var(--separator)" }}>
      <div className="max-w-7xl mx-auto grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <Logo size={20} />
          <p className="mt-4 font-body text-[14px] leading-relaxed max-w-xs" style={{ color: "var(--text-secondary)" }}>
            {config?.footer_text || tr("« Chaque fichier a une mémoire. REVONE aussi. »")}
          </p>
          {(config?.email || config?.phone) && (
            <div className="mt-4 space-y-1 font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>
              {config.email && <div><a href={`mailto:${config.email}`} className={linkCls}>{config.email}</a></div>}
              {config.phone && <div><a href={`tel:${config.phone}`} className={linkCls}>{config.phone}</a></div>}
            </div>
          )}
        </div>

        <FooterCol title={tr("Produit")}>
          <li><a href="#demonstration" className={linkCls}>{tr("Démonstration")}</a></li>
          <li><a href="#fonctionnement" className={linkCls}>{tr("Fonctionnement")}</a></li>
          <li><a href="#offres" className={linkCls}>{tr("Offres")}</a></li>
          <li><a href="#preuve" className={linkCls}>{tr("Preuve et intégrité")}</a></li>
          <li><a href="#securite" className={linkCls}>{tr("Sécurité")}</a></li>
        </FooterCol>

        <FooterCol title={tr("Légal")}>
          <li><Link to="/cgu" className={linkCls}>{tr("Conditions d'utilisation")}</Link></li>
          <li><Link to="/privacy" className={linkCls}>{tr("Confidentialité")}</Link></li>
          <li><Link to="/privacy#cookies" className={linkCls}>{tr("Cookies")}</Link></li>
          <li><Link to="/privacy#droits" className={linkCls}>{tr("Vos droits")}</Link></li>
        </FooterCol>

        <FooterCol title={tr("Contact")}>
          <li><a href="#contact" className={linkCls}>{tr("Nous écrire")}</a></li>
          {config?.support_email && <li><a href={`mailto:${config.support_email}`} className={linkCls}>{tr("Support")}</a></li>}
          {config?.sales_email && <li><a href={`mailto:${config.sales_email}`} className={linkCls}>{tr("Commercial")}</a></li>}
          {socials.map((s) => (
            <li key={s.label}><a href={s.url} target="_blank" rel="noopener noreferrer" className={linkCls}>{s.label}</a></li>
          ))}
        </FooterCol>
      </div>

      <div className="max-w-7xl mx-auto mt-14">
       <div className="pt-6 flex flex-col md:flex-row justify-between gap-2 text-[13px]"
        style={{ borderTop: "1px solid var(--separator)", color: "var(--text-muted)" }}>
        <span>{config?.copyright_text || tr("© {p0} REVONE. Tous droits réservés.", { p0: year })}</span>
        <span>{config?.footer_description || tr("Startup ivoirienne, Côte d'Ivoire")}</span>
       </div>
      </div>
    </footer>
  );
}

function FooterCol({ title, children }) {
  return (
    <div>
      <h2 className="mb-4 text-[14px] font-medium" style={{ color: "var(--text-primary)" }}>{title}</h2>
      <ul className="space-y-3 text-[14px]" style={{ color: "var(--text-secondary)" }}>{children}</ul>
    </div>
  );
}
