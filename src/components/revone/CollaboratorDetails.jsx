import { useState } from "react";
import { Users, Mail, Clock, User, ChevronRight, ChevronLeft, CheckCircle2, Send } from "lucide-react";
import Dialog from "@/components/lists/Dialog";
import { InvitationChip, PERMISSIONS, collabName, invitationDetail, byInvitationState } from "@/components/lists/collaboration";
import { formatDateTime } from "@/lib/format";

// Associés d'un document : liste (statut de chaque invitation), puis fiche détaillée avec les permissions accordées.
export default function CollaboratorDetails({ file, collaborators, onClose }) {
  const [selectedId, setSelectedId] = useState(null);
  const fileCollaborators = collaborators.filter((c) => c.file_id === file.id).sort(byInvitationState);
  const selected = fileCollaborators.find((c) => c.id === selectedId) || null;

  return (
    <Dialog onClose={onClose} eyebrow="◈ ASSOCIÉS DU DOCUMENT" title={selected ? collabName(selected) : file.display_name}>
      {selected ? (
        <CollaboratorCard collab={selected} onBack={() => setSelectedId(null)} />
      ) : fileCollaborators.length === 0 ? (
        <div className="text-center py-6">
          <Users size={28} aria-hidden className="mx-auto mb-3" style={{ color: "var(--text-muted)" }} />
          <p className="font-display text-[12px] uppercase tracking-[0.12em]" style={{ color: "var(--text-primary)" }}>Aucun associé</p>
          <p className="font-body text-[13px] mt-1" style={{ color: "var(--text-secondary)" }}>Invitez un associé depuis ce fichier pour suivre le document à plusieurs.</p>
        </div>
      ) : (
        <div className="space-y-2">
          <p className="label-tech mb-3">
            {fileCollaborators.length} associé{fileCollaborators.length > 1 ? "s" : ""} · sélectionnez une fiche pour le détail
          </p>
          <ul className="space-y-2">
            {fileCollaborators.map((c) => {
              const name = collabName(c);
              return (
                <li key={c.id}>
                  <button type="button" onClick={() => setSelectedId(c.id)}
                    className="w-full flex items-center gap-3 p-3 text-left transition-colors hover:bg-[var(--bg-hover)]"
                    style={{ background: "var(--bg-card)", border: "1px solid var(--rv-border)", borderRadius: 4 }}>
                    <span className="flex items-center justify-center flex-shrink-0 font-display text-[14px]" aria-hidden
                      style={{ width: 36, height: 36, background: "var(--gold-subtle)", border: "1px solid var(--border-strong)", borderRadius: 18, color: "var(--gold-dark)" }}>
                      {name[0]?.toUpperCase() || "?"}
                    </span>
                    <span className="flex-1 min-w-0 block">
                      <span className="block font-body text-[13px] truncate" style={{ color: "var(--text-primary)" }}>{name}</span>
                      {name !== c.collaborator_email && <span className="block font-body text-[12px] truncate" style={{ color: "var(--text-secondary)" }}>{c.collaborator_email}</span>}
                      <span className="block font-body text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                        {PERMISSIONS.filter((p) => c.permissions?.[p.key]).map((p) => p.short).join(", ") || "Suivi du document uniquement"}
                      </span>
                    </span>
                    <InvitationChip collab={c} />
                    <ChevronRight size={16} aria-hidden style={{ color: "var(--text-muted)", flexShrink: 0 }} />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Dialog>
  );
}

function CollaboratorCard({ collab, onBack }) {
  const name = collabName(collab);
  return (
    <div className="space-y-4">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 font-display text-[11px] uppercase tracking-[0.1em] py-1 transition-opacity hover:opacity-80" style={{ color: "var(--gold-dark)" }}>
        <ChevronLeft size={14} aria-hidden /> RETOUR À LA LISTE
      </button>

      <div className="text-center py-1">
        <div className="inline-flex items-center justify-center mb-3 font-display text-[22px]" aria-hidden
          style={{ width: 60, height: 60, background: "var(--gold-subtle)", border: "2px solid var(--gold)", borderRadius: 30, color: "var(--gold-dark)" }}>
          {name[0]?.toUpperCase() || "?"}
        </div>
        <div className="font-display text-[16px] break-words" style={{ color: "var(--text-primary)" }}>{name}</div>
        <div className="font-body text-[12px] mt-1 flex items-center justify-center gap-1.5 break-all" style={{ color: "var(--text-secondary)" }}>
          <Mail size={12} aria-hidden /> {collab.collaborator_email}
        </div>
        <div className="mt-3 flex justify-center"><InvitationChip collab={collab} /></div>
        <p className="font-body text-[12px] mt-2" style={{ color: "var(--text-muted)" }}>{invitationDetail(collab)}</p>
      </div>

      <dl className="space-y-2">
        {collab.invited_at && <DetailRow icon={Send} label="Invitation envoyée le" value={formatDateTime(collab.invited_at)} />}
        {collab.status === "accepted" && collab.accepted_at && <DetailRow icon={CheckCircle2} label="Acceptée le" value={formatDateTime(collab.accepted_at)} />}
        {collab.owner_name && <DetailRow icon={User} label="Invité par" value={collab.owner_name} subValue={collab.owner_email} />}
        {!collab.invited_at && collab.created_date && <DetailRow icon={Clock} label="Créée le" value={formatDateTime(collab.created_date)} />}
      </dl>

      <div className="pt-3" style={{ borderTop: "1px solid var(--rv-border)" }}>
        <div className="label-tech mb-3" style={{ color: "var(--gold-dark)" }}>◈ Permissions attribuées</div>
        <ul className="space-y-2">
          {PERMISSIONS.map((p) => {
            const granted = !!collab.permissions?.[p.key];
            return (
              <li key={p.key} className="flex items-start gap-2.5 p-2.5"
                style={{ background: granted ? "var(--emerald-bg)" : "var(--bg-input)", border: `1px solid ${granted ? "color-mix(in srgb, var(--emerald) 38%, transparent)" : "var(--rv-border)"}`, borderRadius: 3 }}>
                <p.icon size={14} aria-hidden style={{ color: granted ? "var(--emerald)" : "var(--text-muted)", marginTop: 2, flexShrink: 0 }} />
                <span className="flex-1 min-w-0">
                  <span className="block font-body text-[13px]" style={{ color: "var(--text-primary)" }}>{p.label}</span>
                  <span className="block font-body text-[12px]" style={{ color: "var(--text-secondary)" }}>{p.desc}</span>
                </span>
                <span className="font-display text-[10px] uppercase tracking-[0.1em] flex-shrink-0 mt-0.5" style={{ color: granted ? "var(--emerald)" : "var(--text-muted)" }}>
                  {granted ? "Autorisé" : "Non autorisé"}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

function DetailRow({ icon: Icon, label, value, subValue }) {
  return (
    <div className="flex items-start gap-3 p-3" style={{ background: "var(--bg-card)", border: "1px solid var(--rv-border)", borderRadius: 4 }}>
      <Icon size={14} aria-hidden style={{ color: "var(--gold-dark)", marginTop: 2, flexShrink: 0 }} />
      <div className="flex-1 min-w-0">
        <dt className="label-tech mb-1">{label}</dt>
        <dd className="font-body text-[13px] truncate" style={{ color: "var(--text-primary)" }}>{value}</dd>
        {subValue && <dd className="font-body text-[12px] truncate mt-0.5" style={{ color: "var(--text-secondary)" }}>{subValue}</dd>}
      </div>
    </div>
  );
}
