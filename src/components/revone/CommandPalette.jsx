// Recherche et commandes (Ctrl+K ou Cmd+K), avec la transition du nouveau site IFGBF aux couleurs REVONE :
// le fond se floute, le champ en pilule s'ouvre depuis son centre, puis les rubriques apparaissent dans un panneau
// détaché sous le champ, en cascade de haut en bas. Raccourcis « g + lettre » pour aller directement à une page.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTheme } from "next-themes";
import { Search, Plus, Upload, Sun, Moon, LogOut, Download, FileText, Keyboard, ShieldCheck, X, CornerDownLeft } from "lucide-react";
import { db } from "@/api/client";
import { useAuth } from "@/lib/AuthContext";
import { ALL_ITEMS } from "@/lib/navigation";
import { GlideList } from "./HeaderPopover";
import { tr } from "@/i18n";

const CLOSE_MS = 520;
const CASCADE_STEP = 0.045; // s entre deux rubriques
const isTyping = (el) => !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// Met en évidence les mots recherchés dans un libellé
function Highlight({ text, terms }) {
  if (!terms.length) return text;
  const n = norm(text);
  const marks = [];
  for (const t of terms) { let i = n.indexOf(t); while (i >= 0) { marks.push([i, i + t.length]); i = n.indexOf(t, i + t.length); } }
  if (!marks.length) return text;
  marks.sort((a, b) => a[0] - b[0]);
  const out = []; let pos = 0;
  for (const [a, b] of marks) { if (a < pos) continue; if (a > pos) out.push(text.slice(pos, a)); out.push(<mark key={a}>{text.slice(a, b)}</mark>); pos = b; }
  if (pos < text.length) out.push(text.slice(pos));
  return out;
}

