// Outils de l'explorateur : arborescence, chemins, tri, palette des dossiers et presse-papiers.
import { tr } from "@/i18n";

export const MAX_DEPTH = 12;
export const EASE = [0.32, 0.72, 0, 1];
export const DRAG_TYPE = "application/x-revone-items";

// Couleurs de dossier : [face avant, face arrière, reflet]
export const FOLDER_COLORS = {
  gold: ["#e8c46a", "#c9a24a", "#f6e3a8"],
  ice: ["#7fb4e8", "#5a93cf", "#b9d6f3"],
  emerald: ["#5cc79a", "#3da57b", "#a6e3c8"],
  crimson: ["#e87d86", "#cb5862", "#f4b8be"],
  violet: ["#a08cf0", "#7d68d6", "#cfc3f8"],
  slate: ["#9aa4b2", "#76808f", "#c9d0d9"],
};
export const folderColorList = () => [
  ["gold", tr("Or")], ["ice", tr("Bleu glacier")], ["emerald", tr("Émeraude")],
  ["crimson", tr("Carmin")], ["violet", tr("Violet")], ["slate", tr("Ardoise")],
];

export const keyOf = (kind, id) => `${kind}:${id}`;
export const parseKey = (k) => { const i = k.indexOf(":"); return { kind: k.slice(0, i), id: k.slice(i + 1) }; };

// Index de l'arborescence : dossiers par identifiant et enfants par parent (null = racine)
export function buildIndex(folders) {
  const byId = new Map(); const children = new Map();
  for (const f of folders) byId.set(f.id, f);
  for (const f of folders) {
    const parent = f.parent_id && byId.has(f.parent_id) ? f.parent_id : null;
    if (!children.has(parent)) children.set(parent, []);
    children.get(parent).push(f);
  }
  return { byId, children };
}

// Chemin du dossier, de la racine jusqu'à lui (liste de dossiers)
export function pathOf(index, id) {
  const out = []; let cur = id ? index.byId.get(id) : null; let guard = 0;
  while (cur && guard++ <= MAX_DEPTH + 2) { out.unshift(cur); cur = cur.parent_id ? index.byId.get(cur.parent_id) : null; }
  return out;
}

export function descendantIds(index, id) {
  const out = new Set(); const stack = [id];
  while (stack.length) { const cur = stack.pop(); for (const c of index.children.get(cur) || []) { if (!out.has(c.id)) { out.add(c.id); stack.push(c.id); } } }
  return out;
}

// Hauteur du sous-arbre d'un dossier (lui-même compte pour 1)
export function subtreeHeight(index, id) {
  let h = 0;
  const walk = (fid, lvl) => { h = Math.max(h, lvl); for (const c of index.children.get(fid) || []) walk(c.id, lvl + 1); };
  walk(id, 1);
  return h;
}

// Un dossier peut-il recevoir ces éléments ? (pas dans lui-même ni dans un descendant, profondeur bornée)
export function canDropInto(index, targetId, items) {
  if (targetId && !index.byId.has(targetId)) return false;
  const depth = targetId ? pathOf(index, targetId).length : 0;
  for (const fid of items.folders) {
    if (fid === targetId) return false;
    if (targetId && descendantIds(index, fid).has(targetId)) return false;
    if (depth + subtreeHeight(index, fid) > MAX_DEPTH) return false;
  }
  return true;
}

// Nombre de fichiers (directs et dans les sous-dossiers) par dossier
export function countFiles(index, files) {
  const direct = new Map();
  for (const f of files) { const k = f.folder_id || null; direct.set(k, (direct.get(k) || 0) + 1); }
  const total = new Map();
  const walk = (id) => { let n = direct.get(id) || 0; for (const c of index.children.get(id) || []) n += walk(c.id); total.set(id, n); return n; };
  walk(null);
  return total;
}

const collator = typeof Intl !== "undefined" ? new Intl.Collator(undefined, { numeric: true, sensitivity: "base" }) : null;
const cmpText = (a, b) => (collator ? collator.compare(a, b) : String(a).localeCompare(String(b)));

export const SORTS = () => [
  ["name", tr("Nom")], ["date", tr("Date d'ajout")], ["size", tr("Taille")], ["type", tr("Type")],
];

export function extOf(name) {
  const n = String(name || "");
  const i = n.lastIndexOf(".");
  return i > 0 && i < n.length - 1 ? n.slice(i + 1).toLowerCase().slice(0, 5) : "";
}

// Les dossiers passent toujours avant les fichiers, comme dans l'explorateur de Windows
export function sortFolders(list, by, dir) {
  const sign = dir === "desc" ? -1 : 1;
  return [...list].sort((a, b) => {
    if (by === "date") return sign * String(a.created_date).localeCompare(String(b.created_date));
    return sign * cmpText(a.name, b.name);
  });
}
export function sortFiles(list, by, dir) {
  const sign = dir === "desc" ? -1 : 1;
  return [...list].sort((a, b) => {
    if (by === "date") return sign * String(a.created_date).localeCompare(String(b.created_date));
    if (by === "size") return sign * ((a.size_bytes || 0) - (b.size_bytes || 0));
    if (by === "type") return sign * (cmpText(extOf(a.display_name), extOf(b.display_name)) || cmpText(a.display_name, b.display_name));
    return sign * cmpText(a.display_name, b.display_name);
  });
}

export function kindOf(file) {
  const t = String(file.file_type || "");
  const ext = extOf(file.display_name);
  const probe = `${t} ${ext}`;
  if (t.startsWith("image/")) return "image";
  if (t === "application/pdf" || ext === "pdf") return "pdf";
  if (/word|msword|opendocument\.text|\b(docx?|odt|rtf)\b/.test(probe)) return "doc";
  if (/sheet|excel|\b(xlsx?|csv|ods)\b/.test(probe)) return "sheet";
  if (/presentation|powerpoint|\b(pptx?|odp)\b/.test(probe)) return "slides";
  if (t.startsWith("video/")) return "video";
  if (t.startsWith("audio/")) return "audio";
  if (/zip|rar|7z|tar|gzip/.test(probe)) return "archive";
  return "file";
}
const KIND_COLORS = { pdf: "#e0575f", doc: "#4b86d9", sheet: "#3fae7e", slides: "#e08a3c", image: "#9a7be0", video: "#d96aa7", audio: "#d96aa7", archive: "#8a93a1", file: "#8a93a1" };
export const kindColor = (k) => KIND_COLORS[k] || KIND_COLORS.file;

// Presse-papiers de l'explorateur (conservé en mémoire tant que la page reste ouverte)
let clipboard = null; // { mode: "copy" | "cut", files: [], folders: [] }
export const getClipboard = () => clipboard;
export const setClipboard = (c) => { clipboard = c; };

// Glisser-déposer interne : le navigateur interdit de lire les données pendant le survol, les éléments portés
// sont donc gardés ici dès le début du glissement.
let dragging = null; // { files: [], folders: [] }
export const getDragging = () => dragging;
export const setDragging = (d) => { dragging = d; };
export const isFileDrag = (dt) => Array.from(dt?.types || []).includes("Files");

// Nom de fichier : l'extension reste intacte au renommage
export function splitName(name) {
  const i = String(name).lastIndexOf(".");
  return i > 0 ? [name.slice(0, i), name.slice(i)] : [name, ""];
}
