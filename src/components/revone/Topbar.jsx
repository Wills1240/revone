import { db } from '@/api/client';

import { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import Logo from "./Logo";
import NotificationBell from "./NotificationBell";

import { ChevronDown, Settings, LogOut } from "lucide-react";

const NAV = [
  { to: "/dashboard", label: "SALLE DE CONTRÔLE" },
  { to: "/files", label: "FICHIERS TRACÉS" },
  { to: "/history", label: "HISTORIQUE" },
  { to: "/requests", label: "DEMANDES" },
  { to: "/alerts", label: "INCIDENTS" },
  { to: "/reports", label: "RAPPORTS" },
  { to: "/forensic", label: "COMBINAISON" },
  { to: "/network", label: "RÉSEAU" },
];

export default function Topbar({ initials = "◈", incidents = 0, requests = 0, notifications = 0 }) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  async function handleSignOut() {
    db.auth.logout("/");
  }

  return (
    <header
      className="fixed top-0 left-0 right-0 z-50 animate-fade-in-down"
      style={{
        height: 56,
        background: "rgba(247, 247, 245, 0.95)",
        backdropFilter: "blur(12px)",
        borderBottom: "1px solid var(--rv-border)",
        boxShadow: "0 1px 0 rgba(26,26,26,0.06)",
      }}
    >
      <div className="h-full px-4 md:px-6 flex items-center gap-4 md:gap-8">
        <Logo size={20} to="/dashboard" />

        <nav className="hidden md:flex items-center gap-6 flex-1">
          {NAV.map((item) => {
            const isActive = location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                className="text-[12px] uppercase tracking-[0.08em] font-body transition-colors relative py-1"
                style={{
                  color: isActive ? "var(--text-primary)" : "var(--text-secondary)",
                  fontWeight: isActive ? 600 : 400,
                  borderBottom: isActive ? "2px solid var(--gold)" : "none",
                }}
              >
                {item.label}
                {item.to === "/alerts" && incidents > 0 && (
                  <span className="ml-2 inline-flex items-center justify-center font-display animate-blink"
                    style={{ background: "var(--crimson)", color: "#fff", fontSize: 10, minWidth: 18, height: 18, borderRadius: 9, padding: "0 5px" }}>
                    {incidents}
                  </span>
                )}
                {item.to === "/requests" && requests > 0 && (
                  <span className="ml-2 inline-flex items-center justify-center font-display"
                    style={{ background: "var(--gold)", color: "var(--bg-base)", fontSize: 10, minWidth: 18, height: 18, borderRadius: 9, padding: "0 5px", fontWeight: 600 }}>
                    {requests}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex items-center gap-3 md:gap-4">
          <NotificationBell unread={notifications} />
          <Link to="/settings" className="hidden md:inline-block opacity-70 hover:opacity-100 transition-opacity" aria-label="Configuration">
            <Settings size={18} style={{ color: "var(--text-secondary)" }} />
          </Link>

          <div className="relative">
            <button onClick={() => setOpen(!open)} className="flex items-center gap-2" aria-label="Menu utilisateur">
              <span className="inline-flex items-center justify-center font-display"
                style={{ width: 36, height: 36, borderRadius: 18, background: "var(--bg-elevated)", border: "1px solid var(--rv-border)", fontSize: 13, color: "var(--text-primary)" }}>
                {initials}
              </span>
              <ChevronDown size={14} className="hidden md:block" style={{ color: "var(--text-muted)" }} />
            </button>

            {open && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
                <div className="absolute right-0 top-full mt-2 w-56 z-50 animate-fade-in"
                  style={{ background: "var(--bg-elevated)", border: "1px solid var(--rv-border)", borderRadius: 4, boxShadow: "var(--shadow-md)" }}>
                  <Link to="/settings" onClick={() => setOpen(false)}
                    className="flex items-center gap-2 px-4 py-3 font-display text-[11px] uppercase tracking-[0.1em] transition-colors hover:bg-[var(--bg-hover)]"
                    style={{ color: "var(--text-primary)" }}>
                    <Settings size={14} /> RÉGLAGES
                  </Link>
                  <div style={{ borderTop: "1px solid var(--rv-border)" }} />
                  <button onClick={handleSignOut}
                    className="w-full flex items-center gap-2 px-4 py-3 text-left font-display text-[11px] uppercase tracking-[0.1em] transition-colors hover:bg-[var(--crimson-bg)]"
                    style={{ color: "var(--crimson)" }}>
                    <LogOut size={14} /> SE DÉCONNECTER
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