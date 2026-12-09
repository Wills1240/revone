import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowLeft } from "lucide-react";
import Logo from "@/components/revone/Logo";
import { EASE_IOS } from "@/lib/motion";
import { tr } from "@/i18n";

// Gabarit des écrans d'accès : sobre, une seule colonne centrée, aucun décor.
// `contentKey` : changer sa valeur (ex. formulaire puis code OTP) remplace le contenu par un fondu.
export default function AuthLayout({ icon: Icon, title, subtitle, footer, children, contentKey = "main" }) {
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; }, []);
  const animateChange = mounted.current;

  return (
    <div className="rv-site rv-auth min-h-screen flex flex-col">
      <header className="site-wrap flex items-center justify-between gap-4 h-16 md:h-20">
        <Logo size={18} />
        <Link to="/" className="site-nav-link inline-flex items-center gap-1.5 py-2">
          <ArrowLeft size={15} aria-hidden />{" "}{tr("Retour au site")}</Link>
      </header>

      <main className="flex-1 flex items-start md:items-center justify-center px-5 pt-10 pb-14 md:pt-10 md:pb-20">
        <motion.div
          key={contentKey}
          initial={animateChange ? { opacity: 0, x: 14 } : false}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.55, ease: EASE_IOS }}
          className="w-full max-w-[400px]"
        >
          {Icon && (
            <span className="rv-icon-tile w-11 h-11 mb-6" style={{ background: "var(--gold-subtle)", color: "var(--gold-dark)" }}>
              <Icon size={19} aria-hidden />
            </span>
          )}
          <h1 className="auth-title">{title}</h1>
          {subtitle && <p className="mt-3 text-[15px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>{subtitle}</p>}
          <div className="mt-9">{children}</div>
          {footer && (
            <div className="mt-9 pt-6 text-center text-[14px]" style={{ borderTop: "1px solid var(--separator)", color: "var(--text-secondary)" }}>
              {footer}
            </div>
          )}
        </motion.div>
      </main>

      <footer className="site-wrap pb-6 md:pb-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[13px]" style={{ color: "var(--text-muted)" }}>
        <span>{tr("REVONE")}{" "}{new Date().getFullYear()}</span>
        <Link to="/cgu" className="transition-colors hover:text-[var(--text-primary)]">{tr("Conditions d'utilisation")}</Link>
        <Link to="/privacy" className="transition-colors hover:text-[var(--text-primary)]">{tr("Confidentialité")}</Link>
      </footer>
    </div>
  );
}
