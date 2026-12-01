// Configuration centrale — toutes les valeurs viennent de l'environnement (.env ou variables système).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(__dirname, '..');

// Mini-chargeur .env (aucune dépendance). Les variables déjà définies ont priorité.
function loadEnvFile(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/i);
    if (!m || line.trim().startsWith('#')) continue;
    let v = m[2];
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (process.env[m[1]] === undefined) process.env[m[1]] = v;
  }
}
loadEnvFile(path.join(ROOT, '.env'));
loadEnvFile(path.join(ROOT, '.env.local'));

const env = process.env;
const bool = (v, d = false) => (v === undefined || v === '' ? d : /^(1|true|yes|on)$/i.test(v));

export const config = {
  port: Number(env.PORT || 3001),
  host: env.HOST || '0.0.0.0',
  nodeEnv: env.NODE_ENV || 'development',
  isProd: (env.NODE_ENV || 'development') === 'production',
  appUrl: (env.APP_URL || 'http://localhost:5173').replace(/\/$/, ''),
  dataDir: path.resolve(ROOT, env.DATA_DIR || 'data'),
  trustProxy: bool(env.TRUST_PROXY, false),
  maxUploadMb: Number(env.MAX_FILE_SIZE_MB || 4096), // 4 Go par défaut (l'ancienne variable MAX_UPLOAD_MB est volontairement ignorée)
  adminEmails: (env.ADMIN_EMAILS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean),
  adminAccessCode: env.ADMIN_ACCESS_CODE || '',
  secretFromEnv: env.APP_SECRET || '',
  smtp: {
    host: env.SMTP_HOST || '',
    port: Number(env.SMTP_PORT || 587),
    secure: bool(env.SMTP_SECURE, false), // true = TLS implicite (465)
    user: env.SMTP_USER || '',
    pass: env.SMTP_PASS || '',
    from: env.SMTP_FROM || 'REVONE <no-reply@revone.local>',
  },
  tokenTtlHours: Number(env.TOKEN_TTL_HOURS || 24 * 7),
};

fs.mkdirSync(config.dataDir, { recursive: true });
fs.mkdirSync(path.join(config.dataDir, 'uploads'), { recursive: true });

// Secret applicatif : variable d'env, sinon généré une fois et conservé dans data/secret.key (chmod 600).
function loadSecret() {
  if (config.secretFromEnv && config.secretFromEnv.length >= 32) return config.secretFromEnv;
  const file = path.join(config.dataDir, 'secret.key');
  if (fs.existsSync(file)) return fs.readFileSync(file, 'utf8').trim();
  const s = crypto.randomBytes(48).toString('base64url');
  fs.writeFileSync(file, s, { mode: 0o600 });
  return s;
}
export const SECRET = loadSecret();
