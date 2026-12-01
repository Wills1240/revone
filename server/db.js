// Couche de données : SQLite embarqué (module natif node:sqlite, Node >= 22.13) — aucune dépendance npm.
import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import { config } from './config.js';
import { newId } from './security.js';

export const db = new DatabaseSync(path.join(config.dataDir, 'revone.db'));
db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user',
  email_verified INTEGER NOT NULL DEFAULT 0,
  totp_secret TEXT,
  mfa_enabled INTEGER NOT NULL DEFAULT 0,
  pending_totp_secret TEXT,
  backup_codes TEXT,
  failed_logins INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT,
  token_version INTEGER NOT NULL DEFAULT 0,
  last_login TEXT,
  created_date TEXT NOT NULL,
  updated_date TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS otps (
  email TEXT NOT NULL,
  kind TEXT NOT NULL,             -- 'verify' | 'reset'
  code_hash TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_date TEXT NOT NULL,
  PRIMARY KEY (email, kind)
);

CREATE TABLE IF NOT EXISTS entities (
  id TEXT PRIMARY KEY,
  entity TEXT NOT NULL,
  data TEXT NOT NULL,
  created_by_id TEXT,
  created_by TEXT,
  created_date TEXT NOT NULL,
  updated_date TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_entities_entity ON entities(entity, created_date);
CREATE INDEX IF NOT EXISTS idx_entities_owner ON entities(entity, created_by_id);
CREATE INDEX IF NOT EXISTS idx_entities_link ON entities(entity, json_extract(data, '$.link_id'));
CREATE INDEX IF NOT EXISTS idx_entities_file ON entities(entity, json_extract(data, '$.file_id'));
CREATE INDEX IF NOT EXISTS idx_entities_token ON entities(entity, json_extract(data, '$.access_token'));

CREATE TABLE IF NOT EXISTS uploads (
  id TEXT PRIMARY KEY,
  owner_id TEXT,
  name TEXT NOT NULL,
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,
  is_public INTEGER NOT NULL DEFAULT 0,
  created_date TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS kv (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`);

export const nowIso = () => new Date().toISOString();

// ── Entités génériques ──────────────────────────────────────────────────────
const META = new Set(['id', 'created_date', 'updated_date', 'created_by', 'created_by_id']);

function rowToRecord(row) {
  if (!row) return null;
  return { ...JSON.parse(row.data), id: row.id, created_date: row.created_date, updated_date: row.updated_date, created_by: row.created_by, created_by_id: row.created_by_id };
}
const stripMeta = (data) => Object.fromEntries(Object.entries(data || {}).filter(([k]) => !META.has(k)));

export function insertEntity(entity, data, user) {
  const id = newId(); const now = nowIso();
  db.prepare('INSERT INTO entities (id, entity, data, created_by_id, created_by, created_date, updated_date) VALUES (?,?,?,?,?,?,?)')
    .run(id, entity, JSON.stringify(stripMeta(data)), user?.id ?? data?.created_by_id ?? null, user?.email ?? data?.created_by ?? null, now, now);
  return getEntity(entity, id);
}
export function getEntity(entity, id) {
  return rowToRecord(db.prepare('SELECT * FROM entities WHERE entity = ? AND id = ?').get(entity, String(id)));
}
export function updateEntity(entity, id, patch) {
  const cur = getEntity(entity, id); if (!cur) return null;
  const next = { ...stripMeta(cur), ...stripMeta(patch) };
  db.prepare('UPDATE entities SET data = ?, updated_date = ? WHERE entity = ? AND id = ?').run(JSON.stringify(next), nowIso(), entity, String(id));
  return getEntity(entity, id);
}
export function deleteEntity(entity, id) {
  return db.prepare('DELETE FROM entities WHERE entity = ? AND id = ?').run(entity, String(id)).changes > 0;
}

// Sélection brute avec pré-filtre SQL sur les égalités simples (champs de données ou colonnes méta).
export function selectEntities(entity, q = {}) {
  const where = ['entity = ?']; const args = [entity];
  for (const [k, v] of Object.entries(q || {})) {
    if (v === null || typeof v === 'object' || typeof v === 'undefined' || k.startsWith('$')) continue;
    if (['id', 'created_by_id', 'created_by'].includes(k)) { where.push(`${k} = ?`); args.push(String(v)); }
    else if (/^[a-z_][a-z0-9_]*$/i.test(k) && ['string', 'number'].includes(typeof v)) {
      // égalité scalaire ; les champs tableaux sont traités en JS (appartenance)
      where.push(`(json_extract(data, '$.${k}') = ? OR json_type(data, '$.${k}') = 'array')`); args.push(v);
    }
  }
  return db.prepare(`SELECT * FROM entities WHERE ${where.join(' AND ')}`).all(...args).map(rowToRecord);
}

// ── Filtrage de type Mongo (sous-ensemble) ──────────────────────────────────
const eq = (a, b) => (Array.isArray(a) ? a.includes(b) || JSON.stringify(a) === JSON.stringify(b) : a === b || (a == null && b == null));
export function matchQuery(rec, q) {
  if (!q || typeof q !== 'object') return true;
  for (const [k, cond] of Object.entries(q)) {
    if (k === '$or') { if (!cond.some((c) => matchQuery(rec, c))) return false; continue; }
    if (k === '$and') { if (!cond.every((c) => matchQuery(rec, c))) return false; continue; }
    const field = k.startsWith('data.') ? k.slice(5) : k;
    const val = rec[field];
    if (cond !== null && typeof cond === 'object' && !Array.isArray(cond)) {
      for (const [op, arg] of Object.entries(cond)) {
        switch (op) {
          case '$in': if (!(Array.isArray(val) ? val.some((x) => arg.includes(x)) : arg.includes(val))) return false; break;
          case '$nin': if (Array.isArray(val) ? val.some((x) => arg.includes(x)) : arg.includes(val)) return false; break;
          case '$ne': if (eq(val, arg)) return false; break;
          case '$gt': if (!(val > arg)) return false; break;
          case '$gte': if (!(val >= arg)) return false; break;
          case '$lt': if (!(val < arg)) return false; break;
          case '$lte': if (!(val <= arg)) return false; break;
          case '$exists': if ((val !== undefined && val !== null) !== !!arg) return false; break;
          default: return false;
        }
      }
    } else if (!eq(val, cond)) return false;
  }
  return true;
}
export function sortRecords(list, sort) {
  if (!sort || typeof sort !== 'string') return list;
  const desc = sort.startsWith('-'); const f = sort.replace(/^[-+]/, '');
  return [...list].sort((a, b) => {
    const x = a[f], y = b[f];
    if (x === y) return 0; if (x == null) return 1; if (y == null) return -1;
    return (x < y ? -1 : 1) * (desc ? -1 : 1);
  });
}

// ── Utilisateurs ────────────────────────────────────────────────────────────
export const userByEmail = (email) => db.prepare('SELECT * FROM users WHERE email = ?').get(String(email).trim().toLowerCase());
export const userById = (id) => db.prepare('SELECT * FROM users WHERE id = ?').get(String(id));
export function publicUser(u) {
  if (!u) return null;
  return { id: u.id, email: u.email, full_name: u.full_name, role: u.role, email_verified: !!u.email_verified, mfa_enabled: !!u.mfa_enabled, created_date: u.created_date, updated_date: u.updated_date, last_login: u.last_login };
}

// Transaction synchrone
export function tx(fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
}

export const kvGet = (k) => db.prepare('SELECT value FROM kv WHERE key = ?').get(k)?.value ?? null;
export const kvSet = (k, v) => db.prepare('INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(k, v);
