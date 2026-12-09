import { ChevronDown, Eye, FileText, Image, Loader2, Shield, Trash2, UserPlus, Users } from "lucide-react";
import { LOCALE } from "@/i18n";
import { formatBytes } from "@/lib/format";
import Collapse from "@/components/revone/Collapse";
import FileDetails from "./FileDetails";
import { riskColor, riskLabel } from "./fileUtils";
import { tr } from "@/i18n";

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
                style={{ background: "var(--ice-bg)", color: "var(--ice)", borderRadius: "var(--r-pill)", fontSize: 9 }} title={tr("Voir les associés")} aria-label={tr("Fichier partagé : voir les associés de {p0}", { p0: name })}>
                <Users size={9} aria-hidden />{" "}{tr("PARTAGÉ")}</button>
            )}
          </div>
          <div className="mt-0.5 flex items-center gap-2 flex-wrap font-display text-[10px] uppercase tracking-[0.1em]" style={{ color: "var(--text-muted)" }}>
            {r.size_bytes != null && <><span>{formatBytes(r.size_bytes)}</span><Dot /></>}
            <span>{new Date(r.created_date).toLocaleString(LOCALE)}</span><Dot />
            <span style={{ color: riskColor(r.risk_level) }}>{tr("RISQUE")}{" "}{riskLabel(r.risk_level)}</span>
            {r.steg_sequence && <><Dot /><span title={tr("Empreinte invisible active")}>{tr("EMPREINTE INVISIBLE")}</span></>}
            {(acceptedCount > 0 || pendingCount > 0) && (
              <>
                <Dot />
                <button type="button" onClick={() => onShowCollaborators(r)} className="inline-flex items-center gap-0.5 transition-opacity hover:opacity-70"
                  title={tr("{p0} acceptée(s), {p1} en attente : cliquez pour voir", { p0: acceptedCount, p1: pendingCount })} style={{ color: "var(--gold-dark)" }}>
                  <Users size={9} className="inline" aria-hidden /> {acceptedCount}{" "}{tr("ASSOCIÉ")}{acceptedCount > 1 ? tr("S") : ""}{pendingCount > 0 ? tr(", {p0} EN ATTENTE", { p0: pendingCount }) : ""}
                </button>
              </>
            )}
          </div>
        </div>
        {isOwner && onOpen && (
          <button type="button" onClick={() => onOpen(r)} disabled={opening} className="btn-secondary inline-flex items-center gap-2 flex-shrink-0" style={{ padding: "8px 14px" }}
            title={tr("Ouvrir dans le lecteur sécurisé (ouverture tracée)")} aria-label={tr("Ouvrir {p0} dans le lecteur sécurisé, ouverture tracée", { p0: name })}>
            {opening ? <Loader2 size={12} className="animate-spin" aria-hidden /> : <Eye size={12} aria-hidden />} <span className="hidden sm:inline">{tr("OUVRIR")}</span>
          </button>
        )}
        {isOwner && (
          <button type="button" onClick={() => onInvite(r)} className="btn-secondary inline-flex items-center gap-2 flex-shrink-0" style={{ padding: "8px 14px" }}
            title={tr("Inviter un associé")} aria-label={tr("Inviter un associé sur {p0}", { p0: name })}>
            <UserPlus size={12} aria-hidden /> <span className="hidden sm:inline">{tr("INVITER")}</span>
          </button>
        )}
        {canProtect && (
          <button type="button" onClick={() => onProtect(r)} className="btn-secondary inline-flex items-center gap-2 flex-shrink-0" style={{ padding: "8px 14px" }}
            title={tr("Nouvelle protection")} aria-label={tr("Nouvelle protection pour {p0}", { p0: name })}>
            <Shield size={12} aria-hidden /> <span className="hidden md:inline">{tr("NOUVELLE PROTECTION")}</span>
          </button>
        )}
        {isOwner && (
          <button type="button" onClick={() => onDelete(r)} className="p-2 transition-colors hover:bg-[var(--crimson-bg)] flex-shrink-0" style={{ color: "var(--crimson)", borderRadius: "var(--r-sm)" }}
            title={tr("Supprimer")} aria-label={tr("Supprimer {p0}", { p0: name })}>
            <Trash2 size={14} aria-hidden />
          </button>
        )}
        <button type="button" onClick={() => onToggle(r.id)} className="rv-iconbtn flex-shrink-0" aria-expanded={expanded} aria-controls={detailId}
          title={expanded ? tr("Masquer le détail") : tr("Afficher le détail")} aria-label={tr("{p0} le détail de {p1}", { p0: expanded ? "Masquer" : "Afficher", p1: name })}>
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
