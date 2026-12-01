import { db } from '@/api/client';

import { useEffect, useRef, useState } from "react";
import { Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import Topbar from "./Topbar";
import StatusBar from "./StatusBar";

import { useCollaboratorFiles } from "@/hooks/useCollaboratorFiles";
import { UserPlus, X } from "lucide-react";
import { isIncident, isNotification } from "@/lib/alertTypes";
import MobileNav from "./MobileNav";

export default function AuthenticatedLayout() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [initials, setInitials] = useState("◈");
  const [incidents, setIncidents] = useState(0);
  const [notifications, setNotifications] = useState(0);
  const [pendingReq, setPendingReq] = useState(0);
  const [eventsToday, setEventsToday] = useState(0);
  const { me, collaboratedFileIds, collaboratedLinkIds, pendingInvites } = useCollaboratorFiles();
  const meRef = useRef(me);
  const collaboratedFileIdsRef = useRef(collaboratedFileIds);
  const collaboratedLinkIdsRef = useRef(collaboratedLinkIds);
  useEffect(() => { meRef.current = me; collaboratedFileIdsRef.current = collaboratedFileIds; collaboratedLinkIdsRef.current = collaboratedLinkIds; }, [me, collaboratedFileIds, collaboratedLinkIds]);

  useEffect(() => {
    if (!user) return;

    const name = user.full_name || user.email || "";
    const parts = name.split(" ").filter(Boolean);
    const inits = parts.length >= 2 ? `${parts[0][0]}${parts[1][0]}` : (parts[0]?.[0] || user.email?.[0] || "◈");
    setInitials(inits.toUpperCase());

    async function loadCounters() {
      try {
        const results = await Promise.allSettled([
          db.entities.Alert.filter({ is_read: false }),
          db.entities.AccessRequest.filter({ status: "pending" }),
          db.entities.TrackingEvent.list("-created_date", 200),
        ]);
        const alerts = results[0].status === 'fulfilled' ? results[0].value : [];
        const requests = results[1].status === 'fulfilled' ? results[1].value : [];
        const events = results[2].status === 'fulfilled' ? results[2].value : [];

        // Filter to only show items for owned or collaborated files
        const userId = meRef.current?.id || user.id;
        const collabFileSet = new Set(collaboratedFileIdsRef.current);
        const collabLinkSet = new Set(collaboratedLinkIdsRef.current);
        const visibleAlerts = alerts.filter((a) =>
          a.owner_id === userId || (a.file_id && collabFileSet.has(a.file_id))
        );
        // Incidents (sécurité) et notifications (vie du compte) sont comptés séparément
        setNotifications(visibleAlerts.filter(isNotification).length);
        const visibleRequests = requests.filter((r) =>
          r.owner_id === userId || collabLinkSet.has(r.link_id)
        );

        setIncidents(visibleAlerts.filter(isIncident).length);
        setPendingReq(visibleRequests.length);
        const today = new Date().toISOString().slice(0, 10);
        setEventsToday(events.filter(e => e.created_date?.slice(0, 10) === today).length);
      } catch (err) {
        console.error('Counters load error:', err);
      }
    }

    loadCounters();
    const interval = setInterval(loadCounters, 20000);
    window.addEventListener("revone:alerts-changed", loadCounters); // lecture / suppression depuis la cloche ou les pages
    return () => { clearInterval(interval); window.removeEventListener("revone:alerts-changed", loadCounters); };
  }, [user]);

  return (
    <div className="min-h-screen" style={{ background: "var(--bg-base)" }}>
      <Topbar initials={initials} incidents={incidents} requests={pendingReq} notifications={notifications} />
      <div className="hidden md:block">
        <StatusBar eventsToday={eventsToday} incidents={incidents} />
      </div>

      {/* Pending collaboration invitations banner */}
      {pendingInvites.length > 0 && (
        <div className="fixed top-[62px] md:top-[82px] right-4 md:right-6 z-40 rv-card p-4 max-w-[calc(100vw-32px)] md:max-w-sm animate-fade-in-down" style={{ background: "var(--bg-elevated)", border: "1px solid var(--gold)" }}>
          <div className="flex items-start gap-3">
            <div className="flex items-center justify-center flex-shrink-0" style={{ width: 32, height: 32, background: "var(--gold-subtle)", borderRadius: 16, color: "var(--gold-dark)" }}>
              <UserPlus size={16} />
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
                    → {inv.file_display_name}
                  </button>
                ))}
                {pendingInvites.length > 2 && (
                  <div className="font-body text-[11px]" style={{ color: "var(--text-muted)" }}>+ {pendingInvites.length - 2} autre{pendingInvites.length - 2 > 1 ? "s" : ""}</div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <main
        className="px-4 md:px-10 max-w-[1600px] mx-auto pt-[80px] md:pt-[106px] pb-[84px] md:pb-12"
      >
        <Outlet />
      </main>
      <MobileNav incidents={incidents} requests={pendingReq} />
    </div>
  );
}