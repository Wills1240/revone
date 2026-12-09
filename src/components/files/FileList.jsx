import { Search, X } from "lucide-react";
import FileRow from "./FileRow";
import { tr } from "@/i18n";

// Inventaire : compteur, recherche et lignes de fichiers.
export default function FileList({ rows, total, search, onSearch, expandedId, onToggle, rowProps }) {
  return (
    <section className="rv-card" aria-labelledby="files-inventory-title">
      <div className="px-4 md:px-5 py-3 flex items-center justify-between gap-3 flex-wrap" style={{ borderBottom: "1px solid var(--separator)" }}>
        <h2 id="files-inventory-title" className="label-tech">{tr("INVENTAIRE :")}{" "}{search ? tr("{p0} SUR {p1}", { p0: rows.length, p1: total }) : total}{" "}{tr("FICHIER")}{total > 1 ? tr("S") : ""}
        </h2>
        <div className="relative w-full sm:w-72">
          <label htmlFor="files-search" className="sr-only">{tr("Rechercher un fichier")}</label>
          <Search size={14} className="absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: "var(--text-muted)" }} aria-hidden />
          <input id="files-search" type="search" value={search} onChange={(e) => onSearch(e.target.value)} placeholder={tr("Rechercher un fichier")}
            className="rv-input" style={{ paddingLeft: 34, paddingRight: search ? 34 : 12, paddingTop: 8, paddingBottom: 8, fontSize: 13 }} autoComplete="off" />
          {search && (
            <button type="button" onClick={() => onSearch("")} aria-label={tr("Effacer la recherche")} className="absolute end-1.5 top-1/2 -translate-y-1/2 rv-iconbtn" style={{ width: 26, height: 26 }}>
              <X size={13} aria-hidden />
            </button>
          )}
        </div>
      </div>
      {rows.length === 0 ? (
        <div className="p-8 text-center" role="status">
          <div className="font-display text-[12px] uppercase tracking-[0.15em]" style={{ color: "var(--text-muted)" }}>{tr("Aucun fichier ne correspond")}</div>
          <p className="mt-2 font-body text-[13px]" style={{ color: "var(--text-secondary)" }}>{tr("Aucun résultat pour «")}{" "}{search} ».</p>
          <button type="button" onClick={() => onSearch("")} className="btn-secondary mt-4">{tr("EFFACER LA RECHERCHE")}</button>
        </div>
      ) : (
        <ul className="divide-y" style={{ borderColor: "var(--separator)" }}>
          {rows.map((r) => (
            <FileRow key={r.id} row={r} expanded={expandedId === r.id} onToggle={onToggle} {...rowProps} />
          ))}
        </ul>
      )}
    </section>
  );
}
