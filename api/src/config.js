// Configuration centrale : toutes les valeurs viennent de l'environnement (.env, .env.local ou variables système).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(__dirname, '..');

// Mini-chargeur .env (aucune dépendance). Les variables déjà définies dans l'environnement ont priorité.
function loadEnvFile(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (line.trim().startsWith('#')) continue;
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/i);
    if (!m) continue;
    let v = m[2];
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (process.env[m[1]] === undefined) process.env[m[1]] = v;
  }
}
loadEnvFile(path.join(ROOT, '.env'));
loadEnvFile(path.join(ROOT, '.env.local'));

const env = process.env;
const bool = (v, d = false) => (v === undefined || v === '' ? d : /^(1|true|yes|on)$/i.test(v));
const int = (v, d, { min = 0, max = Number.MAX_SAFE_INTEGER } = {}) => {
  const n = Number.parseInt(String(v ?? ''), 10);
  return Number.isFinite(n) && n >= min && n <= max ? n : d;
};

export const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
const nodeEnv = env.NODE_ENV || 'development';
const isProd = nodeEnv === 'production';
const appUrl = (env.APP_URL || 'http://localhost:5173').replace(/\/$/, '');

export const config = {
  version: VERSION,
  port: int(env.PORT, 3001, { min: 1, max: 65535 }),
  host: env.HOST || '0.0.0.0',
  nodeEnv,
  isProd,
  appUrl,
  // Connexion Google (identifiants créés dans la console Google Cloud). Les adresses de Google ne sont
  // remplaçables qu'hors production, pour les tests automatiques.
  google: {
    clientId: (env.GOOGLE_CLIENT_ID || '').trim(),
    clientSecret: (env.GOOGLE_CLIENT_SECRET || '').trim(),
    redirectUri: (env.GOOGLE_REDIRECT_URI || '').trim() || `${appUrl}/api/auth/google/callback`,
    authUrl: (!isProd && env.GOOGLE_AUTH_URL) || 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: (!isProd && env.GOOGLE_TOKEN_URL) || 'https://oauth2.googleapis.com/token',
  },
  dataDir: path.resolve(ROOT, env.DATA_DIR || 'data'),
  trustProxy: bool(env.TRUST_PROXY, false),
  // Nombre de proxys de confiance devant le serveur (Caddy seul : 1 ; CDN puis Caddy : 2). L'IP du client est lue à
  // cette position en partant de la fin de X-Forwarded-For : les valeurs ajoutées par le client lui-même sont ignorées.
  trustProxyHops: int(env.TRUST_PROXY_HOPS, 1, { min: 1, max: 10 }),
  // Fichiers : taille maximale d'un import, quota par utilisateur (0 = illimité) et réserve disque minimale.
  maxUploadMb: int(env.MAX_FILE_SIZE_MB, 4096, { min: 1 }),
  storageQuotaMb: int(env.STORAGE_QUOTA_MB, 10240),
  diskReserveMb: int(env.DISK_RESERVE_MB, 1024),
  // Administration
  adminEmails: (env.ADMIN_EMAILS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean),
  adminAccessCode: env.ADMIN_ACCESS_CODE || '',
  adminRequireMfa: bool(env.ADMIN_REQUIRE_MFA, isProd),
  secretFromEnv: env.APP_SECRET || '',
  smtp: {
    host: env.SMTP_HOST || '',
    port: int(env.SMTP_PORT, 587, { min: 1, max: 65535 }),
    secure: bool(env.SMTP_SECURE, false), // true = TLS implicite (465)
    user: env.SMTP_USER || '',
    pass: env.SMTP_PASS || '',
    from: env.SMTP_FROM || 'REVONE <no-reply@revone.local>',
  },
  // Sessions
  tokenTtlHours: int(env.TOKEN_TTL_HOURS, 24 * 7, { min: 1 }),
  viewerSessionMinutes: int(env.VIEWER_SESSION_MINUTES, 30, { min: 5, max: 24 * 60 }),
  viewerSessionMaxHours: int(env.VIEWER_SESSION_MAX_HOURS, 8, { min: 1, max: 72 }),
  viewerBindIp: bool(env.VIEWER_BIND_IP, true),
  // Ancrage externe du journal de traçabilité
  anchor: {
    intervalMinutes: int(env.ANCHOR_INTERVAL_MINUTES, 60, { min: 5 }),
    file: env.ANCHOR_FILE ? path.resolve(ROOT, env.ANCHOR_FILE) : '',
    webhookUrl: env.ANCHOR_WEBHOOK_URL || '',
    email: (env.ANCHOR_EMAIL || '').trim(),
  },
  // Sauvegardes chiffrées
  backup: {
    dir: path.resolve(ROOT, env.BACKUP_DIR || 'backups'),
    key: env.BACKUP_KEY || '',
    copyDir: env.BACKUP_COPY_DIR ? path.resolve(ROOT, env.BACKUP_COPY_DIR) : '',
    retention: int(env.BACKUP_RETENTION, 14, { min: 1, max: 365 }),
    // Heure UTC de la sauvegarde quotidienne (2 h par défaut) ; « off » la désactive explicitement.
    hourUtc: (() => { const v = String(env.BACKUP_HOUR_UTC ?? '').trim().toLowerCase(); if (['off', 'non', 'no', '-1'].includes(v)) return null; return v === '' ? 2 : int(v, 2, { min: 0, max: 23 }); })(),
  },
  // E-mails d'activité (résumé hebdomadaire le lundi à l'heure indiquée, UTC)
  digestHourUtc: int(env.DIGEST_HOUR_UTC, 7, { min: 0, max: 23 }),
  logLevel: (env.LOG_LEVEL || (isProd ? 'info' : 'debug')).toLowerCase(),
  geoConsentVersion: '2026-12-1',
  // Géocodage inverse du lieu (pays, ville, commune, quartier, rue) : vide pour le désactiver
  geocoder: { url: env.GEOCODER_URL === undefined ? 'https://nominatim.openstreetmap.org' : String(env.GEOCODER_URL).trim(), userAgent: 'REVONE-Geocoder/1.1' },
};

export const SECRET_MIN_LENGTH = 32;

fs.mkdirSync(config.dataDir, { recursive: true });
fs.mkdirSync(path.join(config.dataDir, 'uploads'), { recursive: true });

// Secret applicatif. En production, il vient OBLIGATOIREMENT de l'environnement (APP_SECRET) : il n'est jamais stocké
// à côté des données, pour qu'une copie du dossier data/ ne suffise pas à déchiffrer les fichiers.
// En développement uniquement, un secret est généré une fois dans data/secret.key.
function loadSecret() {
  if (config.secretFromEnv.length >= SECRET_MIN_LENGTH) return { value: config.secretFromEnv, source: 'env' };
  if (isProd) {
    throw new Error(`APP_SECRET manquant ou trop court (${SECRET_MIN_LENGTH} caractères minimum). Générez-en un avec « npm run secret » et définissez-le dans l'environnement.`);
  }
  const file = path.join(config.dataDir, 'secret.key');
  if (fs.existsSync(file)) return { value: fs.readFileSync(file, 'utf8').trim(), source: 'file' };
  const s = crypto.randomBytes(48).toString('base64url');
  fs.writeFileSync(file, s, { mode: 0o600 });
  return { value: s, source: 'file' };
}
const loaded = loadSecret();
export const SECRET = loaded.value;
export const SECRET_SOURCE = loaded.source;
