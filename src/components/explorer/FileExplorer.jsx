import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { toast } from "sonner";
import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ChevronRight, ClipboardPaste, Copy, Eye, FolderInput, FolderOpen, FolderPlus, HardDrive, LayoutGrid, List, Loader2,
  Maximize2, MoreHorizontal, PanelLeft, Pencil, Scissors, Search, Shield, SlidersHorizontal, Trash2, Upload, UserPlus, Users, X,
} from "lucide-react";
import { db } from "@/api/client";
import { confirmAction } from "@/lib/confirmDialog";
import { formatBytes } from "@/lib/format";
import Modal from "@/components/revone/Modal";
import FileDetails from "@/components/files/FileDetails";
import { matchesFileSearch } from "@/components/files/fileUtils";
import ContextMenu from "./ContextMenu";
import FolderTree from "./FolderTree";
import FolderPicker from "./FolderPicker";
import Item from "./ExplorerItems";
import { FolderGlyph } from "./Glyphs";
import {
  EASE, buildIndex, pathOf, descendantIds, canDropInto, countFiles, sortFolders, sortFiles, SORTS, keyOf,
  getClipboard, setClipboard, getDragging, setDragging, isFileDrag, DRAG_TYPE,
} from "./explorerUtils";
import { tr } from "@/i18n";

const lsGet = (k, d) => { try { return localStorage.getItem(k) || d; } catch { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* stockage indisponible */ } };
const coarse = () => typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;

function dragImage(e, label, count) {
  const el = document.createElement("div");
  el.style.cssText = "position:fixed;top:-300px;left:-300px;padding:9px 16px;border-radius:14px;background:#fff;color:#16181d;font:600 13px system-ui,sans-serif;box-shadow:0 14px 34px rgba(0,0,0,.28);max-width:230px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis";
  el.textContent = count > 1 ? tr("{p0} éléments", { p0: count }) : label;
  document.body.appendChild(el);
  try { e.dataTransfer.setDragImage(el, 18, 18); } catch { /* non pris en charge */ }
  setTimeout(() => el.remove(), 0);
}

