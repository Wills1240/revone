// Stockage générique des entités (documents JSON) : CRUD, requêtes compilées en SQL, pagination, notifications de changement.
import { EventEmitter } from 'node:events';
import { db, nowIso } from './connection.js';
import { newId } from '../security.js';
import { compileQuery, compileSort, matchQuery, sortRecords, isValidField } from './query.js';

// Diffusion des changements (création, modification, suppression) vers le temps réel (SSE).
export const changes = new EventEmitter();
changes.setMaxListeners(0);

const META = new Set(['id', 'created_date', 'updated_date', 'created_by', 'created_by_id']);

export function rowToRecord(row) {
  if (!row) return null;
  return { ...JSON.parse(row.data), id: row.id, created_date: row.created_date, updated_date: row.updated_date, created_by: row.created_by, created_by_id: row.created_by_id };
}
const stripMeta = (data) => Object.fromEntries(Object.entries(data || {}).filter(([k]) => !META.has(k)));

const stmt = {
  insert: db.prepare('INSERT INTO entities (id, entity, data, created_by_id, created_by, created_date, updated_date) VALUES (?,?,?,?,?,?,?)'),
  get: db.prepare('SELECT * FROM entities WHERE entity = ? AND id = ?'),
  update: db.prepare('UPDATE entities SET data = ?, updated_date = ? WHERE entity = ? AND id = ?'),
  del: db.prepare('DELETE FROM entities WHERE entity = ? AND id = ?'),
};

function emit(op, entity, record) {
  if (record) changes.emit('change', { op, entity, record });
}

export function insertEntity(entity, data, user) {
  const id = newId(); const now = nowIso();
  stmt.insert.run(id, entity, JSON.stringify(stripMeta(data)), user?.id ?? data?.created_by_id ?? null, user?.email ?? data?.created_by ?? null, now, now);
  const rec = getEntity(entity, id);
  emit('create', entity, rec);
  return rec;
}
export function getEntity(entity, id) {
  if (id === undefined || id === null) return null;
  return rowToRecord(stmt.get.get(entity, String(id)));
}
export function updateEntity(entity, id, patch) {
  const cur = getEntity(entity, id); if (!cur) return null;
  const next = { ...stripMeta(cur), ...stripMeta(patch) };
  stmt.update.run(JSON.stringify(next), nowIso(), entity, String(id));
  const rec = getEntity(entity, id);
  emit('update', entity, rec);
  return rec;
}
export function deleteEntity(entity, id) {
  const cur = getEntity(entity, id);
  const ok = stmt.del.run(entity, String(id)).changes > 0;
  if (ok) emit('delete', entity, cur);
  return ok;
}

// Sélection simple (égalités) : utilisée par la logique serveur, sans pagination.
export function selectEntities(entity, q = {}) {
  const { sql, args, residual } = compileQuery(q);
  const rows = db.prepare(`SELECT * FROM entities WHERE entity = ? AND ${sql} ORDER BY rowid`).all(entity, ...args).map(rowToRecord);
  return residual ? rows.filter((r) => matchQuery(r, q)) : rows;
}
export const findEntity = (entity, q = {}) => selectEntities(entity, q)[0] || null;
export function countEntities(entity, q = {}) {
  const { sql, args, residual } = compileQuery(q);
  if (residual) return selectEntities(entity, q).length;
  return db.prepare(`SELECT COUNT(*) AS n FROM entities WHERE entity = ? AND ${sql}`).get(entity, ...args).n;
}

// Liste paginée avec périmètre d'accès SQL (scope) : { rows, total }.
// scope = { sql, args } fourni par la politique d'accès ; filterFn = vérification finale par enregistrement.
export function listEntities(entity, { query = {}, sort, limit = 1000, offset = 0, scope = null, filterFn = null } = {}) {
  const compiled = compileQuery(query);
  const where = ['entity = ?', compiled.sql];
  const args = [entity, ...compiled.args];
  if (scope) { where.push(`(${scope.sql})`); args.push(...scope.args); }
  const whereSql = where.join(' AND ');
  if (!compiled.residual) {
    const total = db.prepare(`SELECT COUNT(*) AS n FROM entities WHERE ${whereSql}`).get(...args).n;
    const rows = db.prepare(`SELECT * FROM entities WHERE ${whereSql} ORDER BY ${compileSort(sort)} LIMIT ? OFFSET ?`).all(...args, limit, offset).map(rowToRecord);
    return { rows: filterFn ? rows.filter(filterFn) : rows, total };
  }
  // Repli : filtre résiduel en JS (opérateurs non compilables), pagination en mémoire
  let rows = db.prepare(`SELECT * FROM entities WHERE ${whereSql}`).all(...args).map(rowToRecord).filter((r) => matchQuery(r, query));
  if (filterFn) rows = rows.filter(filterFn);
  rows = sortRecords(rows, sort || '-created_date');
  return { rows: rows.slice(offset, offset + limit), total: rows.length };
}

// Suppression en masse par champ de données (cascade). Retourne le nombre de lignes supprimées.
export function deleteWhere(entities, field, value) {
  if (!isValidField(field)) throw new Error(`Champ invalide : ${field}`);
  const list = Array.isArray(entities) ? entities : [entities];
  const ph = list.map(() => '?').join(',');
  return db.prepare(`DELETE FROM entities WHERE entity IN (${ph}) AND json_extract(data, '$.${field}') = ?`).run(...list, value).changes;
}
export function deleteByOwner(entities, userId) {
  const list = Array.isArray(entities) ? entities : [entities];
  const ph = list.map(() => '?').join(',');
  return db.prepare(`DELETE FROM entities WHERE entity IN (${ph}) AND (created_by_id = ? OR json_extract(data, '$.owner_id') = ?)`).run(...list, userId, userId).changes;
}

