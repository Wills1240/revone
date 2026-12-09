import { ChevronDown, Eye, FileText, Image, Loader2, Shield, Trash2, UserPlus, Users } from "lucide-react";
import { formatBytes } from "@/lib/format";
import Collapse from "@/components/revone/Collapse";
import FileDetails from "./FileDetails";
import { riskColor, riskLabel } from "./fileUtils";

// Ligne de l'inventaire : identité du fichier, partage, actions (ouvrir, inviter, nouvelle protection, supprimer) et détail.
export default function FileRow({ row: r, me, sharedFileMap, collaborators, expanded, onToggle, onOpen, openingId, onInvite, onProtect, onDelete, onShowCollaborators }) {
  const isShared = !!sharedFileMap[r.id];
  const fileCollaborators = collaborators.filter((c) => c.file_id === r.id);
  const acceptedCount = fileCollaborators.filter((c) => c.status === "accepted").length;
  const pendingCount = fileCollaborators.filter((c) => c.status === "pending").length;
  const isOwner = r.created_by_id === me?.id;
  const opening = openingId === r.id;
  const canProtect = isOwner || !!sharedFileMap[r.id]?.permissions?.can_protect;
  const detailId = `file-detail-${r.id}`;
  const name = r.display_name;

  return (
    <li style={{ borderColor: "var(--separator)" }}>
      <div className="px-4 md:px-5 py-4 flex items-center gap-3 md:gap-4">
        <div className="rv-icon-tile" style={{ width: 40, height: 40, background: "var(--gold-subtle)", color: "var(--gold-dark)" }} aria-hidden>
          {r.file_type?.startsWith("image/") ? <Image size={18} /> : <FileText size={18} />}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-body text-[14px] truncate" style={{ color: "var(--text-primary)" }} title={name}>{name}</span>
            {isShared && (
              <button type="button" onClick={() => onShowCollaborators(r)} className="inline-flex items-center gap-1 label-tech px-1.5 py-0.5 cursor-pointer transition-opacity hover:opacity-70 flex-shrink-0"
                style={{ background: "var(--ice-bg)", color: "var(--ice)", borderRadius: "var(--r-pill)", fontSize: 9 }} title="Voir les associés" aria-label={`Fichier partagé : voir les associés de ${name}`}>
                <Users size={9} aria-hidden /> PARTAGÉ
              </button>
            )}
          </div>
          <div className="mt-0.5 flex items-center gap-2 flex-wrap font-display text-[10px] uppercase tracking-[0.1em]" style={{ color: "var(--text-muted)" }}>
            {r.size_bytes != null && <><span>{formatBytes(r.size_bytes)}</span><Dot /></>}
            <span>{new Date(r.created_date).toLocaleString("fr-FR")}</span><Dot />
            <span style={{ color: riskColor(r.risk_level) }}>RISQUE {riskLabel(r.risk_level)}</span>
            {r.steg_sequence && <><Dot /><span title="Empreinte invisible active">EMPREINTE INVISIBLE</span></>}
            {(acceptedCount > 0 || pendingCount > 0) && (
              <>
                <Dot />
                <button type="button" onClick={() => onShowCollaborators(r)} className="inline-flex items-center gap-0.5 transition-opacity hover:opacity-70"
                  title={`${acceptedCount} acceptée(s), ${pendingCount} en attente : cliquez pour voir`} style={{ color: "var(--gold-dark)" }}>
                  <Users size={9} className="inline" aria-hidden /> {acceptedCount} ASSOCIÉ{acceptedCount > 1 ? "S" : ""}{pendingCount > 0 ? `, ${pendingCount} EN ATTENTE` : ""}
                </button>
              </>
            )}
          </div>
        </div>
        {isOwner && onOpen && (
          <button type="button" onClick={() => onOpen(r)} disabled={opening} className="btn-secondary inline-flex items-center gap-2 flex-shrink-0" style={{ padding: "8px 14px" }}
            title="Ouvrir dans le lecteur sécurisé (ouverture tracée)" aria-label={`Ouvrir ${name} dans le lecteur sécurisé, ouverture tracée`}>
            {opening ? <Loader2 size={12} className="animate-spin" aria-hidden /> : <Eye size={12} aria-hidden />} <span className="hidden sm:inline">OUVRIR</span>
          </button>
        )}
        {isOwner && (
          <button type="button" onClick={() => onInvite(r)} className="btn-secondary inline-flex items-center gap-2 flex-shrink-0" style={{ padding: "8px 14px" }}
            title="Inviter un associé" aria-label={`Inviter un associé sur ${name}`}>
            <UserPlus size={12} aria-hidden /> <span className="hidden sm:inline">INVITER</span>
          </button>
        )}
        {canProtect && (
          <button type="button" onClick={() => onProtect(r)} className="btn-secondary inline-flex items-center gap-2 flex-shrink-0" style={{ padding: "8px 14px" }}
            title="Nouvelle protection" aria-label={`Nouvelle protection pour ${name}`}>
            <Shield size={12} aria-hidden /> <span className="hidden md:inline">NOUVELLE PROTECTION</span>
          </button>
        )}
        {isOwner && (
          <button type="button" onClick={() => onDelete(r)} className="p-2 transition-colors hover:bg-[var(--crimson-bg)] flex-shrink-0" style={{ color: "var(--crimson)", borderRadius: "var(--r-sm)" }}
            title="Supprimer" aria-label={`Supprimer ${name}`}>
            <Trash2 size={14} aria-hidden />
          </button>
        )}
        <button type="button" onClick={() => onToggle(r.id)} className="rv-iconbtn flex-shrink-0" aria-expanded={expanded} aria-controls={detailId}
          title={expanded ? "Masquer le détail" : "Afficher le détail"} aria-label={`${expanded ? "Masquer" : "Afficher"} le détail de ${name}`}>
          <ChevronDown size={16} className="rv-chevron" aria-hidden />
        </button>
      </div>
      <Collapse open={expanded} id={detailId}><FileDetails row={r} /></Collapse>
    </li>
  );
}

// Séparateur discret entre deux informations (point dessiné, pas de caractère typographique)
function Dot() {
  return <span aria-hidden className="inline-block w-1 h-1 rounded-full flex-shrink-0" style={{ background: "var(--text-muted)" }} />;
}