// Explorateur de fichiers : dossiers imbriqués, sélection multiple, couper/copier/coller, glisser-déposer, menus et raccourcis
// comme sous Windows. Le classement ne touche pas à la protection : chaque fichier garde son chiffrement, ses liens, ses
// associés et son journal ; une copie est un nouveau document qui partage le même contenu chiffré.
export default function FileExplorer({
  me, folders, files, sharedRows, sharedFileMap, folderId, onFolderChange, search, onSearch, reload, loading,
  openingId, onOpen, onInvite, onProtect, onDelete, onShowCollaborators, onImportFiles, onBrowse, importBusy,
}) {
  const reduce = useReducedMotion();
  const [view, setView] = useState(() => (lsGet("revone_ex_view", "grid") === "list" ? "list" : "grid"));
  const [sort, setSort] = useState(() => ({ by: lsGet("revone_ex_sort", "name"), dir: lsGet("revone_ex_dir", "asc") }));
  const [selected, setSelected] = useState(() => new Set());
  const [anchor, setAnchor] = useState(null);
  const [clip, setClip] = useState(() => getClipboard());
  const [renaming, setRenaming] = useState(null);
  const [menu, setMenu] = useState(null);
  const [picker, setPicker] = useState({ open: false, mode: "move", items: { files: [], folders: [] } });
  const [details, setDetails] = useState({ open: false, file: null });
  const [over, setOver] = useState(null);
  const [hint, setHint] = useState(null);
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState(() => new Set());
  const [treeOpen, setTreeOpen] = useState(false);
  const [marquee, setMarquee] = useState(null);
  const [hist, setHist] = useState({ stack: [folderId ?? null], pos: 0 });
  const [dirn, setDirn] = useState(1);
  const [width, setWidth] = useState(900);
  const paneRef = useRef(null);
  const wrapRef = useRef(null);
  // Agrandissement : idle (en place), opening / full (plein écran), closing (retour en place)
  const [zoom, setZoom] = useState({ phase: "idle", from: null, h: 0 });
  const fullMode = zoom.phase !== "idle";
  const bodyRef = useRef(null);
  const overRef = useRef(null);
  const expandTimer = useRef(null);

  const index = useMemo(() => buildIndex(folders), [folders]);
  const counts = useMemo(() => countFiles(index, files), [index, files]);
  const path = useMemo(() => pathOf(index, folderId), [index, folderId]);
  const pathIds = useMemo(() => new Set(path.map((f) => f.id)), [path]);
  const searching = search.trim().length > 0;

  // Dossier courant disparu (supprimé ailleurs) : retour à la racine
  useEffect(() => { if (folderId && !loading && !index.byId.has(folderId)) onFolderChange(null); }, [folderId, index, loading]);
  // Le chemin du dossier courant reste déplié dans l'arborescence
  useEffect(() => { if (path.length) setExpanded((cur) => { const n = new Set(cur); path.forEach((f) => n.add(f.id)); return n.size === cur.size ? cur : n; }); }, [path]);
  useEffect(() => {
    const el = bodyRef.current; if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Contenu affiché : le dossier courant, ou tous les résultats d'une recherche
  const entries = useMemo(() => {
    let fl; let fi;
    if (searching) {
      // Portée : le dossier ouvert et tous ses sous-dossiers, jamais les dossiers parents ni voisins (à la racine : tout)
      const scope = folderId ? descendantIds(index, folderId) : null;
      if (folderId) scope.add(folderId);
      fl = folders.filter((f) => f.id !== folderId && (!scope || scope.has(f.id)) && f.name.toLowerCase().includes(search.trim().toLowerCase()));
      fi = [...files.filter((f) => !scope || scope.has(f.folder_id)), ...(folderId ? [] : sharedRows)].filter((r) => matchesFileSearch(r, search));
    } else {
      fl = index.children.get(folderId ?? null) || [];
      fi = [...files.filter((f) => (f.folder_id || null) === (folderId ?? null)), ...(folderId ? [] : sharedRows)];
    }
    return [
      ...sortFolders(fl, sort.by, sort.dir).map((data) => ({ kind: "folder", data })),
      ...sortFiles(fi, sort.by, sort.dir).map((data) => ({ kind: "file", data })),
    ];
  }, [searching, search, folders, files, sharedRows, index, folderId, sort]);
  const keys = useMemo(() => entries.map((e) => keyOf(e.kind, e.data.id)), [entries]);
  const entryByKey = useMemo(() => new Map(entries.map((e) => [keyOf(e.kind, e.data.id), e])), [entries]);

  // Les sélections disparues (suppression, déplacement) sont retirées
  useEffect(() => { setSelected((cur) => { const n = new Set([...cur].filter((k) => entryByKey.has(k))); return n.size === cur.size ? cur : n; }); }, [entryByKey]);

  const own = (e) => e.kind === "folder" || (!e.data._shared && e.data.created_by_id === me?.id);
  const selectedEntries = useMemo(() => [...selected].map((k) => entryByKey.get(k)).filter(Boolean), [selected, entryByKey]);
  const ownSelected = selectedEntries.filter(own);
  const itemsOf = (list) => ({ files: list.filter((e) => e.kind === "file").map((e) => e.data.id), folders: list.filter((e) => e.kind === "folder").map((e) => e.data.id) });
  const total = (it) => it.files.length + it.folders.length;
  const locationOf = (e) => {
    if (!searching) return "";
    const pid = e.kind === "folder" ? e.data.parent_id : e.data.folder_id;
    return pathOf(index, pid).map((f) => f.name).join(" / ") || tr("Mes fichiers");
  };

  // ---------- Navigation ----------
  const go = useCallback((id, { record = true } = {}) => {
    const target = id ?? null;
    if (target === (folderId ?? null) && !searching) return;
    setDirn(target === null || pathIds.has(target) ? -1 : 1);
    if (searching) onSearch("");
    if (record) setHist((h) => ({ stack: [...h.stack.slice(0, h.pos + 1), target], pos: h.pos + 1 }));
    setSelected(new Set()); setAnchor(null); setRenaming(null);
    onFolderChange(target);
    paneRef.current?.focus({ preventScroll: true });
  }, [folderId, searching, pathIds, index, onSearch, onFolderChange]);
  const goUp = () => { if (folderId) go(index.byId.get(folderId)?.parent_id ?? null); };
  const goHist = (step) => {
    const pos = hist.pos + step; if (pos < 0 || pos >= hist.stack.length) return;
    let target = hist.stack[pos];
    if (target && !index.byId.has(target)) target = null;
    setHist({ ...hist, pos }); setDirn(step < 0 ? -1 : 1); setSelected(new Set()); onFolderChange(target);
  };

  // ---------- Sélection ----------
  const selectOnly = (k) => { setSelected(new Set(k ? [k] : [])); setAnchor(k); };
  function clickEntry(e, k) {
    if (renaming) return;
    if (e.ctrlKey || e.metaKey) { setSelected((cur) => { const n = new Set(cur); if (n.has(k)) n.delete(k); else n.add(k); return n; }); setAnchor(k); return; }
    if (e.shiftKey && anchor && keys.includes(anchor)) {
      const a = keys.indexOf(anchor); const b = keys.indexOf(k);
      setSelected(new Set(keys.slice(Math.min(a, b), Math.max(a, b) + 1)));
      return;
    }
    selectOnly(k);
    if (coarse()) activate(entryByKey.get(k));
  }
  function activate(entry) {
    if (!entry) return;
    if (entry.kind === "folder") { go(entry.data.id); return; }
    if (entry.data._shared || entry.data.created_by_id !== me?.id) setDetails({ open: true, file: entry.data });
    else onOpen(entry.data);
  }

  // ---------- Actions sur les éléments ----------
  async function run(label, fn) {
    if (busy) return null;
    setBusy(true);
    try { return await fn(); }
    catch (err) { toast.error(err?.message || label); return null; }
    finally { setBusy(false); }
  }
  async function createFolder(parentId = folderId ?? null) {
    return run(tr("Création impossible."), async () => {
      const f = await db.entities.Folder.create({ name: tr("Nouveau dossier"), parent_id: parentId });
      await reload();
      if (parentId === (folderId ?? null)) { selectOnly(keyOf("folder", f.id)); setRenaming(keyOf("folder", f.id)); }
      if (parentId) setExpanded((cur) => new Set([...cur, parentId]));
      return f;
    });
  }
  async function commitRename(entry, value) {
    setRenaming(null);
    const next = String(value || "").trim();
    const cur = entry.kind === "folder" ? entry.data.name : entry.data.display_name;
    if (!next || next === cur) return;
    await run(tr("Renommage impossible."), async () => {
      if (entry.kind === "folder") await db.entities.Folder.update(entry.data.id, { name: next });
      else await db.entities.TrackedFile.update(entry.data.id, { display_name: next });
      await reload();
    });
  }
  async function moveItems(items, target, { silent = false } = {}) {
    if (!total(items)) return;
    const before = { files: items.files.map((id) => [id, files.find((f) => f.id === id)?.folder_id ?? null]), folders: items.folders.map((id) => [id, index.byId.get(id)?.parent_id ?? null]) };
    const res = await run(tr("Déplacement impossible."), async () => { const r = await db.explorer.move({ file_ids: items.files, folder_ids: items.folders, target }); await reload(); return r; });
    if (!res || silent) return;
    const name = target ? index.byId.get(target)?.name : tr("Mes fichiers");
    if (!res.moved) { toast.info(tr("Déjà dans « {p0} ».", { p0: name })); return; }
    toast.success(res.moved > 1 ? tr("{p0} éléments déplacés vers « {p1} »", { p0: res.moved, p1: name }) : tr("Déplacé vers « {p0} »", { p0: name }), {
      action: { label: tr("ANNULER"), onClick: async () => {
        await run(tr("Annulation impossible."), async () => {
          for (const [id, parent] of before.folders) await db.entities.Folder.update(id, { parent_id: parent });
          for (const [id, parent] of before.files) await db.entities.TrackedFile.update(id, { folder_id: parent });
          await reload();
        });
      } },
    });
  }
  async function copyItems(items, target) {
    if (!total(items)) return;
    const res = await run(tr("Copie impossible."), async () => { const r = await db.explorer.copy({ file_ids: items.files, folder_ids: items.folders, target }); await reload(); return r; });
    if (!res) return;
    const name = target ? index.byId.get(target)?.name : tr("Mes fichiers");
    toast.success(tr("Copié dans « {p0} »", { p0: name }));
    const created = [...(res.created?.folders || []).map((id) => keyOf("folder", id)), ...(res.created?.files || []).map((id) => keyOf("file", id))];
    if (target === (folderId ?? null) && created.length) { setSelected(new Set(created)); setAnchor(created[0]); }
  }
  function putInClipboard(mode, list = ownSelected) {
    const items = itemsOf(list.filter(own));
    if (!total(items)) return;
    const c = { mode, ...items };
    setClipboard(c); setClip(c);
    toast.info(mode === "cut" ? tr("Prêt à déplacer : choisissez un dossier puis collez.") : tr("Copié : choisissez un dossier puis collez."));
  }
  async function paste(target = folderId ?? null) {
    const c = getClipboard(); if (!c) return;
    const items = { files: c.files.filter((id) => files.some((f) => f.id === id)), folders: c.folders.filter((id) => index.byId.has(id)) };
    if (!total(items)) { setClipboard(null); setClip(null); return; }
    if (!canDropInto(index, target, items)) { toast.error(tr("Ce dossier ne peut pas être collé ici.")); return; }
    if (c.mode === "cut") { await moveItems(items, target); setClipboard(null); setClip(null); }
    else await copyItems(items, target);
  }
  async function deleteEntries(list) {
    const mine = list.filter(own);
    const items = itemsOf(mine);
    if (!total(items)) return;
    if (items.files.length === 1 && !items.folders.length) { await onDelete(mine[0].data); return; }
    const foldersOnly = !items.files.length;
    // Fichiers contenus dans les dossiers à supprimer (sous-dossiers compris)
    const doomed = new Set(); items.folders.forEach((id) => { doomed.add(id); descendantIds(index, id).forEach((d) => doomed.add(d)); });
    const inside = files.filter((f) => doomed.has(f.folder_id)).length;
    const ok = await confirmAction({
      title: foldersOnly ? tr("SUPPRIMER LE DOSSIER") : tr("SUPPRIMER LA SÉLECTION"),
      message: items.folders.length === 1 && !items.files.length ? tr("Supprimer le dossier « {p0} » ?", { p0: mine[0].data.name }) : tr("Supprimer {p0} éléments ?", { p0: total(items) }),
      detail: items.files.length
        ? tr("Les fichiers sont supprimés définitivement avec leur suivi, ainsi que le contenu des dossiers supprimés.")
        : inside > 0
          ? tr("Le dossier, ses sous-dossiers et leurs {p0} fichiers seront supprimés définitivement avec leur suivi.", { p0: inside })
          : tr("Le dossier et ses sous-dossiers seront supprimés définitivement."),
      confirmLabel: tr("SUPPRIMER"), variant: "danger",
    });
    if (!ok) return;
    await run(tr("Suppression impossible."), async () => {
      for (const id of items.files) await db.entities.TrackedFile.delete(id);
      for (const id of items.folders) await db.entities.Folder.delete(id);
      await reload();
    });
    toast.success(tr("Suppression effectuée"));
  }
  function openPicker(mode, list = ownSelected) {
    const items = itemsOf(list.filter(own));
    if (total(items)) setPicker({ open: true, mode, items });
  }
  const pickerBlocked = useMemo(() => {
    const out = new Set();
    if (picker.mode === "copy" && !picker.items.folders.length) return out;
    for (const fid of picker.items.folders) { out.add(fid); descendantIds(index, fid).forEach((d) => out.add(d)); }
    return out;
  }, [picker, index]);

  // ---------- Menus ----------
  const closeMenu = useCallback(() => setMenu(null), []);
  function menuFor(entry) {
    const sel = selected.has(keyOf(entry.kind, entry.data.id)) ? selectedEntries : [entry];
    const mine = sel.filter(own);
    const many = sel.length > 1;
    const hasClip = !!clip;
    const it = [];
    if (!many) {
      if (entry.kind === "folder") {
        it.push({ label: tr("Ouvrir"), icon: FolderOpen, onSelect: () => go(entry.data.id) });
        it.push({ type: "sep" });
      } else {
        const f = entry.data; const isOwn = f.created_by_id === me?.id && !f._shared;
        if (isOwn) it.push({ label: tr("Ouvrir dans le lecteur sécurisé"), icon: Eye, onSelect: () => onOpen(f), disabled: openingId === f.id });
        if (isOwn) it.push({ label: tr("Inviter un associé"), icon: UserPlus, onSelect: () => onInvite(f) });
        if (isOwn || sharedFileMap[f.id]?.permissions?.can_protect) it.push({ label: tr("Nouvelle protection"), icon: Shield, onSelect: () => onProtect(f) });
        if (sharedFileMap[f.id]) it.push({ label: tr("Voir les associés"), icon: Users, onSelect: () => onShowCollaborators(f) });
        it.push({ label: tr("Détails et empreinte"), icon: SlidersHorizontal, onSelect: () => setDetails({ open: true, file: f }) });
        it.push({ type: "sep" });
      }
    }
    if (mine.length) {
      it.push({ label: tr("Couper"), icon: Scissors, shortcut: "Ctrl+X", onSelect: () => putInClipboard("cut", mine) });
      it.push({ label: tr("Copier"), icon: Copy, shortcut: "Ctrl+C", onSelect: () => putInClipboard("copy", mine) });
      if (!many && entry.kind === "folder") it.push({ label: tr("Coller dans le dossier"), icon: ClipboardPaste, shortcut: "Ctrl+V", disabled: !hasClip, onSelect: () => paste(entry.data.id) });
      it.push({ type: "sep" });
      if (!many) it.push({ label: tr("Renommer"), icon: Pencil, shortcut: "F2", onSelect: () => setRenaming(keyOf(entry.kind, entry.data.id)) });
      it.push({ label: tr("Déplacer vers"), icon: FolderInput, onSelect: () => openPicker("move", mine) });
      it.push({ label: tr("Copier vers"), icon: Copy, onSelect: () => openPicker("copy", mine) });
      if (!many && entry.kind === "folder") { it.push({ type: "sep" }); it.push({ type: "colors", value: entry.data.color || "gold", onPick: (c) => run(tr("Changement impossible."), async () => { await db.entities.Folder.update(entry.data.id, { color: c }); await reload(); }) }); }
      it.push({ type: "sep" });
      it.push({ label: many ? tr("Supprimer la sélection") : entry.kind === "folder" ? tr("Supprimer le dossier") : tr("Supprimer"), icon: Trash2, shortcut: "Suppr", danger: true, onSelect: () => deleteEntries(mine) });
    }
    return it;
  }
  function backgroundMenu() {
    return [
      { label: tr("Nouveau dossier"), icon: FolderPlus, shortcut: "Ctrl+Maj+N", onSelect: () => createFolder() },
      { label: tr("Coller"), icon: ClipboardPaste, shortcut: "Ctrl+V", disabled: !clip, onSelect: () => paste() },
      { type: "sep" },
      { label: tr("Importer un fichier ici"), icon: Upload, onSelect: onBrowse },
      { label: tr("Tout sélectionner"), icon: List, shortcut: "Ctrl+A", onSelect: () => { setSelected(new Set(keys)); setAnchor(keys[0] || null); } },
      { type: "sep" },
      { label: view === "grid" ? tr("Affichage en liste") : tr("Affichage en grille"), icon: view === "grid" ? List : LayoutGrid, onSelect: () => changeView(view === "grid" ? "list" : "grid") },
    ];
  }
  function openEntryMenu(e, entry) {
    e.preventDefault(); e.stopPropagation();
    const k = keyOf(entry.kind, entry.data.id);
    if (!selected.has(k)) selectOnly(k);
    const items = menuFor(entry);
    if (items.length) setMenu({ at: { x: e.clientX, y: e.clientY }, items, label: entry.kind === "folder" ? entry.data.name : entry.data.display_name });
  }
  function moreMenu(e, entry) {
    const r = e.currentTarget.getBoundingClientRect();
    const k = keyOf(entry.kind, entry.data.id);
    if (!selected.has(k)) selectOnly(k);
    const items = menuFor(entry);
    if (items.length) setMenu({ at: { x: r.left, y: r.bottom + 4 }, items });
  }
  function treeMenu(e, id) {
    e.preventDefault();
    const items = [
      { label: tr("Ouvrir"), icon: FolderOpen, onSelect: () => go(id) },
      { label: tr("Nouveau sous-dossier"), icon: FolderPlus, onSelect: async () => { const f = await createFolder(id); if (f && id !== (folderId ?? null)) go(id); } },
      { label: tr("Coller dans le dossier"), icon: ClipboardPaste, disabled: !clip, onSelect: () => paste(id) },
    ];
    setMenu({ at: { x: e.clientX, y: e.clientY }, items });
  }

  // ---------- Glisser-déposer ----------
  const dropOk = (target, dt) => {
    const d = getDragging();
    if (d) {
      if (!canDropInto(index, target, d)) return false;
      // Rien à faire si tout est déjà dans la cible
      const sameSpot = d.folders.every((id) => (index.byId.get(id)?.parent_id ?? null) === target) && d.files.every((id) => (files.find((f) => f.id === id)?.folder_id ?? null) === target);
      return !sameSpot;
    }
    return isFileDrag(dt);
  };
  const dropHandlers = (target, { pane = false } = {}) => ({
    onDragEnter: (e) => handleOver(e, target, pane),
    onDragOver: (e) => handleOver(e, target, pane),
    onDragLeave: (e) => { if (!e.currentTarget.contains(e.relatedTarget) && overRef.current === (pane ? "__pane__" : target ?? "__root__")) { overRef.current = null; setOver(null); setHint(null); } },
    onDrop: (e) => handleDrop(e, target),
  });
  function handleOver(e, target, pane) {
    const internal = !!getDragging();
    if (!internal && !isFileDrag(e.dataTransfer)) return;
    if (pane && internal) { return; }
    const ok = dropOk(target, e.dataTransfer);
    e.stopPropagation();
    const id = pane ? "__pane__" : target ?? "__root__";
    if (!ok) { if (internal) e.dataTransfer.dropEffect = "none"; return; }
    e.preventDefault();
    const copy = internal && (e.ctrlKey || e.altKey);
    e.dataTransfer.dropEffect = internal ? (copy ? "copy" : "move") : "copy";
    if (overRef.current !== id) {
      overRef.current = id; setOver(id);
      clearTimeout(expandTimer.current);
      if (target && (index.children.get(target) || []).length) expandTimer.current = setTimeout(() => setExpanded((cur) => new Set([...cur, target])), 700);
    }
    const name = target ? index.byId.get(target)?.name : tr("Mes fichiers");
    const label = internal ? (copy ? tr("Copier vers « {p0} »", { p0: name }) : tr("Déplacer vers « {p0} »", { p0: name })) : tr("Importer dans « {p0} »", { p0: name });
    setHint((h) => (h === label ? h : label));
  }
  function handleDrop(e, target) {
    const internal = getDragging();
    const list = Array.from(e.dataTransfer?.files || []);
    if (!internal && !list.length) return;
    e.preventDefault(); e.stopPropagation();
    clearTimeout(expandTimer.current); overRef.current = null; setOver(null); setHint(null);
    if (internal) {
      if (!dropOk(target, e.dataTransfer)) return;
      const copy = e.ctrlKey || e.altKey;
      setDragging(null);
      if (copy) copyItems(internal, target); else moveItems(internal, target);
    } else onImportFiles(list, target);
  }
  function startDrag(e, entry) {
    const k = keyOf(entry.kind, entry.data.id);
    let list = selectedEntries;
    if (!selected.has(k)) { selectOnly(k); list = [entry]; }
    const items = itemsOf(list.filter(own));
    if (!total(items)) { e.preventDefault(); return; }
    setDragging(items);
    e.dataTransfer.setData(DRAG_TYPE, JSON.stringify(items));
    e.dataTransfer.setData("text/plain", entry.kind === "folder" ? entry.data.name : entry.data.display_name);
    e.dataTransfer.effectAllowed = "copyMove";
    dragImage(e, entry.kind === "folder" ? entry.data.name : entry.data.display_name, total(items));
  }
  function endDrag() { setDragging(null); clearTimeout(expandTimer.current); overRef.current = null; setOver(null); setHint(null); }
  const dnd = useMemo(() => ({ over, handlers: (id) => dropHandlers(id) }), [over, index, files]);

  // ---------- Rectangle de sélection ----------
  function paneDown(e) {
    if (e.button !== 0 || e.pointerType === "touch" || e.target.closest("[data-key],button,input")) return;
    paneRef.current?.focus({ preventScroll: true });
    const start = { x: e.clientX, y: e.clientY }; const base = e.ctrlKey || e.metaKey ? new Set(selected) : new Set();
    if (!(e.ctrlKey || e.metaKey)) { setSelected(new Set()); setAnchor(null); }
    let active = false;
    const move = (ev) => {
      if (!active && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < 5) return;
      active = true;
      const r = { left: Math.min(start.x, ev.clientX), top: Math.min(start.y, ev.clientY), width: Math.abs(ev.clientX - start.x), height: Math.abs(ev.clientY - start.y) };
      setMarquee(r);
      const next = new Set(base);
      paneRef.current?.querySelectorAll("[data-key]").forEach((el) => {
        const b = el.getBoundingClientRect();
        if (b.right > r.left && b.left < r.left + r.width && b.bottom > r.top && b.top < r.top + r.height) next.add(el.getAttribute("data-key"));
      });
      setSelected(next);
    };
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); setMarquee(null); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  }

  // ---------- Clavier ----------
  function onKeyDown(e) {
    if (e.target.closest("input,textarea") || menu || picker.open || details.open) return;
    const mod = e.ctrlKey || e.metaKey; const k = e.key.toLowerCase();
    if (mod && k === "a") { e.preventDefault(); setSelected(new Set(keys)); setAnchor(keys[0] || null); }
    else if (mod && k === "c") { e.preventDefault(); putInClipboard("copy"); }
    else if (mod && k === "x") { e.preventDefault(); putInClipboard("cut"); }
    else if (mod && k === "v") { e.preventDefault(); paste(); }
    else if (mod && e.shiftKey && k === "n") { e.preventDefault(); createFolder(); }
    else if (e.key === "Delete") { e.preventDefault(); deleteEntries(selectedEntries); }
    else if (e.key === "F2") { e.preventDefault(); if (selectedEntries.length === 1 && own(selectedEntries[0])) setRenaming([...selected][0]); }
    else if (e.key === "Enter") { e.preventDefault(); if (selectedEntries.length === 1) activate(selectedEntries[0]); }
    else if (e.key === "Backspace" || (e.altKey && e.key === "ArrowUp")) { e.preventDefault(); goUp(); }
    else if (e.altKey && e.key === "ArrowLeft") { e.preventDefault(); goHist(-1); }
    else if (e.altKey && e.key === "ArrowRight") { e.preventDefault(); goHist(1); }
    else if (e.key === "Escape") { if (clip) { setClipboard(null); setClip(null); } setSelected(new Set()); }
    else if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(e.key) && keys.length) {
      e.preventDefault();
      const rtl = document.documentElement.dir === "rtl";
      let step = 0;
      if (view === "grid") {
        const els = [...(paneRef.current?.querySelectorAll("[data-key]") || [])];
        const perRow = Math.max(1, els.filter((el) => el.offsetTop === els[0]?.offsetTop).length);
        step = e.key === "ArrowDown" ? perRow : e.key === "ArrowUp" ? -perRow : e.key === "ArrowRight" ? (rtl ? -1 : 1) : e.key === "ArrowLeft" ? (rtl ? 1 : -1) : 0;
      } else step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
      const cur = keys.indexOf(anchor ?? [...selected].pop());
      let next = e.key === "Home" ? 0 : e.key === "End" ? keys.length - 1 : cur === -1 ? 0 : Math.max(0, Math.min(keys.length - 1, cur + step));
      if (step === 0 && e.key !== "Home" && e.key !== "End") return;
      const nk = keys[next];
      if (e.shiftKey && anchor) { const a = keys.indexOf(anchor); setSelected(new Set(keys.slice(Math.min(a, next), Math.max(a, next) + 1))); }
      else { setSelected(new Set([nk])); setAnchor(nk); }
      paneRef.current?.querySelector(`[data-key="${CSS.escape(nk)}"]`)?.scrollIntoView({ block: "nearest" });
    }
  }

  function changeView(v) { setView(v); lsSet("revone_ex_view", v); }
  function changeSort(by) {
    const dir = sort.by === by && sort.dir === "asc" ? "desc" : "asc";
    setSort({ by, dir }); lsSet("revone_ex_sort", by); lsSet("revone_ex_dir", dir);
  }
  const sortMenu = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    setMenu({ at: { x: r.left, y: r.bottom + 4 }, label: tr("Trier par"), items: [
      { type: "title", label: tr("Trier par") },
      ...SORTS().map(([id, label]) => ({ label, icon: sort.by === id ? (sort.dir === "asc" ? ArrowUp : ArrowDown) : null, onSelect: () => changeSort(id) })),
    ] });
  };

  // ---------- Agrandissement ----------
  // La section quitte le flux (position fixe) à l'endroit exact où elle se trouvait, puis glisse et s'élargit jusqu'au
  // bord de l'écran ; au retour elle rejoint l'emplacement réservé, qui n'a pas bougé.
  function expand() {
    if (fullMode) return;
    const r = wrapRef.current.getBoundingClientRect();
    setZoom({ phase: "opening", from: { top: r.top, left: r.left, width: r.width, height: r.height }, h: r.height });
    requestAnimationFrame(() => requestAnimationFrame(() => setZoom((z) => (z.phase === "opening" ? { ...z, phase: "full" } : z))));
  }
  function collapse() {
    if (zoom.phase !== "full" && zoom.phase !== "opening") return;
    const r = wrapRef.current.getBoundingClientRect();
    setZoom((z) => ({ ...z, phase: "closing", from: { top: r.top, left: r.left, width: r.width, height: r.height } }));
  }
  useLayoutEffect(() => {
    if (!fullMode) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [fullMode]);
  useEffect(() => {
    if (zoom.phase !== "full") return undefined;
    const onKey = (e) => { if (e.key === "Escape" && !menu && !picker.open && !details.open && !renaming) collapse(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [zoom.phase, menu, picker.open, details.open, renaming]);
  const SLIDE = "560ms cubic-bezier(0.32, 0.72, 0, 1)";
  const sectionStyle = !fullMode ? undefined : {
    position: "fixed", zIndex: 9500, margin: 0, display: "flex", flexDirection: "column",
    ...(zoom.phase === "full" ? { top: 16, left: 16, width: "calc(100vw - 32px)", height: "calc(100dvh - 32px)", borderRadius: 22 } : { ...zoom.from, borderRadius: 20 }),
    transition: `top ${SLIDE}, left ${SLIDE}, width ${SLIDE}, height ${SLIDE}, border-radius ${SLIDE}, box-shadow ${SLIDE}`,
    boxShadow: zoom.phase === "full" ? "0 40px 120px rgba(0,0,0,0.35)" : undefined,
  };

  // ---------- Rendu ----------
  const wide = width >= 760;
  const flags = { date: wide, size: width >= 560, risk: width >= 980 };
  const cols = ["minmax(0,1fr)", flags.date && "150px", flags.size && "90px", flags.risk && "90px", "30px"].filter(Boolean).join(" ");
  const selFiles = selectedEntries.filter((e) => e.kind === "file");
  const selBytes = selFiles.reduce((n, e) => n + (e.data.size_bytes || 0), 0);
  const hasSel = ownSelected.length > 0;
  const empty = entries.length === 0;
  const pieces = path.length > 3 ? [path[0], "gap", ...path.slice(-2)] : path;
  const hidden = path.length > 3 ? path.slice(1, -2) : [];

  return (
    <div ref={wrapRef} style={fullMode ? { height: zoom.h } : undefined}>
      {fullMode && <div aria-hidden onClick={collapse} style={{ position: "fixed", inset: 0, zIndex: 9400, background: "var(--backdrop)", backdropFilter: "blur(10px)", WebkitBackdropFilter: "blur(10px)", opacity: zoom.phase === "full" ? 1 : 0, transition: `opacity ${SLIDE}` }} />}
    <section className="rv-card overflow-hidden" aria-label={tr("Explorateur de fichiers")} style={sectionStyle}
      onTransitionEnd={(e) => { if (e.target === e.currentTarget && zoom.phase === "closing" && e.propertyName === "width") setZoom({ phase: "idle", from: null, h: 0 }); }}>
      {/* Barre de navigation */}
      <div className="flex items-center gap-2 px-3 py-2.5 flex-wrap" style={{ borderBottom: "1px solid var(--separator)" }}>
        <button type="button" className="rv-iconbtn md:hidden" aria-label={tr("Afficher les dossiers")} aria-expanded={treeOpen} onClick={() => setTreeOpen((v) => !v)}><PanelLeft size={16} aria-hidden /></button>
        <div className="flex items-center">
          <button type="button" className="rv-iconbtn" disabled={hist.pos === 0} aria-label={tr("Précédent")} title="Alt+Gauche" onClick={() => goHist(-1)} style={{ opacity: hist.pos === 0 ? 0.35 : 1 }}><ArrowLeft size={16} aria-hidden className="rtl:-scale-x-100" /></button>
          <button type="button" className="rv-iconbtn" disabled={hist.pos >= hist.stack.length - 1} aria-label={tr("Suivant")} title="Alt+Droite" onClick={() => goHist(1)} style={{ opacity: hist.pos >= hist.stack.length - 1 ? 0.35 : 1 }}><ArrowRight size={16} aria-hidden className="rtl:-scale-x-100" /></button>
          <button type="button" className="rv-iconbtn" disabled={!folderId} aria-label={tr("Dossier parent")} title="Retour arrière" onClick={goUp} style={{ opacity: folderId ? 1 : 0.35 }}><ArrowUp size={16} aria-hidden /></button>
        </div>
        <nav aria-label={tr("Chemin")} className="flex items-center min-w-0 flex-1 overflow-x-auto" style={{ background: "var(--fill-input)", borderRadius: 12, padding: "0 6px", height: 38, scrollbarWidth: "none" }}>
          <Crumb id={null} dnd={dnd} onClick={() => go(null)} current={!folderId && !searching}><HardDrive size={14} aria-hidden />{tr("Mes fichiers")}</Crumb>
          {searching && <><Sep /><span className="px-2 font-body text-[13px] whitespace-nowrap" style={{ color: "var(--text-secondary)" }}>{tr("Résultats de la recherche")}</span></>}
          {!searching && pieces.map((f, i) => (f === "gap" ? (
            <span key="gap" className="flex items-center"><Sep />
              <button type="button" className="rv-iconbtn" style={{ width: 26, height: 26 }} aria-label={tr("Dossiers intermédiaires")} onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setMenu({ at: { x: r.left, y: r.bottom + 4 }, items: hidden.map((h) => ({ label: h.name, icon: FolderOpen, onSelect: () => go(h.id) })) }); }}><MoreHorizontal size={14} aria-hidden /></button>
            </span>
          ) : (
            <span key={f.id} className="flex items-center"><Sep /><Crumb id={f.id} dnd={dnd} onClick={() => go(f.id)} current={i === pieces.length - 1}>{f.name}</Crumb></span>
          )))}
        </nav>
        <div className="relative w-full sm:w-56">
          <label htmlFor="files-search" className="sr-only">{tr("Rechercher un fichier")}</label>
          <Search size={14} className="absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: "var(--text-muted)" }} aria-hidden />
          <input id="files-search" type="search" value={search} onChange={(e) => onSearch(e.target.value)} placeholder={tr("Rechercher un fichier")} autoComplete="off"
            className="rv-input" style={{ paddingInlineStart: 34, paddingInlineEnd: search ? 34 : 12, paddingBlock: 8, fontSize: 13 }} />
          {search && <button type="button" onClick={() => onSearch("")} aria-label={tr("Effacer la recherche")} className="absolute end-1.5 top-1/2 -translate-y-1/2 rv-iconbtn" style={{ width: 26, height: 26 }}><X size={13} aria-hidden /></button>}
        </div>
        <button type="button" className="rv-iconbtn relative" style={{ width: 36, height: 36 }} onClick={fullMode ? collapse : expand}
          aria-label={fullMode ? tr("Fermer le plein écran") : tr("Agrandir l'explorateur")} title={fullMode ? tr("Fermer le plein écran") : tr("Agrandir l'explorateur")}>
          <Maximize2 size={16} aria-hidden style={{ position: "absolute", opacity: fullMode ? 0 : 1, transform: fullMode ? "scale(0.5) rotate(-90deg)" : "none", transition: `all ${SLIDE}` }} />
          <X size={18} aria-hidden style={{ position: "absolute", opacity: fullMode ? 1 : 0, transform: fullMode ? "none" : "scale(0.5) rotate(90deg)", transition: `all ${SLIDE}` }} />
        </button>
      </div>

      {/* Barre d'actions */}
      <div className="flex items-center gap-1 px-3 py-2 flex-wrap" style={{ borderBottom: "1px solid var(--separator)" }}>
        <Btn busy={busy} icon={FolderPlus} label={tr("Nouveau dossier")} onClick={() => createFolder()} primary />
        <span style={{ width: 8 }} />
        <Btn busy={busy} icon={Scissors} label={tr("Couper")} onClick={() => putInClipboard("cut")} disabled={!hasSel} />
        <Btn busy={busy} icon={Copy} label={tr("Copier")} onClick={() => putInClipboard("copy")} disabled={!hasSel} />
        <Btn busy={busy} icon={ClipboardPaste} label={tr("Coller")} onClick={() => paste()} disabled={!clip} />
        <Btn busy={busy} icon={Pencil} label={tr("Renommer")} onClick={() => setRenaming([...selected][0])} disabled={selectedEntries.length !== 1 || !own(selectedEntries[0])} />
        <Btn busy={busy} icon={FolderInput} label={tr("Déplacer vers")} onClick={() => openPicker("move")} disabled={!hasSel} />
        <Btn busy={busy} icon={Trash2} label={tr("Supprimer")} onClick={() => deleteEntries(selectedEntries)} disabled={!hasSel} danger />
        <div className="flex-1" />
        {importBusy && <Loader2 size={15} className="animate-spin" style={{ color: "var(--text-muted)" }} aria-label={tr("IMPORT EN COURS")} />}
        <button type="button" className="rv-iconbtn" onClick={sortMenu} aria-label={tr("Trier par")} title={tr("Trier par")}><SlidersHorizontal size={16} aria-hidden /></button>
        <div role="group" aria-label={tr("Affichage")} className="relative inline-flex p-0.5" style={{ background: "var(--fill-input)", borderRadius: 10 }}>
          {/* Pastille qui glisse d'un affichage à l'autre, même courbe iOS que les onglets du menu */}
          <span aria-hidden className="absolute" style={{ top: 2, insetInlineStart: view === "list" ? 2 : 34, width: 32, height: 28, borderRadius: 8, background: "var(--bg-card)", boxShadow: "var(--shadow-sm)", transition: "inset-inline-start 560ms cubic-bezier(0.32, 0.72, 0, 1)" }} />
          {[["list", List, tr("Affichage en liste")], ["grid", LayoutGrid, tr("Affichage en grille")]].map(([id, Icon, label]) => (
            <button key={id} type="button" onClick={() => changeView(id)} aria-pressed={view === id} aria-label={label} title={label}
              className="relative z-10" style={{ width: 32, height: 28, borderRadius: 8, display: "grid", placeItems: "center", color: view === id ? "var(--text-primary)" : "var(--text-muted)", transition: "color 0.3s" }}>
              <Icon size={15} aria-hidden />
            </button>
          ))}
        </div>
      </div>

      <div className="flex" ref={bodyRef} style={fullMode ? { flex: 1, minHeight: 0 } : { minHeight: 420 }}>
        {/* Arborescence */}
        <aside className={`${treeOpen ? "block" : "hidden"} md:block flex-shrink-0 w-full md:w-[236px]`} style={{ background: "var(--bg-surface)", maxHeight: fullMode ? "none" : 640, overflowY: "auto" }}>
          <FolderTree index={index} counts={counts} currentId={folderId ?? null} expanded={expanded} pathIds={pathIds} dnd={dnd} onContext={treeMenu}
            onToggle={(id) => setExpanded((cur) => { const n = new Set(cur); if (n.has(id)) n.delete(id); else n.add(id); return n; })}
            onNavigate={(id) => { go(id); setTreeOpen(false); }} />
        </aside>

        {/* Contenu */}
        <div ref={paneRef} tabIndex={0} role="listbox" aria-multiselectable="true" aria-label={tr("Contenu du dossier")} onKeyDown={onKeyDown} onPointerDown={paneDown}
          onContextMenu={(e) => { if (e.target.closest("[data-key]")) return; e.preventDefault(); setSelected(new Set()); setMenu({ at: { x: e.clientX, y: e.clientY }, items: backgroundMenu() }); }}
          {...dropHandlers(folderId ?? null, { pane: true })}
          className={`relative flex-1 min-w-0 p-3 ${treeOpen ? "hidden md:block" : ""}`} style={{ outline: "none", userSelect: "none", WebkitUserSelect: "none", ...(fullMode ? { overflowY: "auto" } : {}) }}>
          {view === "list" && !empty && (
            <div className="grid items-center gap-3 px-3 pb-1.5 label-tech" style={{ gridTemplateColumns: cols, fontSize: 9.5 }} aria-hidden>
              {[["name", tr("Nom")], flags.date && ["date", tr("Date d'ajout")], flags.size && ["size", tr("Taille")]].filter(Boolean).map(([id, label]) => (
                <button key={id} type="button" tabIndex={-1} onClick={() => changeSort(id)} className="inline-flex items-center gap-1 text-start" style={{ color: sort.by === id ? "var(--text-primary)" : undefined }}>
                  {label}{sort.by === id && (sort.dir === "asc" ? <ArrowUp size={10} /> : <ArrowDown size={10} />)}
                </button>
              ))}
              {flags.risk && <span>{tr("Risque")}</span>}
              <span />
            </div>
          )}

          <motion.div key={`${folderId ?? "root"}|${searching ? "s" : ""}`} initial={reduce ? false : { opacity: 0, x: dirn * 26 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.4, ease: EASE }}>
            {empty ? (
              <div className="py-14 text-center" role="status">
                <div className="inline-block" style={{ filter: "drop-shadow(0 10px 18px rgba(0,0,0,0.14))" }}><FolderGlyph color={searching ? "slate" : "gold"} size={92} open /></div>
                <div className="mt-4 font-display text-[12px] uppercase tracking-[0.15em]" style={{ color: "var(--text-muted)" }}>{searching ? tr("Aucun résultat") : tr("Ce dossier est vide")}</div>
                <p className="mt-2 font-body text-[13px] max-w-sm mx-auto" style={{ color: "var(--text-secondary)" }}>
                  {searching ? tr("Aucun élément ne correspond à « {p0} ».", { p0: search }) : tr("Glissez des fichiers ici, importez un document ou créez un dossier.")}
                </p>
                {!searching && (
                  <div className="mt-5 flex items-center justify-center gap-2 flex-wrap">
                    <button type="button" className="btn-secondary inline-flex items-center gap-2" onClick={() => createFolder()}><FolderPlus size={14} aria-hidden />{tr("NOUVEAU DOSSIER")}</button>
                    <button type="button" className="btn-secondary inline-flex items-center gap-2" onClick={onBrowse}><Upload size={14} aria-hidden />{tr("IMPORTER ICI")}</button>
                  </div>
                )}
                {searching && <button type="button" onClick={() => onSearch("")} className="btn-secondary mt-4">{tr("EFFACER LA RECHERCHE")}</button>}
              </div>
            ) : (
              <div style={view === "grid" ? { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(132px, 1fr))", gap: 4 } : { display: "flex", flexDirection: "column", gap: 2 }}>
                <AnimatePresence initial={false} mode="popLayout">
                  {entries.map((entry, i) => {
                    const k = keyOf(entry.kind, entry.data.id);
                    const isFolder = entry.kind === "folder";
                    const d = getDragging();
                    return (
                      <Item key={k} kind={entry.kind} data={entry.data} view={view} cols={cols} flags={flags} index={i}
                        selected={selected.has(k)} cut={!!clip && clip.mode === "cut" && (isFolder ? clip.folders : clip.files).includes(entry.data.id)}
                        over={isFolder && over === entry.data.id} canDrop={isFolder ? !d || canDropInto(index, entry.data.id, d) : true}
                        renaming={renaming === k} count={isFolder ? counts.get(entry.data.id) || 0 : 0}
                        shared={!isFolder && (!!sharedFileMap[entry.data.id] || !!entry.data._shared)} locationLabel={locationOf(entry)}
                        onMore={(e) => moreMenu(e, entry)} selectionMode={selected.size > 0}
                        onCheck={() => { setSelected((cur) => { const n = new Set(cur); if (n.has(k)) n.delete(k); else n.add(k); return n; }); setAnchor(k); }} onRenameCommit={(v) => commitRename(entry, v)} onRenameCancel={() => setRenaming(null)}
                        handlers={{
                          onClick: (e) => { e.stopPropagation(); clickEntry(e, k); },
                          onDoubleClick: (e) => { e.stopPropagation(); if (!coarse()) activate(entry); },
                          onContextMenu: (e) => openEntryMenu(e, entry),
                          onDragStart: (e) => startDrag(e, entry), onDragEnd: endDrag,
                          ...(isFolder ? dropHandlers(entry.data.id) : {}),
                        }} />
                    );
                  })}
                </AnimatePresence>
              </div>
            )}
          </motion.div>

          {/* Indication de dépôt */}
          <AnimatePresence>
            {hint && (
              <motion.div initial={{ opacity: 0, y: 10, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 6 }} transition={{ duration: 0.24, ease: EASE }}
                className="pointer-events-none absolute start-1/2 bottom-4 -translate-x-1/2 rtl:translate-x-1/2 inline-flex items-center gap-2 font-body text-[13px]"
                style={{ padding: "9px 16px", borderRadius: 999, background: "var(--bg-popover)", color: "var(--text-primary)", boxShadow: "var(--shadow-float)", backdropFilter: "blur(20px)", zIndex: 5 }}>
                <FolderInput size={15} aria-hidden style={{ color: "var(--gold-dark)" }} />{hint}
              </motion.div>
            )}
          </AnimatePresence>
          {over === "__pane__" && <div aria-hidden className="pointer-events-none absolute inset-2" style={{ borderRadius: 16, boxShadow: "inset 0 0 0 2px var(--gold)", background: "var(--gold-subtle)", opacity: 0.55 }} />}
        </div>
      </div>

      {/* Barre d'état */}
      <div className="flex items-center gap-3 px-4 py-2 flex-wrap font-display text-[10px] uppercase tracking-[0.1em]" style={{ borderTop: "1px solid var(--separator)", color: "var(--text-muted)" }} role="status" aria-live="polite">
        <span>{entries.length === 1 ? tr("1 élément") : tr("{p0} éléments", { p0: entries.length })}</span>
        {selected.size > 0 && <span style={{ color: "var(--gold-dark)" }}>{selected.size === 1 ? tr("1 sélectionné") : tr("{p0} sélectionnés", { p0: selected.size })}{selBytes > 0 ? `, ${formatBytes(selBytes)}` : ""}</span>}
        {clip && (
          <span className="inline-flex items-center gap-2" style={{ color: "var(--ice)" }}>
            {clip.mode === "cut" ? tr("{p0} à déplacer", { p0: clip.files.length + clip.folders.length }) : tr("{p0} à copier", { p0: clip.files.length + clip.folders.length })}
            <button type="button" className="underline" onClick={() => { setClipboard(null); setClip(null); }}>{tr("Annuler")}</button>
          </span>
        )}
        <span className="flex-1" />
        <span className="hidden sm:inline">{tr("Contenu chiffré, protection conservée")}</span>
      </div>

      {marquee && <div aria-hidden style={{ position: "fixed", left: marquee.left, top: marquee.top, width: marquee.width, height: marquee.height, background: "var(--gold-subtle)", boxShadow: "inset 0 0 0 1px var(--gold)", borderRadius: 4, zIndex: 9600, pointerEvents: "none" }} />}
      <AnimatePresence>{menu && <ContextMenu key="menu" at={menu.at} items={menu.items} label={menu.label} onClose={closeMenu} />}</AnimatePresence>

      <FolderPicker open={picker.open} mode={picker.mode} index={index} blocked={pickerBlocked} initialId={folderId ?? null} count={total(picker.items)}
        onCreateFolder={(parent) => createFolder(parent ?? null)}
        onClose={() => setPicker((p) => ({ ...p, open: false }))}
        onPick={(target) => { const p = picker; setPicker((v) => ({ ...v, open: false })); if (p.mode === "copy") copyItems(p.items, target); else moveItems(p.items, target); }} />

      <Modal open={details.open} onClose={() => setDetails((d) => ({ ...d, open: false }))} icon={SlidersHorizontal} eyebrow={tr("DÉTAILS DU FICHIER")} title={details.file?.display_name || ""} size="xl">
        {details.file && <div className="[&>div]:!px-0 md:[&>div]:!ps-0"><FileDetails row={details.file} /></div>}
      </Modal>
    </section>
    </div>
  );
}

function Btn({ icon: Icon, label, onClick, disabled, danger, primary, busy }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled || busy} title={label} aria-label={label}
      className={primary ? "btn-primary inline-flex items-center gap-2" : "inline-flex items-center gap-2 rv-press"}
      style={primary ? { padding: "8px 14px" } : { height: 34, padding: "0 10px", borderRadius: 10, color: danger ? "var(--crimson)" : "var(--text-primary)", opacity: disabled ? 0.35 : 1, background: "transparent", fontSize: 12.5 }}
      onMouseEnter={(e) => { if (!primary && !disabled) e.currentTarget.style.background = danger ? "var(--crimson-bg)" : "var(--bg-hover)"; }}
      onMouseLeave={(e) => { if (!primary) e.currentTarget.style.background = "transparent"; }}>
      <Icon size={15} aria-hidden style={primary ? { position: "relative", zIndex: 1 } : undefined} /><span className={primary ? "" : "hidden lg:inline font-body"}>{label}</span>
    </button>
  );
}

function Sep() { return <ChevronRight size={14} aria-hidden className="flex-shrink-0 rtl:-scale-x-100" style={{ color: "var(--text-muted)" }} />; }

// Segment du chemin : cliquable, et zone de dépôt (déposer sur un segment classe dans ce dossier)
function Crumb({ id, dnd, onClick, current, children }) {
  const over = dnd.over === (id ?? "__root__");
  return (
    <button type="button" onClick={onClick} aria-current={current ? "location" : undefined} {...dnd.handlers(id)}
      className="inline-flex items-center gap-1.5 whitespace-nowrap font-body text-[13px]"
      style={{ height: 28, padding: "0 10px", borderRadius: 8, fontWeight: current ? 600 : 400, color: current ? "var(--text-primary)" : "var(--text-secondary)", background: over ? "var(--gold-subtle)" : "transparent", boxShadow: over ? "inset 0 0 0 1.5px var(--gold)" : "none", transition: "background 0.15s" }}>
      {children}
    </button>
  );
}