// Requêtes spécialisées
export function findLinkByToken(token) {
  const row = db.prepare("SELECT * FROM entities WHERE entity = 'ProtectedLink' AND json_extract(data, '$.access_token') = ?").get(String(token));
  return rowToRecord(row);
}
export function lastChainEvent(linkId) {
  const row = db.prepare("SELECT * FROM entities WHERE entity = 'TrackingEvent' AND json_extract(data, '$.link_id') = ? ORDER BY json_extract(data, '$.chain_seq') DESC LIMIT 1").get(linkId);
  return rowToRecord(row);
}
export function chainEvents(linkId) {
  return db.prepare("SELECT * FROM entities WHERE entity = 'TrackingEvent' AND json_extract(data, '$.link_id') = ? ORDER BY json_extract(data, '$.chain_seq') ASC").all(linkId).map(rowToRecord);
}
// Têtes de chaîne de tous les liens (pour l'ancrage externe)
export function chainHeads() {
  return db.prepare(`
    SELECT json_extract(e.data, '$.link_id') AS link_id, json_extract(e.data, '$.chain_seq') AS seq, json_extract(e.data, '$.event_hash') AS hash
    FROM entities e
    JOIN (SELECT json_extract(data, '$.link_id') AS lid, MAX(json_extract(data, '$.chain_seq')) AS mx FROM entities WHERE entity = 'TrackingEvent' GROUP BY lid) m
      ON json_extract(e.data, '$.link_id') = m.lid AND json_extract(e.data, '$.chain_seq') = m.mx
    WHERE e.entity = 'TrackingEvent'
    ORDER BY link_id`).all();
}
export function chainEventAt(linkId, seq) {
  const row = db.prepare("SELECT * FROM entities WHERE entity = 'TrackingEvent' AND json_extract(data, '$.link_id') = ? AND json_extract(data, '$.chain_seq') = ?").get(linkId, seq);
  return rowToRecord(row);
}
export const countAllEvents = () => db.prepare("SELECT COUNT(*) AS n FROM entities WHERE entity = 'TrackingEvent'").get().n;

// Fichier encore référencé par un fichier suivi ou une collaboration ?
export function uploadStillReferenced(url) {
  return !!db.prepare("SELECT 1 FROM entities WHERE entity IN ('TrackedFile','DocumentCollaborator') AND json_extract(data, '$.file_url') = ? LIMIT 1").get(url);
}
export function acceptedCollaborationsForUrl(url) {
  return db.prepare("SELECT * FROM entities WHERE entity = 'DocumentCollaborator' AND json_extract(data, '$.file_url') = ?").all(url).map(rowToRecord);
}

// Statistiques agrégées (administration)
export function platformCounts() {
  const count = (sql, ...a) => db.prepare(sql).get(...a).n;
  const since = new Date(Date.now() - 24 * 3600_000).toISOString();
  return {
    files: count("SELECT COUNT(*) n FROM entities WHERE entity = 'TrackedFile'"),
    links: count("SELECT COUNT(*) n FROM entities WHERE entity = 'ProtectedLink' AND COALESCE(json_extract(data, '$.kind'), '') != 'owner'"),
    active_links: count("SELECT COUNT(*) n FROM entities WHERE entity = 'ProtectedLink' AND COALESCE(json_extract(data, '$.kind'), '') != 'owner' AND COALESCE(json_extract(data, '$.is_revoked'), 0) = 0"),
    alerts: count("SELECT COUNT(*) n FROM entities WHERE entity = 'Alert'"),
    events: count("SELECT COUNT(*) n FROM entities WHERE entity = 'TrackingEvent'"),
    events_24h: count("SELECT COUNT(*) n FROM entities WHERE entity = 'TrackingEvent' AND created_date >= ?", since),
    critical_alerts: count("SELECT COUNT(*) n FROM entities WHERE entity = 'Alert' AND json_extract(data, '$.severity') = 'critical'"),
    pending_requests: count("SELECT COUNT(*) n FROM entities WHERE entity = 'AccessRequest' AND json_extract(data, '$.status') = 'pending'"),
    messages_new: count("SELECT COUNT(*) n FROM entities WHERE entity = 'ContactMessage' AND json_extract(data, '$.status') = 'new'"),
  };
}
export const countFilesOf = (userId) => db.prepare("SELECT COUNT(*) n FROM entities WHERE entity = 'TrackedFile' AND created_by_id = ?").get(userId).n;

// Activité d'un propriétaire sur une période (résumé hebdomadaire, tableau de bord)
export function ownerActivity(userId, sinceIso) {
  const rows = db.prepare(`
    SELECT json_extract(data, '$.event_type') AS type, json_extract(data, '$.link_id') AS link_id, COUNT(*) AS n
    FROM entities WHERE entity = 'TrackingEvent' AND json_extract(data, '$.owner_id') = ? AND created_date >= ?
    GROUP BY type, link_id`).all(userId, sinceIso);
  return rows;
}
export function usersWithActivitySince(sinceIso) {
  return db.prepare("SELECT DISTINCT json_extract(data, '$.owner_id') AS owner_id FROM entities WHERE entity = 'TrackingEvent' AND created_date >= ?").all(sinceIso).map((r) => r.owner_id).filter(Boolean);
}
