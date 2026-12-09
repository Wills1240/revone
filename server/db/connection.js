// Connexion SQLite (better-sqlite3, moteur stable) et migrations versionnées (PRAGMA user_version).
// Toute la couche SQL vit dans server/db/ : les routes n'écrivent jamais de requête, ce qui prépare un passage à PostgreSQL.
import Database from 'better-sqlite3';
import path from 'node:path';
import { config } from '../config.js';

export const DB_FILE = path.join(config.dataDir, 'revone.db');
export const db = new Database(DB_FILE);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.pragma('busy_timeout = 5000');
db.pragma('synchronous = NORMAL');

export const nowIso = () => new Date().toISOString();

const hasColumn = (table, column) => db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === column);
const addColumn = (table, column, decl) => { if (!hasColumn(table, column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${decl}`); };

// Chaque migration est appliquée une seule fois, dans une transaction. Ne jamais modifier une migration publiée :
// en ajouter une nouvelle.
const MIGRATIONS = [
  // 1 : schéma historique (identique à la version 1.0, idempotent pour les bases existantes)
  () => db.exec(`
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
      kind TEXT NOT NULL,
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
  `),
  // 2 : chiffrement des fichiers, quotas, limites persistantes, sessions de lecture, ancrage du journal
  () => {
    addColumn('uploads', 'enc_alg', 'TEXT');
    addColumn('uploads', 'enc_key', 'TEXT');
    addColumn('uploads', 'sha256', 'TEXT');
    addColumn('users', 'storage_quota_mb', 'INTEGER');
    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_uploads_owner ON uploads(owner_id);
      CREATE INDEX IF NOT EXISTS idx_entities_owner_id ON entities(entity, json_extract(data, '$.owner_id'));
      CREATE INDEX IF NOT EXISTS idx_entities_seq ON entities(entity, json_extract(data, '$.link_id'), json_extract(data, '$.chain_seq'));
      CREATE TABLE IF NOT EXISTS rate_limits (
        key TEXT PRIMARY KEY,
        count INTEGER NOT NULL,
        reset_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_rate_limits_reset ON rate_limits(reset_at);
      CREATE TABLE IF NOT EXISTS viewer_sessions (
        id TEXT PRIMARY KEY,
        link_id TEXT NOT NULL,
        email TEXT,
        name TEXT,
        ip TEXT NOT NULL,
        ua_hash TEXT NOT NULL,
        device TEXT,
        consent_version TEXT,
        created_at INTEGER NOT NULL,
        last_seen_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        revoked_at INTEGER,
        revoked_reason TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_viewer_sessions_link ON viewer_sessions(link_id, expires_at);
      CREATE TABLE IF NOT EXISTS anchors (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        created_at TEXT NOT NULL,
        prev_digest TEXT NOT NULL,
        digest TEXT NOT NULL,
        heads TEXT NOT NULL,
        links_count INTEGER NOT NULL,
        events_count INTEGER NOT NULL,
        published TEXT NOT NULL DEFAULT '{}'
      );
    `);
  },
  // Connexion Google : identifiant du compte Google lié à l'utilisateur
  () => {
    addColumn('users', 'google_sub', 'TEXT');
    db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_sub ON users(google_sub) WHERE google_sub IS NOT NULL');
  },
];

export const SCHEMA_VERSION = MIGRATIONS.length;

export function migrate() {
  const current = db.pragma('user_version', { simple: true });
  if (current > MIGRATIONS.length) {
    throw new Error(`Base de données en version ${current}, plus récente que ce serveur (${MIGRATIONS.length}). Mettez REVONE à jour.`);
  }
  for (let v = current; v < MIGRATIONS.length; v++) {
    db.transaction(() => {
      MIGRATIONS[v]();
      db.pragma(`user_version = ${v + 1}`);
    }).immediate();
  }
  return { from: current, to: MIGRATIONS.length };
}
migrate();

// Transaction synchrone (imbriquable : better-sqlite3 utilise des points de sauvegarde)
export function tx(fn) {
  return db.transaction(fn).immediate();
}

export function closeDb() {
  try { db.pragma('wal_checkpoint(TRUNCATE)'); } catch { /* base déjà fermée */ }
  try { db.close(); } catch { /* idem */ }
}
