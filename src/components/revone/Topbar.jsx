import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useTheme } from "next-themes";
import Logo from "./Logo";
import NotificationBell from "./NotificationBell";
import { NavTabs } from "./SlideTabs";
import { HeaderPopover, GlideList } from "./HeaderPopover";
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
  const accountRef = useRef(null);
  const dark = resolvedTheme === "dark";
  const close = useCallback(() => setOpen(false), []);

  useEffect(() => { setOpen(false); }, [location.pathname]);
  // Focus sur le premier élément du menu à l'ouverture (Échap et clic extérieur : HeaderPopover)
  useEffect(() => { if (open) window.setTimeout(() => document.getElementById("rv-account-menu")?.querySelector("a,button")?.focus({ preventScroll: true }), 60); }, [open]);

  return (
    <header className="rv-topbar" style={{ height: 58 }}>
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

          <button ref={accountRef} onClick={() => setOpen((v) => !v)} className="rv-press flex items-center gap-2" aria-label="Menu du compte" aria-haspopup="menu" aria-expanded={open} aria-controls={open ? "rv-account-menu" : undefined}>
            <span className="inline-flex items-center justify-center font-display"
              style={{ width: 36, height: 36, borderRadius: 18, background: "var(--bg-elevated)", border: "1px solid var(--rv-border)", fontSize: 13, color: "var(--text-primary)" }}>
              {initials}
            </span>
            <ChevronDown size={14} className="hidden md:block transition-transform duration-300" style={{ color: "var(--text-muted)", transform: open ? "rotate(180deg)" : "none" }} aria-hidden />
          </button>

          {/* Menu du compte : fondu dans l'en-tête, s'agrandit jusqu'à sa taille, pastille glissante au survol */}
          <HeaderPopover open={open} onClose={close} anchorRef={accountRef} id="rv-account-menu" role="menu" label="Menu du compte" width={280}>
            <div className="px-4 py-3.5" style={{ borderBottom: "1px solid var(--border-subtle)" }}>
              <div className="font-body text-[14px] truncate" style={{ color: "var(--text-primary)" }}>{user?.full_name || "Mon compte"}</div>
              <div className="font-body text-[12px] truncate" style={{ color: "var(--text-muted)" }}>{user?.email}</div>
            </div>
            <GlideList className="p-2" activeKey={open ? "open" : "closed"}>
              <Link to="/settings" role="menuitem" data-glide-item className="flex px-3 py-2.5 font-display text-[11px] uppercase tracking-[0.1em]" style={{ color: "var(--text-primary)", borderRadius: 10 }}>
                <span className="rv-glide-shift flex items-center gap-2.5"><Settings size={14} aria-hidden /> CONFIGURATION</span>
              </Link>
              {user?.role === "admin" && (
                <Link to="/admin" role="menuitem" data-glide-item className="flex px-3 py-2.5 font-display text-[11px] uppercase tracking-[0.1em]" style={{ color: "var(--text-primary)", borderRadius: 10 }}>
                  <span className="rv-glide-shift flex items-center gap-2.5"><Shield size={14} aria-hidden /> ADMINISTRATION</span>
                </Link>
              )}
              <button role="menuitem" data-glide-item onClick={() => setTheme(dark ? "light" : "dark")} className="w-full flex px-3 py-2.5 text-left font-display text-[11px] uppercase tracking-[0.1em]" style={{ color: "var(--text-primary)", borderRadius: 10 }}>
                <span className="rv-glide-shift flex items-center gap-2.5">{dark ? <Sun size={14} aria-hidden /> : <Moon size={14} aria-hidden />} {dark ? "THÈME CLAIR" : "THÈME SOMBRE"}</span>
              </button>
              <button role="menuitem" data-glide-item onClick={() => window.dispatchEvent(new CustomEvent("revone:open-palette"))} className="w-full flex px-3 py-2.5 text-left font-display text-[11px] uppercase tracking-[0.1em]" style={{ color: "var(--text-primary)", borderRadius: 10 }}>
                <span className="rv-glide-shift flex items-center gap-2.5"><Search size={14} aria-hidden /> RECHERCHE ET COMMANDES</span>
              </button>
              <div className="my-1.5 mx-2" style={{ borderTop: "1px solid var(--border-subtle)" }} aria-hidden />
              <button role="menuitem" data-glide-item onClick={() => logout(true)} className="w-full flex px-3 py-2.5 text-left font-display text-[11px] uppercase tracking-[0.1em]" style={{ color: "var(--crimson)", borderRadius: 10 }}>
                <span className="rv-glide-shift flex items-center gap-2.5"><LogOut size={14} aria-hidden /> SE DÉCONNECTER</span>
              </button>
            </GlideList>
          </HeaderPopover>
        </div>
      </div>
    </header>
  );
}
