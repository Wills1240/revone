import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  Shield, FileText, AlertTriangle, Share2, Settings,
  MoreHorizontal, Clock, Mail, BarChart3, Fingerprint, X,
} from "lucide-react";

const MAIN_NAV = [
  { to: "/dashboard", label: "Contrôle", icon: Shield },
  { to: "/files", label: "Fichiers", icon: FileText },
  { to: "/alerts", label: "Incidents", icon: AlertTriangle },
  { to: "/network", label: "Réseau", icon: Share2 },
  { to: "/settings", label: "Réglages", icon: Settings },
];

const MORE_NAV = [
  { to: "/history", label: "Historique", icon: Clock },
  { to: "/requests", label: "Demandes", icon: Mail },
  { to: "/reports", label: "Rapports", icon: BarChart3 },
  { to: "/forensic", label: "Combinaison", icon: Fingerprint },
];

export default function MobileNav({ incidents = 0, requests = 0 }) {
  const [moreOpen, setMoreOpen] = useState(false);
  const location = useLocation();

  return (
    <>
      {/* Bottom navigation bar — mobile only */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-50 flex items-stretch justify-around"
        style={{
          height: 62,
          background: "rgba(247,247,245,0.97)",
          backdropFilter: "blur(12px)",
          borderTop: "1px solid var(--rv-border)",
          boxShadow: "0 -2px 12px rgba(26,26,26,0.06)",
          paddingBottom: "env(safe-area-inset-bottom, 0px)",
        }}
      >
        {MAIN_NAV.map((item) => {
          const isActive = location.pathname === item.to;
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to}
              className="flex flex-col items-center justify-center gap-1 flex-1 transition-colors relative"
              style={{
                borderTop: isActive ? "2px solid var(--gold)" : "2px solid transparent",
              }}
            >
              <div className="relative">
                <Icon size={20} style={{ color: isActive ? "var(--gold-dark)" : "var(--text-muted)" }} />
                {item.to === "/alerts" && incidents > 0 && (
                  <span
                    className="absolute -top-1.5 -right-2 inline-flex items-center justify-center animate-blink"
                    style={{ background: "var(--crimson)", color: "#fff", fontSize: 8, minWidth: 15, height: 15, borderRadius: 8, padding: "0 4px", fontWeight: 700 }}
                  >
                    {incidents}
                  </span>
                )}
              </div>
              <span
                className="font-display uppercase tracking-[0.04em]"
                style={{ fontSize: 8, color: isActive ? "var(--gold-dark)" : "var(--text-muted)", fontWeight: isActive ? 600 : 400 }}
              >
                {item.label}
              </span>
            </Link>
          );
        })}

        {/* More button */}
        <button
          onClick={() => setMoreOpen(true)}
          className="flex flex-col items-center justify-center gap-1 flex-1 transition-colors relative"
          style={{ borderTop: "2px solid transparent", color: "var(--text-muted)" }}
        >
          <MoreHorizontal size={20} />
          <span className="font-display uppercase tracking-[0.04em]" style={{ fontSize: 8 }}>
            Plus
          </span>
        </button>
      </nav>

      {/* More menu — slide-up sheet */}
      {moreOpen && (
        <>
          <div
            className="fixed inset-0 z-50 animate-fade-in"
            style={{ background: "rgba(0,0,0,0.5)" }}
            onClick={() => setMoreOpen(false)}
          />
          <div
            className="md:hidden fixed bottom-0 left-0 right-0 z-50 animate-slide-up"
            style={{
              background: "var(--bg-elevated)",
              borderTop: "1px solid var(--border-strong)",
              borderRadius: "16px 16px 0 0",
              padding: "20px 16px calc(20px + env(safe-area-inset-bottom, 0px))",
              boxShadow: "0 -8px 32px rgba(26,26,26,0.12)",
            }}
          >
            <div className="flex items-center justify-between mb-4">
              <div className="label-tech" style={{ color: "var(--gold-dark)" }}>
                ◈ NAVIGATION ÉTENDUE
              </div>
              <button onClick={() => setMoreOpen(false)} style={{ color: "var(--text-muted)" }}>
                <X size={18} />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {MORE_NAV.map((item) => {
                const isActive = location.pathname === item.to;
                const Icon = item.icon;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setMoreOpen(false)}
                    className="flex items-center gap-3 p-4 transition-colors"
                    style={{
                      background: isActive ? "var(--gold-subtle)" : "var(--bg-base)",
                      border: `1px solid ${isActive ? "var(--border-strong)" : "var(--rv-border)"}`,
                      borderRadius: 4,
                      color: isActive ? "var(--gold-dark)" : "var(--text-primary)",
                    }}
                  >
                    <Icon size={18} />
                    <span className="font-display text-[11px] uppercase tracking-[0.08em]">{item.label}</span>
                    {item.to === "/requests" && requests > 0 && (
                      <span
                        className="ml-auto inline-flex items-center justify-center font-display"
                        style={{ background: "var(--gold)", color: "var(--bg-base)", fontSize: 9, minWidth: 16, height: 16, borderRadius: 8, padding: "0 4px", fontWeight: 700 }}
                      >
                        {requests}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        </>
      )}
    </>
  );
}