import { formatBytes, formatDateTime } from "@/lib/format";
import CopyButton from "./CopyButton";
import { riskColor, riskLabel } from "./fileUtils";
import { tr } from "@/i18n";

// Détail d'un fichier : métadonnées et empreinte SHA-256 du contenu (calculée par le serveur à l'import).
export default function FileDetails({ row }) {
  const sha = typeof row.content_sha256 === "string" && row.content_sha256 ? row.content_sha256 : null;
  return (
    <div className="px-4 md:px-5 pb-4 md:ps-[76px]">
      <dl className="rv-inset grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-3 p-4">
        <Item label={tr("Nom d'origine")}><span className="break-all">{row.original_name || row.display_name}</span></Item>
        {row.file_type && <Item label={tr("Type")}>{row.file_type}</Item>}
        {row.size_bytes != null && <Item label={tr("Taille")}>{formatBytes(row.size_bytes)}</Item>}
        {row.created_date && <Item label={row._shared ? tr("Partagé le") : tr("Importé le")}>{formatDateTime(row.created_date)}</Item>}
        <Item label={tr("Niveau de risque")}><span style={{ color: riskColor(row.risk_level) }}>{riskLabel(row.risk_level)}</span></Item>
        {!row._shared && <Item label={tr("Empreinte invisible")}>{row.steg_sequence ? tr("Active") : tr("Pas encore générée")}</Item>}
        {sha && (
          <Item label={tr("Empreinte SHA-256")}>
            <span className="inline-flex items-center gap-2">
              <code className="font-mono text-[13px] tracking-[0.06em]" style={{ color: "var(--text-primary)" }} title={sha}>{sha.slice(0, 12)}</code>
              <CopyButton iconOnly text={sha} ariaLabel={tr("Copier l'empreinte SHA-256 complète")} successLabel={tr("Empreinte copiée")} />
            </span>
          </Item>
        )}
      </dl>
    </div>
  );
}

function Item({ label, children }) {
  return (
    <div className="min-w-0">
      <dt className="label-tech">{label}</dt>
      <dd className="mt-1 font-body text-[13px]" style={{ color: "var(--text-primary)" }}>{children}</dd>
    </div>
  );
}
