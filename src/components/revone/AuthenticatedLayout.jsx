import { db } from '@/api/client';

import { useEffect, useMemo } from "react";
import { useOutlet, useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/lib/AuthContext";
import Topbar from "./Topbar";
import StatusBar from "./StatusBar";
import MobileNav from "./MobileNav";
import CommandPalette from "./CommandPalette";
import ErrorBoundary from "./ErrorBoundary";
import RouteSlide from "./RouteSlide";
import { PageSkeleton } from "./PageState";
import { useCollaboratorFiles } from "@/hooks/useCollaboratorFiles";
import { useSwipeTabs } from "@/hooks/useSwipeTabs";
import { startRealtime, stopRealtime, onRealtime } from "@/lib/realtime";
import { PAGE_ORDER, SWIPE_ORDER } from "@/lib/navigation";
import { UserPlus } from "lucide-react";

const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.toISOString(); };

// Compteurs de la barre de navigation : comptés dans la base et rafraîchis en temps réel (aucun sondage).
function useCounters(enabled) {
  return useQuery({
    queryKey: ["layout-counters"],
    enabled,
    meta: { entities: ["Alert", "AccessRequest", "TrackingEvent"] },
    staleTime: 30_000,
    refetchInterval: (q) => (q.state.error ? 60_000 : false),
    queryFn: async () => {
      const [incidents, notifications, requests, eventsToday] = await Promise.all([
        db.entities.Alert.count({ is_read: false, category: "incident" }),
        db.entities.Alert.count({ is_read: false, category: "notification" }),
        db.entities.AccessRequest.count({ status: "pending" }),
        db.entities.TrackingEvent.count({ created_date: { $gte: startOfToday() } }),
      ]);
      return { incidents, notifications, requests, eventsToday };
    },
  });
}

export default function AuthenticatedLayout() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const outlet = useOutlet(); // contenu de la page courante, conservé pendant sa sortie
  const { pendingInvites } = useCollaboratorFiles();
  const { data: counters } = useCounters(!!user);
  const { data: profile } = useQuery({
    queryKey: ["my-profile", user?.id],
    enabled: !!user,
    staleTime: 300_000,
    queryFn: async () => (await db.entities.Profile.filter({ created_by_id: user.id }))[0] || null,
  });
  useSwipeTabs(SWIPE_ORDER);

  const initials = useMemo(() => {
    const name = user?.full_name || user?.email || "";
    const parts = name.split(" ").filter(Boolean);
    return (parts.length >= 2 ? `${parts[0][0]}${parts[1][0]}` : (parts[0]?.[0] || "◈")).toUpperCase();
  }, [user]);

  // Flux temps réel : ouvert pendant toute la durée de la session
  useEffect(() => {
    if (!user) return undefined;
    startRealtime();
    return () => stopRealtime();
  }, [user]);

  // Alertes instantanées : incidents de sécurité et nouvelles demandes (sauf si l'utilisateur les a désactivées)
  useEffect(() => {
    if (!user) return undefined;
    return onRealtime((d) => {
      if (d.entity !== "Alert" || d.op !== "create") return;
      if (d.category === "incident" && profile?.notify_incidents !== false) {
        toast.error(d.title || "Incident de sécurité", { description: "Une tentative a été bloquée et journalisée.", action: { label: "Voir", onClick: () => navigate("/alerts") } });
      } else if (d.type === "access_request") {
        toast(d.title || "Nouvelle demande d'accès", { action: { label: "Traiter", onClick: () => navigate("/requests") } });
      }
      window.dispatchEvent(new CustomEvent("revone:alerts-changed"));
    });
  }, [user, profile, navigate]);

  const c = counters || { incidents: 0, notifications: 0, requests: 0, eventsToday: 0 };

  return (
    <div className="min-h-screen" style={{ background: "var(--bg-base)" }}>
      <a href="#contenu" className="rv-skip-link">Aller au contenu</a>
      {/* En-tête et barre d'état : exactement la largeur de la zone de contenu */}
      <div className="fixed top-0 left-0 right-0 z-50 pointer-events-none">
        <div className="rv-shell pt-2 md:pt-3">
          <div className="pointer-events-auto">
            <Topbar initials={initials} incidents={c.incidents} requests={c.requests} notifications={c.notifications} />
            <div className="hidden md:block">
              <StatusBar eventsToday={c.eventsToday} incidents={c.incidents} />
            </div>
          </div>
        </div>
      </div>

      {pendingInvites.length > 0 && (
        <aside aria-label="Invitations de collaboration" className="fixed top-[76px] md:top-[118px] right-4 md:right-10 z-40 rv-card p-4 max-w-[calc(100vw-32px)] md:max-w-sm animate-fade-in-down" style={{ background: "var(--bg-elevated)", border: "1px solid var(--gold)" }}>
          <div className="flex items-start gap-3">
            <div className="flex items-center justify-center flex-shrink-0" style={{ width: 32, height: 32, background: "var(--gold-subtle)", borderRadius: 16, color: "var(--gold-dark)" }}>
              <UserPlus size={16} aria-hidden />
            </div>
            <div className="flex-1 min-w-0">
              <div className="label-tech" style={{ color: "var(--gold-dark)" }}>◈ INVITATION{pendingInvites.length > 1 ? "S" : ""} DE COLLABORATION</div>
              <p className="font-body text-[12px] mt-1" style={{ color: "var(--text-secondary)" }}>
                {pendingInvites.length} invitation{pendingInvites.length > 1 ? "s" : ""} en attente pour collaborer sur des documents.
              </p>
              <div className="mt-2 space-y-1">
                {pendingInvites.slice(0, 2).map((inv) => (
                  <button key={inv.id} onClick={() => navigate(`/invite/${inv.invitation_token}`)}
                    className="block w-full text-left font-body text-[12px] truncate hover:underline" style={{ color: "var(--gold-dark)" }}>
                    {inv.file_display_name}
                  </button>
                ))}
                {pendingInvites.length > 2 && (
                  <div className="font-body text-[11px]" style={{ color: "var(--text-muted)" }}>et {pendingInvites.length - 2} autre{pendingInvites.length - 2 > 1 ? "s" : ""}</div>
                )}
              </div>
            </div>
          </div>
        </aside>
      )}

      <main id="contenu" tabIndex={-1} className="rv-shell pt-[84px] md:pt-[128px] pb-[92px] md:pb-12 outline-none">
        <ErrorBoundary resetKey={location.pathname}>
          <RouteSlide routeKey={location.pathname} content={outlet} order={PAGE_ORDER} fallback={<PageSkeleton />} />
        </ErrorBoundary>
      </main>
      <MobileNav incidents={c.incidents} requests={c.requests} />
      <CommandPalette />
    </div>
  );
}
