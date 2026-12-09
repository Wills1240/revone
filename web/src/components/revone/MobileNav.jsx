import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { MoreHorizontal, X } from "lucide-react";
import { MOBILE_TABS, MOBILE_MORE } from "@/lib/navigation";
import { TAB_SPRING, EASE_IOS } from "@/lib/motion";
import { tr } from "@/i18n";

function Badge({ value, tone = "gold" }) {
  if (!value) return null;
  return (
    <span className={`inline-flex items-center justify-center font-display ${tone === "crimson" ? "animate-blink" : ""}`}
      style={{ background: tone === "crimson" ? "var(--crimson)" : "var(--gold)", color: tone === "crimson" ? "#fff" : "var(--on-gold)", fontSize: 9, minWidth: 16, height: 16, borderRadius: 8, padding: "0 4px", fontWeight: 700 }}>
      {value > 99 ? "99+" : value}
    </span>
  );
}

// Barre d'onglets mobile : l'indicateur or glisse d'un onglet à l'autre, l'icône active rebondit.
export default function MobileNav({ incidents = 0, requests = 0 }) {
  const [moreOpen, setMoreOpen] = useState(false);
  const location = useLocation();
  const inMore = MOBILE_MORE.some((i) => i.to === location.pathname);
  useEffect(() => { setMoreOpen(false); }, [location.pathname]);

  return (
    <>
      <nav
        aria-label={tr("Navigation mobile")}
        className="md:hidden fixed bottom-0 start-0 end-0 z-50 flex items-stretch justify-around"
        style={{
          height: "calc(62px + env(safe-area-inset-bottom, 0px))", background: "var(--bg-translucent)", backdropFilter: "blur(14px)", WebkitBackdropFilter: "blur(14px)",
          borderTop: "1px solid var(--separator)", boxShadow: "0 -2px 12px rgba(0,0,0,0.05)", paddingBottom: "env(safe-area-inset-bottom, 0px)",
        }}
      >
        {MOBILE_TABS.map((item) => {
          const isActive = location.pathname === item.to;
          const Icon = item.icon;
          return (
            <Link key={item.to} to={item.to} aria-current={isActive ? "page" : undefined} aria-label={item.short}
              className="rv-press flex flex-col items-center justify-center gap-1 flex-1 relative">
              {isActive && <motion.span layoutId="rv-mnav-bar" className="absolute top-0 start-1/2 -translate-x-1/2 h-[2px] w-9" style={{ background: "var(--gold)", borderRadius: "var(--r-pill)" }} transition={TAB_SPRING} aria-hidden />}
              <motion.div className="relative" animate={{ scale: isActive ? 1.12 : 1, y: isActive ? -1 : 0 }} transition={TAB_SPRING}>
                <Icon size={20} style={{ color: isActive ? "var(--gold-dark)" : "var(--text-muted)" }} aria-hidden />
                <span className="absolute -top-1.5 -end-2.5">
                  {item.to === "/alerts" && <Badge value={incidents} tone="crimson" />}
                </span>
              </motion.div>
              <span className="font-display uppercase tracking-[0.04em]" style={{ fontSize: 8.5, color: isActive ? "var(--gold-dark)" : "var(--text-muted)", fontWeight: isActive ? 600 : 400 }}>
                {item.short}
              </span>
            </Link>
          );
        })}
        <button onClick={() => setMoreOpen(true)} aria-label={tr("Plus de pages")} aria-expanded={moreOpen}
          className="rv-press flex flex-col items-center justify-center gap-1 flex-1 relative" style={{ color: inMore ? "var(--gold-dark)" : "var(--text-muted)" }}>
          {inMore && <motion.span layoutId="rv-mnav-bar" className="absolute top-0 start-1/2 -translate-x-1/2 h-[2px] w-9" style={{ background: "var(--gold)", borderRadius: "var(--r-pill)" }} transition={TAB_SPRING} aria-hidden />}
          <span className="relative">
            <MoreHorizontal size={20} aria-hidden />
            <span className="absolute -top-1.5 -end-2.5"><Badge value={requests} /></span>
          </span>
          <span className="font-display uppercase tracking-[0.04em]" style={{ fontSize: 8.5 }}>{tr("Plus")}</span>
        </button>
      </nav>

      <AnimatePresence>
        {moreOpen && (
          <>
            <motion.div key="more-backdrop" className="fixed inset-0 z-50 rv-backdrop md:hidden" onClick={() => setMoreOpen(false)}
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }} aria-hidden />
            <motion.div key="more-sheet" role="dialog" aria-modal="true" aria-label={tr("Navigation étendue")}
              className="md:hidden fixed bottom-0 start-0 end-0 z-50"
              initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ duration: 0.5, ease: EASE_IOS }}
              drag="y" dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.6 }}
              onDragEnd={(_, info) => { if (info.offset.y > 80 || info.velocity.y > 500) setMoreOpen(false); }}
              style={{ background: "var(--bg-elevated)", borderRadius: "var(--r-xl) var(--r-xl) 0 0", padding: "10px 16px calc(20px + env(safe-area-inset-bottom, 0px))", boxShadow: "0 -8px 32px rgba(0,0,0,0.14)" }}>
              <div className="mx-auto mb-3 h-1 w-10 rounded-full" style={{ background: "var(--rv-border)" }} aria-hidden />
              <div className="flex items-center justify-between mb-4">
                <div className="label-tech" style={{ color: "var(--gold-dark)" }}>{tr("NAVIGATION ÉTENDUE")}</div>
                <button onClick={() => setMoreOpen(false)} style={{ color: "var(--text-muted)" }} aria-label={tr("Fermer")}><X size={18} /></button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {MOBILE_MORE.map((item, i) => {
                  const isActive = location.pathname === item.to;
                  const Icon = item.icon;
                  return (
                    <motion.div key={item.to} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.06 + i * 0.035, duration: 0.4, ease: EASE_IOS }}>
                      <Link to={item.to} className="rv-press flex items-center gap-3 p-4"
                        style={{ background: isActive ? "var(--gold-subtle)" : "var(--bg-base)", boxShadow: isActive ? "inset 0 0 0 1.5px var(--gold)" : "none", borderRadius: "var(--r-md)", color: isActive ? "var(--gold-dark)" : "var(--text-primary)" }}>
                        <Icon size={18} aria-hidden />
                        <span className="font-display text-[11px] uppercase tracking-[0.08em]">{item.short}</span>
                        {item.to === "/requests" && <span className="ms-auto"><Badge value={requests} /></span>}
                      </Link>
                    </motion.div>
                  );
                })}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
