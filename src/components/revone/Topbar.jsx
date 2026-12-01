import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useTheme } from "next-themes";
import Logo from "./Logo";
import NotificationBell from "./NotificationBell";
import { NavTabs } from "./SlideTabs";
import { useAuth } from "@/lib/AuthContext";
import { NAV_ITEMS } from "@/lib/navigation";
import { ChevronDown, Settings, LogOut, Search, Sun, Moon, Shield } from "lucide-react";

function NavBadge({ value, tone, active }) {
  if (!value) return null;
  const crimson = tone === "crimson";
  return (
    <span className={`inline-flex items-center justify-center font-display ${crimson && !active ? "animate-blink" : ""}`} aria-label={crimson ? `${value} incidents non lus` : `${value} demandes en attente`}
      style={{ background: active ? "rgba(20,20,20,0.85)" : crimson ? "var(--crimson)" : "var(--gold)", color: active ? "#F7F7F5" : crimson ? "#fff" : "var(--on-gold)", fontSize: 10, minWidth: 18, height: 18, borderRadius: 9, padding: "0 5px", fontWeight: 600, transition: "background .3s" }}>
      {value > 99 ? "99+" : value}
    </span>
  );
}

// En-tête flottant : même largeur que la zone de contenu, menu en plateau avec pastille or glissante.
export default function Topbar({ initials = "◈", incidents = 0, requests = 0, notifications = 0 }) {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const { user, logout } = useAuth();
  const { resolvedTheme, setTheme } = useTheme();
  const menuRef = useRef(null);
  const dark = resolvedTheme === "dark";

  useEffect(() => { setOpen(false); }, [location.pathname]);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    menuRef.current?.querySelector("a,button")?.focus();
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header className="rv-topbar animate-fade-in-down" style={{ height: 58 }}>
      <div className="h-full pl-4 pr-3 md:pl-5 flex items-center gap-3 md:gap-5">
        <Logo size={20} to="/dashboard" />

        <nav aria-label="Navigation principale" className="hidden md:flex flex-1 min-w-0 justify-center">
          <NavTabs
            items={NAV_ITEMS}
            activePath={location.pathname}
            renderBadge={(item, active) => (item.to === "/alerts" ? <NavBadge value={incidents} tone="crimson" active={active} /> : item.to === "/requests" ? <NavBadge value={requests} active={active} /> : null)}
          />
        </nav>

        <div className="ml-auto md:ml-0 flex items-center gap-1.5 md:gap-2">
          <button type="button" onClick={() => window.dispatchEvent(new CustomEvent("revone:open-palette"))} className="rv-iconbtn rv-press" aria-label="Rechercher (Ctrl + K)" title="Rechercher (Ctrl + K)">
            <Search size={17} />
          </button>
          <button type="button" onClick={() => setTheme(dark ? "light" : "dark")} className="rv-iconbtn rv-press hidden sm:inline-flex" aria-label={dark ? "Passer au thème clair" : "Passer au thème sombre"} title={dark ? "Thème clair" : "Thème sombre"}>
            {dark ? <Sun size={17} /> : <Moon size={17} />}
          </button>
          <NotificationBell unread={notifications} />

          <div className="relative">
            <button onClick={() => setOpen(!open)} className="rv-press flex items-center gap-2" aria-label="Menu du compte" aria-haspopup="menu" aria-expanded={open}>
              <span className="inline-flex items-center justify-center font-display"
                style={{ width: 36, height: 36, borderRadius: 18, background: "var(--bg-elevated)", border: "1px solid var(--rv-border)", fontSize: 13, color: "var(--text-primary)" }}>
                {initials}
              </span>
              <ChevronDown size={14} className="hidden md:block" style={{ color: "var(--text-muted)" }} aria-hidden />
            </button>

            {open && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} aria-hidden />
                <div ref={menuRef} role="menu" className="absolute right-0 top-full mt-3 w-64 z-50 rv-menu">
                  <div className="px-4 py-3" style={{ borderBottom: "1px solid var(--rv-border)" }}>
                    <div className="font-body text-[13px] truncate" style={{ color: "var(--text-primary)" }}>{user?.full_name || "Mon compte"}</div>
                    <div className="font-body text-[12px] truncate" style={{ color: "var(--text-muted)" }}>{user?.email}</div>
                  </div>
                  <Link to="/settings" role="menuitem" className="rv-menuitem flex items-center gap-2 px-4 py-3 font-display text-[11px] uppercase tracking-[0.1em]">
                    <Settings size={14} aria-hidden /> CONFIGURATION
                  </Link>
                  {user?.role === "admin" && (
                    <Link to="/admin" role="menuitem" className="rv-menuitem flex items-center gap-2 px-4 py-3 font-display text-[11px] uppercase tracking-[0.1em]">
                      <Shield size={14} aria-hidden /> ADMINISTRATION
                    </Link>
                  )}
                  <button role="menuitem" onClick={() => setTheme(dark ? "light" : "dark")} className="rv-menuitem w-full sm:hidden flex items-center gap-2 px-4 py-3 text-left font-display text-[11px] uppercase tracking-[0.1em]">
                    {dark ? <Sun size={14} aria-hidden /> : <Moon size={14} aria-hidden />} {dark ? "THÈME CLAIR" : "THÈME SOMBRE"}
                  </button>
                  <div style={{ borderTop: "1px solid var(--rv-border)" }} />
                  <button role="menuitem" onClick={() => logout(true)}
                    className="w-full flex items-center gap-2 px-4 py-3 text-left font-display text-[11px] uppercase tracking-[0.1em] transition-colors hover:bg-[var(--crimson-bg)]"
                    style={{ color: "var(--crimson)" }}>
                    <LogOut size={14} aria-hidden /> SE DÉCONNECTER
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
