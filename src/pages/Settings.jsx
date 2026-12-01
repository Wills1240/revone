import { db } from '@/api/client';

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/AuthContext";

import { LogOut, User, Shield } from "lucide-react";
import { Link } from "react-router-dom";
import SecurityPanel from "@/components/SecurityPanel";

const SECTIONS = [
  { key: "profile", label: "PROFIL", icon: User },
  { key: "security", label: "SÉCURITÉ", icon: Shield },
];

export default function Settings() {
  const { user } = useAuth();
  const [activeSection, setActiveSection] = useState("profile");
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      if (!user) return;
      const profiles = await db.entities.Profile.filter({ created_by_id: user.id });
      if (profiles.length > 0) setProfile(profiles[0]);
      setLoading(false);
    })();
  }, [user]);

  function signOut() {
    db.auth.logout("/");
  }

  return (
    <div className="space-y-4 md:space-y-6">
      <div>
        <p className="label-tech mb-2">◈ PARAMÈTRES DU COMPTE</p>
        <h1 className="font-display text-[22px] md:text-[28px]" style={{ color: "var(--text-primary)" }}>CONFIGURATION</h1>
      </div>

      {/* Mobile: segmented tab bar | Desktop: vertical sidebar */}
      <div className="grid lg:grid-cols-[220px_1fr] gap-4 lg:gap-8">
        {/* Mobile tabs */}
        <div className="lg:hidden flex gap-1">
          {SECTIONS.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => setActiveSection(key)}
              className="flex-1 flex items-center justify-center gap-2 font-display text-[11px] uppercase tracking-[0.08em] px-4 py-3 transition-colors"
              style={{
                background: activeSection === key ? "var(--gold)" : "var(--bg-input)",
                color: activeSection === key ? "var(--bg-base)" : "var(--text-muted)",
                borderRadius: 3,
              }}
            >
              <Icon size={14} /> {label}
            </button>
          ))}
        </div>

        {/* Desktop sidebar */}
        <aside className="hidden lg:block">
          <div className="flex flex-col gap-1">
            {SECTIONS.map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                onClick={() => setActiveSection(key)}
                className="flex items-center gap-2.5 text-left font-display text-[11px] uppercase tracking-[0.1em] px-4 py-3 transition-colors w-full"
                style={{
                  background: activeSection === key ? "var(--gold-subtle)" : "var(--bg-input)",
                  color: activeSection === key ? "var(--text-primary)" : "var(--text-muted)",
                  borderLeft: `3px solid ${activeSection === key ? "var(--gold)" : "transparent"}`,
                  borderRadius: 3,
                }}
              >
                <Icon size={14} /> {label}
              </button>
            ))}
          </div>
        </aside>

        {/* Contenu */}
        <div className="rv-card p-5 md:p-8">
          {activeSection === "profile" && (
            <>
              <div className="label-tech mb-2">◈ IDENTITÉ</div>
              <h2 className="font-display text-[18px] md:text-[24px] mb-4 md:mb-6" style={{ color: "var(--text-primary)" }}>PROFIL</h2>

              {loading ? (
                <div className="font-display text-[11px] uppercase tracking-[0.15em] animate-blink" style={{ color: "var(--text-muted)" }}>◈ CHARGEMENT...</div>
              ) : (
                <div className="space-y-3 md:space-y-4">
                  <Row label="PRÉNOM" value={profile?.first_name ?? user?.full_name?.split(" ")[0] ?? "—"} />
                  <Row label="NOM" value={profile?.last_name ?? user?.full_name?.split(" ").slice(1).join(" ") ?? "—"} />
                  <Row label="E-MAIL" value={user?.email ?? "—"} />
                  <Row label="ENTREPRISE" value={profile?.company ?? "—"} />
                  <Row label="RÔLE" value={profile?.role ?? "—"} />
                  <Row label="SECTEUR" value={profile?.sector ?? "—"} />
                  <Row label="PAYS" value={profile?.country ?? "—"} />
                  <Row label="PLAN" value={(profile?.plan ?? "STARTER").toUpperCase()} />
                </div>
              )}

              <div className="mt-8 pt-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4" style={{ borderTop: "1px solid var(--rv-border)" }}>
                <div className="font-body text-[12px]" style={{ color: "var(--text-muted)" }}>
                  Membre depuis le {user?.created_date ? new Date(user.created_date).toLocaleDateString("fr-FR") : "—"}
                </div>
                <div className="flex items-center gap-3 w-full sm:w-auto">
                  {user?.role === "admin" && (
                    <Link to="/admin" className="btn-secondary inline-flex items-center gap-2 flex-1 sm:flex-none justify-center">
                      <Shield size={14} /> ADMIN
                    </Link>
                  )}
                  <button className="btn-danger inline-flex items-center gap-2 flex-1 sm:flex-none justify-center" onClick={signOut}>
                    <LogOut size={14} /> DÉCONNEXION
                  </button>
                </div>
              </div>
            </>
          )}

          {activeSection === "security" && (
            <>
              <div className="label-tech mb-2">◈ SÉCURITÉ DU COMPTE</div>
              <h2 className="font-display text-[18px] md:text-[24px] mb-4 md:mb-6" style={{ color: "var(--text-primary)" }}>SÉCURITÉ</h2>
              <SecurityPanel />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function Row({ label, value }) {
  return (
    <div>
      <div className="label-tech mb-1">{label}</div>
      <div className="font-body text-[14px] px-3 py-3 md:py-2.5" style={{ background: "var(--bg-input)", border: "1px solid var(--rv-border)", borderRadius: 3, color: "var(--text-primary)" }}>
        {value}
      </div>
    </div>
  );
}