export default function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [query, setQuery] = useState("");
  const [liveQuery, setLiveQuery] = useState("");
  const [files, setFiles] = useState([]);
  const [active, setActive] = useState(0);
  const navigate = useNavigate();
  const { resolvedTheme, setTheme } = useTheme();
  const { user, logout } = useAuth();
  const gPressed = useRef(0);
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const close = useCallback(() => setOpen(false), []);

  // Ouverture et fermeture animées : le panneau reste monté le temps de sa sortie
  useEffect(() => {
    if (open) { setMounted(true); return undefined; }
    const t = window.setTimeout(() => { setMounted(false); setQuery(""); setLiveQuery(""); setActive(0); }, CLOSE_MS);
    return () => window.clearTimeout(t);
  }, [open]);
  useEffect(() => {
    if (!open) return undefined;
    const prev = document.activeElement;
    document.body.style.overflow = "hidden";
    const t = window.setTimeout(() => inputRef.current?.focus(), 40);
    return () => { window.clearTimeout(t); document.body.style.overflow = ""; prev?.focus?.(); };
  }, [open]);
  // La liste suit la saisie avec un léger différé : la cascade se rejoue une fois par recherche, pas à chaque touche
  useEffect(() => {
    const t = window.setTimeout(() => setLiveQuery(query.trim()), 160);
    return () => window.clearTimeout(t);
  }, [query]);

  // Ctrl+K / Cmd+K : ouvrir ou fermer ; « ? » : aide ; « g » puis lettre : aller à une page
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((o) => !o); return; }
      if (open || isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "?") { e.preventDefault(); setQuery("raccourci"); setOpen(true); return; }
      if (e.key.toLowerCase() === "g") { gPressed.current = Date.now(); return; }
      if (Date.now() - gPressed.current < 1200) {
        const item = ALL_ITEMS.find((i) => i.key === e.key.toLowerCase());
        gPressed.current = 0;
        if (item) { e.preventDefault(); navigate(item.to); }
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("revone:open-palette", onOpen);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("revone:open-palette", onOpen); };
  }, [open, navigate]);

  // Les fichiers ne sont chargés qu'à l'ouverture
  useEffect(() => {
    if (!open) return undefined;
    let alive = true;
    db.entities.TrackedFile.list("-updated_date", 300).then((f) => { if (alive) setFiles(f); }).catch(() => {});
    return () => { alive = false; };
  }, [open]);

  const go = useCallback((fn) => () => { close(); fn(); }, [close]);
  const catalog = useMemo(() => {
    const dark = resolvedTheme === "dark";
    const actions = [
      { id: "a-protect", icon: Plus, label: tr("Nouvelle protection"), hint: tr("Protéger un document et créer un lien"), run: go(() => navigate("/files?action=protect")) },
      { id: "a-upload", icon: Upload, label: tr("Importer un fichier"), run: go(() => navigate("/files?action=upload")) },
      { id: "a-report", icon: ShieldCheck, label: tr("Émettre un rapport de preuve"), keywords: "pdf integrite journal verifier", run: go(() => navigate("/reports")) },
      { id: "a-theme", icon: dark ? Sun : Moon, label: dark ? tr("Thème clair") : tr("Thème sombre"), keywords: "theme apparence mode", run: go(() => setTheme(dark ? "light" : "dark")) },
      { id: "a-export", icon: Download, label: tr("Exporter mes données"), keywords: "rgpd export", run: go(() => navigate("/settings?section=data")) },
      { id: "a-logout", icon: LogOut, label: tr("Se déconnecter"), run: go(() => logout(true)) },
    ];
    const pages = ALL_ITEMS.map((i) => ({ id: `p-${i.to}`, icon: i.icon, label: i.title || i.short, keywords: `${i.label} ${i.keywords || ""}`, shortcut: `G ${i.key.toUpperCase()}`, run: go(() => navigate(i.to)) }));
    if (user?.role === "admin") pages.push({ id: "p-admin", icon: ShieldCheck, label: tr("Administration"), keywords: "admin plateforme", run: go(() => navigate("/admin")) });
    const docs = files.map((f) => ({ id: `f-${f.id}`, icon: FileText, label: f.display_name, hint: f.original_name !== f.display_name ? f.original_name : "", keywords: `fichier document ${(f.tags || []).join(" ")}`, run: go(() => navigate(`/files?q=${encodeURIComponent(f.display_name)}`)) }));
    const help = [
      { id: "h-k", icon: Keyboard, label: tr("Ouvrir la recherche"), keywords: "raccourci clavier", shortcut: "CTRL K", run: () => {} },
      { id: "h-g", icon: Keyboard, label: tr("Aller à une page : G puis la lettre indiquée"), keywords: "raccourci clavier navigation", shortcut: "G", run: () => {} },
      { id: "h-q", icon: Keyboard, label: tr("Afficher les raccourcis"), keywords: "raccourci clavier aide", shortcut: "?", run: () => {} },
    ];
    return { actions, pages, docs, help };
  }, [files, resolvedTheme, user, go, navigate, setTheme, logout]);

  // Rubriques affichées : suggestions sans saisie, résultats classés sinon
  const terms = useMemo(() => norm(liveQuery).split(/\s+/).filter(Boolean), [liveQuery]);
  const sections = useMemo(() => {
    if (!terms.length) return [
      { title: tr("ACTIONS RAPIDES"), items: catalog.actions.slice(0, 4) },
      { title: tr("PAGES"), items: catalog.pages.slice(0, 6) },
    ];
    const match = (it) => { const hay = norm(`${it.label} ${it.hint || ""} ${it.keywords || ""}`); return terms.every((t) => hay.includes(t)); };
    const rank = (a, b) => (norm(b.label).startsWith(terms[0]) - norm(a.label).startsWith(terms[0]));
    return [
      { title: tr("ACTIONS"), items: catalog.actions.filter(match).sort(rank) },
      { title: tr("PAGES"), items: catalog.pages.filter(match).sort(rank) },
      { title: tr("DOCUMENTS"), items: catalog.docs.filter(match).sort(rank).slice(0, 8) },
      { title: tr("RACCOURCIS CLAVIER"), items: catalog.help.filter(match) },
    ].filter((s) => s.items.length);
  }, [terms, catalog]);
  const flat = useMemo(() => sections.flatMap((s) => s.items), [sections]);
  useEffect(() => { setActive(0); }, [liveQuery]);
  useEffect(() => { listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" }); }, [active]);

  const onKeyDown = (e) => {
    if (e.key === "Escape") { e.preventDefault(); close(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => (flat.length ? (i + 1) % flat.length : 0)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => (flat.length ? (i - 1 + flat.length) % flat.length : 0)); }
    else if (e.key === "Enter") { e.preventDefault(); flat[active]?.run(); }
  };

  if (!mounted) return null;
  let index = -1;
  let cascade = -1;
  const pending = query.trim() !== liveQuery;
  return (
    <div className={`rv-search ${open ? "is-open" : "is-closing"}`} role="dialog" aria-modal="true" aria-label={tr("Recherche et commandes")} onKeyDown={onKeyDown}>
      <button type="button" className="rv-search__backdrop" aria-label={tr("Fermer la recherche")} tabIndex={-1} onClick={close} />
      <form className="rv-search__box" onSubmit={(e) => { e.preventDefault(); flat[active]?.run(); }} role="search">
        <Search size={21} aria-hidden />
        <input ref={inputRef} value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tr("Rechercher un document, une page, une action")}
          role="combobox" aria-expanded="true" aria-controls="rv-search-list" aria-activedescendant={flat[active] ? `rv-opt-${flat[active].id}` : undefined}
          aria-autocomplete="list" aria-label={tr("Votre recherche")} autoComplete="off" spellCheck={false} />
        <kbd className="rv-kbd hidden sm:inline">{tr("ÉCHAP")}</kbd>
        <button type="button" className="rv-iconbtn" onClick={close} aria-label={tr("Fermer la recherche")}><X size={20} /></button>
      </form>

      <div className="rv-search__panel" id="rv-search-list" role="listbox" aria-label={tr("Rubriques")} ref={listRef} key={liveQuery || "suggestions"}>
        {sections.length === 0 ? (
          <p className="rv-search__empty">{pending ? tr("Recherche en cours") : <>{tr("Aucun résultat pour «")}{" "}{liveQuery}{" "}{tr("». Essayez un mot plus simple.")}</>}</p>
        ) : (
          // Même pastille que le menu du compte : elle glisse d'une ligne à l'autre, à la souris comme au clavier
          <GlideList activeKey={`${flat[active]?.id}-${flat.length}`}>
          {sections.map((section) => {
          cascade += 1;
          return (
            <div key={section.title} role="group" aria-label={section.title}>
              <div className="rv-search__group rv-search__cascade" style={{ animationDelay: `${0.06 + cascade * CASCADE_STEP}s` }}>{section.title}</div>
              {section.items.map((it) => {
                index += 1; cascade += 1;
                const i = index;
                const Icon = it.icon;
                return (
                  <div key={it.id} id={`rv-opt-${it.id}`} role="option" aria-selected={i === active} className="rv-search__item rv-search__cascade"
                    data-glide-item data-glide-active={i === active || undefined}
                    style={{ animationDelay: `${0.06 + cascade * CASCADE_STEP}s` }} onMouseMove={() => setActive(i)} onClick={() => it.run()}>
                    <Icon size={17} className="rv-glide-shift" style={{ color: "var(--gold-dark)", flexShrink: 0 }} aria-hidden />
                    <span className="rv-glide-shift flex-1 min-w-0">
                      <span className="block truncate font-body text-[15px]"><Highlight text={it.label} terms={terms} /></span>
                      {it.hint && <span className="block truncate font-body text-[12px]" style={{ color: "var(--text-muted)" }}>{it.hint}</span>}
                    </span>
                    {it.shortcut && <kbd className="rv-kbd">{it.shortcut}</kbd>}
                    {i === active && <CornerDownLeft size={14} style={{ color: "var(--text-muted)" }} aria-hidden />}
                  </div>
                );
              })}
            </div>
          );
        })}
          </GlideList>
        )}
      </div>
    </div>
  );
}
