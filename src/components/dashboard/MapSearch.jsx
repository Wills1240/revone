// Recherche d'un document sur la carte, parmi TOUS les documents du compte (importés, protégés, partagés, ouverts ou
// non). La carte se filtre à chaque frappe ; le panneau détaché sous le champ liste les documents trouvés avec leurs
// lieux d'ouverture (cascade de haut en bas, pastille glissante au survol). Choisir un document le fixe comme filtre ;
// Échap ferme le panneau puis efface la recherche.
import { useId, useRef, useState } from "react";
import { Search, X, FileText, MapPin } from "lucide-react";
import { GlideList } from "@/components/revone/HeaderPopover";
import { plural } from "./eventMeta";
import { normalize } from "./useEventLinks";
import { tr } from "@/i18n";

const MAX_RESULTS = 8;

function Highlight({ text, query }) {
  const q = normalize(query);
  if (!q) return text;
  const at = normalize(text).indexOf(q);
  if (at < 0) return text;
  return <>{text.slice(0, at)}<mark>{text.slice(at, at + q.length)}</mark>{text.slice(at + q.length)}</>;
}

function placesLine(st) {
  const places = [...st.places.values()];
  return `${plural(st.places.size, "lieu", "lieux")}, ${plural(st.count, tr("événement"), tr("événements"))} : ${places.slice(0, 2).join(", ")}${places.length > 2 ? ", etc." : ""}`;
}

export default function MapSearch({ docs, stats, statsReady, value, onChange, selectedKey, onSelect }) {
  const uid = useId().replace(/:/g, "");
  const [focused, setFocused] = useState(false);
  const [active, setActive] = useState(0);
  const boxRef = useRef(null);
  const inputRef = useRef(null);
  const q = normalize(value);
  const matches = q ? docs.filter((d) => normalize(`${d.name} ${d.original}`).includes(q)) : [];
  // Documents déjà ouverts depuis un lieu localisé en tête, puis les plus récents
  const results = [...matches].sort((a, b) => (stats.get(b.key)?.count || 0) - (stats.get(a.key)?.count || 0) || String(b.created).localeCompare(String(a.created))).slice(0, MAX_RESULTS);
  const open = focused && !!q && !selectedKey;
  const current = Math.min(active, Math.max(0, results.length - 1));
  const listId = `rv-map-results-${uid}`;

  const choose = (doc) => { onSelect(doc); onChange(doc.name); setFocused(false); inputRef.current?.blur(); };
  const onKeyDown = (e) => {
    if (e.key === "ArrowDown" && results.length) { e.preventDefault(); setActive((current + 1) % results.length); }
    else if (e.key === "ArrowUp" && results.length) { e.preventDefault(); setActive((current - 1 + results.length) % results.length); }
    else if (e.key === "Enter" && open && results[current]) { e.preventDefault(); choose(results[current]); }
    else if (e.key === "Escape") {
      e.preventDefault();
      if (open) setFocused(false);
      else { onChange(""); onSelect(null); }
    }
  };

  return (
    <div ref={boxRef} className="relative w-full sm:w-72"
      onBlur={(e) => { if (!boxRef.current?.contains(e.relatedTarget)) setFocused(false); }}>
      <label htmlFor={`rv-map-search-${uid}`} className="sr-only">{tr("Rechercher un document parmi tous vos documents")}</label>
      <Search size={15} aria-hidden className="absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: selectedKey ? "var(--gold-dark)" : "var(--text-muted)" }} />
      <input ref={inputRef} id={`rv-map-search-${uid}`} type="text" value={value} autoComplete="off" spellCheck={false}
        role="combobox" aria-expanded={open} aria-controls={listId} aria-autocomplete="list"
        aria-activedescendant={open && results[current] ? `${listId}-${current}` : undefined}
        placeholder={tr("Rechercher un document")}
        onFocus={() => setFocused(true)}
        onChange={(e) => { onChange(e.target.value); onSelect(null); setActive(0); setFocused(true); }}
        onKeyDown={onKeyDown}
        className="rv-input rv-select-search rv-map-search__input" data-selected={selectedKey ? "" : undefined} />
      {value && (
        <button type="button" onClick={() => { onChange(""); onSelect(null); inputRef.current?.focus(); }}
          className="absolute end-2 top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-7 h-7 rounded-full rv-press"
          style={{ color: "var(--text-muted)" }} aria-label={tr("Effacer la recherche")}>
          <X size={14} />
        </button>
      )}

      {open && (
        <div className="rv-map-results" role="presentation">
          {!results.length ? (
            <p className="rv-search__empty" style={{ padding: 16, fontSize: 13 }}>{tr("Aucun de vos documents ne correspond à cette recherche.")}</p>
          ) : (
            <>
              <GlideList as="ul" id={listId} role="listbox" aria-label={tr("Documents trouvés")} activeKey={current}>
                {results.map((d, i) => {
                  const st = stats.get(d.key);
                  return (
                    <li key={d.key} id={`${listId}-${i}`} role="option" aria-selected={i === current}
                      data-glide-item data-glide-active={i === current ? "" : undefined}
                      className="rv-search__cascade rounded-rv-sm" style={{ animationDelay: `${i * 45}ms` }}
                      onMouseDown={(e) => e.preventDefault()} onClick={() => choose(d)} onMouseEnter={() => setActive(i)}>
                      <div className="rv-glide-shift flex items-center gap-3 px-3 py-2.5 cursor-pointer">
                        <span aria-hidden className="rv-icon-tile w-8 h-8" style={{ background: st ? "var(--gold-subtle)" : "var(--bg-surface)", color: st ? "var(--gold-dark)" : "var(--text-muted)" }}>
                          {st ? <MapPin size={14} /> : <FileText size={14} />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="rv-map-results__name block truncate font-body text-[13px]" style={{ color: "var(--text-primary)" }}><Highlight text={d.name} query={value} /></span>
                          <span className="block truncate font-body text-[11px]" style={{ color: "var(--text-muted)" }}>
                            {st ? placesLine(st) : statsReady ? tr("Aucune ouverture localisée pour l'instant") : tr("Recherche des lieux d'ouverture")}
                          </span>
                        </span>
                      </div>
                    </li>
                  );
                })}
              </GlideList>
              {matches.length > results.length && (
                <p className="px-3 pt-2 pb-1 font-body text-[11px]" style={{ color: "var(--text-muted)" }}>
                  {plural(matches.length - results.length, tr("autre document correspond"), "autres documents correspondent")}{" "}{tr(": précisez la recherche.")}</p>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
