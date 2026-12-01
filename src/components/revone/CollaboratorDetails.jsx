import { useState } from "react";
import {
  X, Users, Mail, Shield, Check, Clock, KeyRound, User,
  ChevronRight, ChevronLeft, CheckCircle2, XCircle,
} from "lucide-react";

export default function CollaboratorDetails({ file, collaborators, onClose }) {
  const [selectedCollab, setSelectedCollab] = useState(null);

  const fileCollaborators = collaborators.filter((c) => c.file_id === file.id);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 animate-fade-in">
      <div className="absolute inset-0" style={{ background: "rgba(0,0,0,0.5)" }} onClick={onClose} />
      <div className="relative rv-card w-full max-w-md flex flex-col" style={{ background: "var(--bg-elevated)", maxHeight: "90vh" }}>
        {/* Header */}
        <div className="px-4 md:px-6 py-4 flex items-center justify-between flex-shrink-0" style={{ borderBottom: "1px solid var(--rv-border)" }}>
          <div className="min-w-0">
            <div className="label-tech" style={{ color: "var(--gold-dark)" }}>◈ ASSOCIÉS DU DOCUMENT</div>
            <h2 className="font-display text-[15px] md:text-[16px] mt-1 truncate" style={{ color: "var(--text-primary)" }}>
              {selectedCollab
                ? [selectedCollab.collaborator_first_name, selectedCollab.collaborator_last_name].filter(Boolean).join(" ").trim() || selectedCollab.collaborator_email
                : file.display_name}
            </h2>
          </div>
          <button onClick={onClose} className="flex-shrink-0 ml-2" style={{ color: "var(--text-muted)" }}><X size={18} /></button>
        </div>

        {/* Content */}
        <div className="overflow-y-auto flex-1 p-4 md:p-6">
          {selectedCollab ? (
            <CollaboratorCard collab={selectedCollab} onBack={() => setSelectedCollab(null)} />
          ) : fileCollaborators.length === 0 ? (
            <div className="text-center py-8">
              <Users size={32} style={{ color: "var(--text-muted)", margin: "0 auto 12px" }} />
              <p className="font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>Aucun associé pour ce document.</p>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="label-tech mb-3" style={{ color: "var(--text-muted)" }}>
                {fileCollaborators.length} ASSOCIÉ{fileCollaborators.length > 1 ? "S" : ""} — CLIQUEZ POUR VOIR
              </div>
              {fileCollaborators.map((c) => {
                const fullName = [c.collaborator_first_name, c.collaborator_last_name].filter(Boolean).join(" ").trim();
                const initials = c.collaborator_first_name ? c.collaborator_first_name[0].toUpperCase() : "?";
                return (
                  <button
                    key={c.id}
                    onClick={() => setSelectedCollab(c)}
                    className="w-full flex items-center gap-3 p-3 text-left transition-colors hover:bg-[var(--bg-hover)]"
                    style={{ background: "var(--bg-card)", border: "1px solid var(--rv-border)", borderRadius: 4 }}
                  >
                    <div className="flex items-center justify-center flex-shrink-0 font-display text-[14px]"
                      style={{ width: 36, height: 36, background: "var(--gold-subtle)", border: "1px solid var(--rv-border)", borderRadius: 18, color: "var(--gold-dark)" }}>
                      {initials}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-body text-[13px] truncate" style={{ color: "var(--text-primary)" }}>
                        {fullName || c.collaborator_email}
                      </div>
                      <div className="font-body text-[11px] truncate" style={{ color: "var(--text-muted)" }}>{c.collaborator_email}</div>
                    </div>
                    <StatusBadge status={c.status} />
                    <ChevronRight size={16} style={{ color: "var(--text-muted)", flexShrink: 0 }} />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function StatusBadge({ status }) {
  const map = {
    accepted: { icon: <CheckCircle2 size={11} />, label: "ACCEPTÉ", bg: "var(--emerald-bg)", color: "var(--emerald)" },
    pending: { icon: <Clock size={11} />, label: "EN ATTENTE", bg: "var(--gold-subtle)", color: "var(--gold-dark)" },
    rejected: { icon: <XCircle size={11} />, label: "REJETÉ", bg: "var(--crimson-bg)", color: "var(--crimson)" },
  };
  const s = map[status] || map.pending;
  return (
    <span className="inline-flex items-center gap-1 label-tech px-2 py-0.5 flex-shrink-0" style={{ background: s.bg, color: s.color, borderRadius: 2, fontSize: 9 }}>
      {s.icon} {s.label}
    </span>
  );
}

function CollaboratorCard({ collab, onBack }) {
  const perms = collab.permissions || {};
  const fullName = [collab.collaborator_first_name, collab.collaborator_last_name].filter(Boolean).join(" ").trim();

  return (
    <div className="space-y-4 animate-fade-in">
      <button onClick={onBack} className="inline-flex items-center gap-1.5 font-display text-[10px] uppercase tracking-[0.1em] transition-colors hover:opacity-70" style={{ color: "var(--gold-dark)" }}>
        <ChevronLeft size={12} /> RETOUR À LA LISTE
      </button>

      {/* Profile header */}
      <div className="text-center py-2">
        <div className="inline-flex items-center justify-center mb-3 font-display text-[22px]"
          style={{ width: 64, height: 64, background: "var(--gold-subtle)", border: "2px solid var(--gold)", borderRadius: 32, color: "var(--gold-dark)" }}>
          {collab.collaborator_first_name ? collab.collaborator_first_name[0].toUpperCase() : "?"}
        </div>
        <div className="font-display text-[16px]" style={{ color: "var(--text-primary)" }}>
          {fullName || "Associé"}
        </div>
        <div className="font-body text-[12px] mt-1 flex items-center justify-center gap-1.5" style={{ color: "var(--text-secondary)" }}>
          <Mail size={11} /> {collab.collaborator_email}
        </div>
        <div className="mt-3">
          <StatusBadge status={collab.status} />
        </div>
      </div>

      {/* Details */}
      <div className="space-y-2">
        {collab.invited_at && (
          <DetailRow icon={<Clock size={13} />} label="INVITÉ LE" value={new Date(collab.invited_at).toLocaleString("fr-FR")} />
        )}
        {collab.accepted_at && (
          <DetailRow icon={<CheckCircle2 size={13} />} label="ACCEPTÉ LE" value={new Date(collab.accepted_at).toLocaleString("fr-FR")} />
        )}
        {collab.owner_name && (
          <DetailRow icon={<User size={13} />} label="INVITÉ PAR" value={collab.owner_name} subValue={collab.owner_email} />
        )}
      </div>

      {/* Permissions */}
      <div className="pt-3" style={{ borderTop: "1px solid var(--rv-border)" }}>
        <div className="label-tech mb-3" style={{ color: "var(--gold-dark)" }}>◈ PERMISSIONS ATTRIBUÉES</div>
        <div className="space-y-2">
          <PermRow icon={<Shield size={12} />} label="Protéger et partager" granted={perms.can_protect} />
          <PermRow icon={<Check size={12} />} label="Approuver les demandes" granted={perms.can_approve_requests} />
          <PermRow icon={<KeyRound size={12} />} label="Voir la combinaison forensique" granted={perms.can_view_combination} />
        </div>
      </div>
    </div>
  );
}

function DetailRow({ icon, label, value, subValue }) {
  return (
    <div className="flex items-start gap-3 p-3" style={{ background: "var(--bg-card)", border: "1px solid var(--rv-border)", borderRadius: 4 }}>
      <span style={{ color: "var(--gold-dark)", marginTop: 2, flexShrink: 0 }}>{icon}</span>
      <div className="flex-1 min-w-0">
        <div className="label-tech mb-1">{label}</div>
        <div className="font-body text-[13px] truncate" style={{ color: "var(--text-primary)" }}>{value}</div>
        {subValue && <div className="font-body text-[11px] truncate mt-0.5" style={{ color: "var(--text-muted)" }}>{subValue}</div>}
      </div>
    </div>
  );
}

function PermRow({ icon, label, granted }) {
  return (
    <div className="flex items-center gap-2 p-2.5" style={{ background: granted ? "var(--gold-subtle)" : "var(--bg-input)", border: `1px solid ${granted ? "var(--border-strong)" : "var(--rv-border)"}`, borderRadius: 3 }}>
      <span style={{ color: granted ? "var(--gold-dark)" : "var(--text-muted)" }}>{icon}</span>
      <span className="flex-1 font-body text-[12px]" style={{ color: granted ? "var(--text-primary)" : "var(--text-secondary)" }}>{label}</span>
      <span className="inline-flex items-center justify-center flex-shrink-0" style={{ width: 16, height: 16, background: granted ? "var(--emerald)" : "transparent", border: granted ? "none" : "1px solid var(--border-input)", borderRadius: 8 }}>
        {granted && <Check size={10} color="white" />}
      </span>
    </div>
  );
}