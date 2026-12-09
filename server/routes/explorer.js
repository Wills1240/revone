// Explorateur de fichiers : déplacement et copie en lot de fichiers et de dossiers.
// Le classement ne change jamais la protection : un fichier copié pointe vers le même contenu chiffré (une seule
// copie sur disque, effacée quand plus aucun fichier ne la référence), mais reste un document à part entière
// (liens, codes, collaborateurs et journal propres). Les empreintes invisibles ne sont pas reprises : chaque
// copie en recevra de nouvelles à sa première protection.
import { getEntity, insertEntity, updateEntity, selectEntities, tx } from '../db/index.js';
import { badRequest, notFound, unauthorized } from '../http.js';
import {
  ownFolder, checkFolderTarget, isInside, folderDepth, uniqueFolderName, MAX_FOLDER_DEPTH, MAX_FOLDERS,
} from '../policy.js';

const MAX_BATCH = 500;
const lc = (s) => String(s || '').trim().toLowerCase();
const idList = (v) => (Array.isArray(v) ? [...new Set(v.map(String))].slice(0, MAX_BATCH) : []);

// Nom libre dans le dossier cible, à la façon de Windows : « Nom - copie », « Nom - copie (2) »
function freeFileName(user, folderId, wanted, suffix) {
  const taken = new Set(selectEntities('TrackedFile', { created_by_id: user.id }).filter((f) => (f.folder_id || null) === (folderId || null)).map((f) => lc(f.display_name)));
  if (!taken.has(lc(wanted))) return wanted;
  const dot = wanted.lastIndexOf('.');
  const base = dot > 0 ? wanted.slice(0, dot) : wanted; const ext = dot > 0 ? wanted.slice(dot) : '';
  let name = `${base}${suffix}${ext}`; let i = 2;
  while (taken.has(lc(name))) name = `${base}${suffix} (${i++})${ext}`;
  return name.slice(0, 255);
}

function descendantsCount(user, id) {
  let n = 0;
  const walk = (fid) => { n++; for (const ch of selectEntities('Folder', { created_by_id: user.id, parent_id: fid })) walk(ch.id); };
  walk(id);
  return n;
}
function subtreeHeight(user, id) {
  let h = 0;
  const walk = (fid, lvl) => { h = Math.max(h, lvl); for (const ch of selectEntities('Folder', { created_by_id: user.id, parent_id: fid })) walk(ch.id, lvl + 1); };
  walk(id, 1);
  return h;
}

function copyFile(user, file, folderId, sameFolder) {
  return insertEntity('TrackedFile', {
    original_name: file.original_name, display_name: freeFileName(user, folderId, file.display_name, sameFolder ? ' - copie' : ''),
    file_type: file.file_type, size_bytes: file.size_bytes, folder: file.folder || '', folder_id: folderId, file_url: file.file_url,
    tags: file.tags || [], description: file.description || '', template_id: file.template_id || null,
    content_sha256: file.content_sha256 || null, status: 'active', risk_level: 'low', steg_sequence: '', steg_map: [],
  }, user);
}

function copyFolder(user, folder, parentId, sameParent, counters) {
  const created = insertEntity('Folder', {
    name: uniqueFolderName(user, parentId, sameParent ? `${folder.name} - copie` : folder.name), parent_id: parentId, color: folder.color || 'gold',
  }, user);
  counters.folders++;
  for (const f of selectEntities('TrackedFile', { created_by_id: user.id, folder_id: folder.id })) { copyFile(user, f, created.id, false); counters.files++; }
  for (const ch of selectEntities('Folder', { created_by_id: user.id, parent_id: folder.id })) copyFolder(user, ch, created.id, false, counters);
  return created;
}

export function registerExplorerRoutes(r) {
  function parse(ctx) {
    if (!ctx.user) throw unauthorized();
    const body = ctx.body && typeof ctx.body === 'object' ? ctx.body : {};
    const user = ctx.user;
    const target = checkFolderTarget(user, body.target);
    const files = idList(body.file_ids).map((id) => getEntity('TrackedFile', id));
    const folders = idList(body.folder_ids).map((id) => ownFolder(user, id));
    if (files.some((f) => !f || f.created_by_id !== user.id) || folders.some((f) => !f)) throw notFound('Élément introuvable.');
    if (!files.length && !folders.length) throw badRequest('Rien à traiter.');
    return { user, target, files, folders };
  }

  // Déplacer : { file_ids, folder_ids, target } ; target null = racine
  r.post('/api/explorer/move', (ctx) => {
    const { user, target, files, folders } = parse(ctx);
    for (const f of folders) {
      if (target && isInside(user, target, f.id)) throw badRequest('Un dossier ne peut pas être déplacé dans lui-même ou dans un de ses sous-dossiers.');
      if (target && folderDepth(user, target) + subtreeHeight(user, f.id) > MAX_FOLDER_DEPTH) throw badRequest(`Profondeur maximale atteinte (${MAX_FOLDER_DEPTH} niveaux).`);
    }
    let moved = 0;
    tx(() => {
      for (const f of files) { if ((f.folder_id || null) !== target) { updateEntity('TrackedFile', f.id, { folder_id: target }); moved++; } }
      for (const f of folders) {
        if ((f.parent_id || null) !== target) { updateEntity('Folder', f.id, { parent_id: target, name: uniqueFolderName(user, target, f.name, f.id) }); moved++; }
      }
    });
    return { ok: true, moved };
  });

  // Copier : mêmes paramètres ; les dossiers sont copiés avec tout leur contenu
  r.post('/api/explorer/copy', (ctx) => {
    const { user, target, files, folders } = parse(ctx);
    for (const f of folders) {
      if (target && isInside(user, target, f.id)) throw badRequest('Un dossier ne peut pas être copié dans lui-même.');
      if (target && folderDepth(user, target) + subtreeHeight(user, f.id) > MAX_FOLDER_DEPTH) throw badRequest(`Profondeur maximale atteinte (${MAX_FOLDER_DEPTH} niveaux).`);
    }
    const planned = folders.reduce((n, f) => n + descendantsCount(user, f.id), 0);
    if (selectEntities('Folder', { created_by_id: user.id }).length + planned > MAX_FOLDERS) throw badRequest(`Nombre maximal de dossiers atteint (${MAX_FOLDERS}).`);
    const counters = { files: 0, folders: 0 };
    const created = { files: [], folders: [] };
    tx(() => {
      for (const f of files) { created.files.push(copyFile(user, f, target, (f.folder_id || null) === target).id); counters.files++; }
      for (const f of folders) created.folders.push(copyFolder(user, f, target, (f.parent_id || null) === target, counters).id);
    });
    return { ok: true, ...counters, created };
  });
}
