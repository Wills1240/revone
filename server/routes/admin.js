// Administration : code d'accès admin (haché, jamais exposé), utilisateurs, quotas, statistiques, journal, sauvegardes, santé.
import {
  kvGet, kvSet, userById, publicUser, listUsers, countFilesOf, countAdmins, updateUser, platformCounts, storageUsedBy,
  storageTotals, countUsers, db, SCHEMA_VERSION,
} from '../db/index.js';
import { HttpError, badRequest, forbidden, notFound } from '../http.js';
import { config } from '../config.js';
import { hmac, safeEqual, encrypt, characterClasses } from '../security.js';
import { limited, rateReset } from '../limits.js';
import { requireUser, requireAdmin, issueAdminGrant, setAdminCookie, clearAdminCookie, ADMIN_GRANT_TTL } from '../auth.js';
import { mailerMode, outbox, getSmtp, sendMail } from '../mailer.js';
import { purgeUser } from '../account.js';
import { createAnchor, verifyAnchors, anchorTargets } from '../anchor.js';
import { listAnchors } from '../db/index.js';
import { diskFreeBytes } from '../storage.js';
import { streamStats, closeStreams } from '../realtime.js';
import { listBackups, runBackup, backupConfigured } from '../backup.js';
import { log } from '../logger.js';

// Deux modes : « insensible à la casse » (Revone123 = REVONE123) ou « sensible » (casse exacte).
export const adminCodeHash = (code, caseSensitive) => (caseSensitive ? hmac(`adminCS:${String(code).trim()}`) : hmac(`admin:${String(code).trim().toUpperCase()}`));
const isCaseSensitive = () => kvGet('admin_code_cs') === '1';
export const checkAdminCode = (code) => safeEqual(kvGet('admin_code_hash') || '', adminCodeHash(code || '', isCaseSensitive()));

export const DEFAULT_ADMIN_CODE = 'Revone123';
export const ADMIN_CODE_RULE = 'Le code doit contenir au moins 10 caractères, sans espace, avec au moins 3 types de caractères (minuscules, majuscules, chiffres, symboles).';
export const adminCodeIssue = (code) => (typeof code !== 'string' || !/^\S{10,64}$/.test(code) || characterClasses(code) < 3 ? ADMIN_CODE_RULE : null);

// Code initial. En production : ADMIN_ACCESS_CODE robuste obligatoire, et le code par défaut n'est jamais accepté.
// En développement : ADMIN_ACCESS_CODE ou, à défaut, Revone123 (migration unique « v2 » des versions précédentes).
export function ensureAdminCode() {
  if (config.isProd) {
    const envCode = config.adminAccessCode;
    const stored = kvGet('admin_code_hash');
    const usesDefault = stored && (safeEqual(stored, adminCodeHash(DEFAULT_ADMIN_CODE, false)));
    if (!stored || usesDefault) {
      const issue = adminCodeIssue(envCode);
      if (issue) throw new Error(`ADMIN_ACCESS_CODE requis en production. ${ADMIN_CODE_RULE}`);
      kvSet('admin_code_hash', adminCodeHash(envCode, true));
      kvSet('admin_code_cs', '1');
      kvSet('admin_code_v', '3');
      log.info('admin.code_initialized', { source: 'ADMIN_ACCESS_CODE' });
    }
    return;
  }
  if (kvGet('admin_code_v') !== '2' && kvGet('admin_code_v') !== '3') {
    const initial = config.adminAccessCode || DEFAULT_ADMIN_CODE;
    const existed = !!kvGet('admin_code_hash');
    kvSet('admin_code_hash', adminCodeHash(initial, false));
    kvSet('admin_code_cs', '0');
    kvSet('admin_code_v', '2');
    log.info(`Code d'accès administrateur ${existed ? 'réinitialisé' : 'initial'} : ${config.adminAccessCode ? '(valeur de ADMIN_ACCESS_CODE)' : DEFAULT_ADMIN_CODE}, modifiable dans Admin, Sécurité`);
  }
}

const MB = 1024 * 1024;

export function registerAdminRoutes(r) {
  r.post('/api/admin/unlock', (ctx) => {
    const u = requireUser(ctx);
    if (u.role !== 'admin') throw forbidden('Réservé aux administrateurs.');
    if (config.adminEmails.length && !config.adminEmails.includes(u.email)) throw forbidden('Ce compte n\'est pas habilité à administrer la plateforme.');
    if (config.adminRequireMfa && !u.mfa_enabled) throw forbidden('Activez la double authentification (Paramètres, Sécurité) avant d\'accéder à l\'administration.', 'mfa_required');
    limited(`adm:${u.id}`, 5, 15 * 60_000);
    if (!checkAdminCode(ctx.body.code)) {
      log.warn('admin.unlock_failed', { user: u.id, ip: ctx.ip });
      throw new HttpError(401, `Code d'accès incorrect. ${isCaseSensitive() ? 'Les majuscules et minuscules comptent.' : 'Majuscules et minuscules sont acceptées.'}`, 'invalid_code');
    }
    rateReset(`adm:${u.id}`);
    const grant = issueAdminGrant(u);
    if (ctx.auth?.via === 'cookie') setAdminCookie(ctx.res, grant);
    log.info('admin.unlocked', { user: u.id, ip: ctx.ip });
    return { grant: ctx.auth?.via === 'cookie' ? undefined : grant, expires_in: ADMIN_GRANT_TTL, expires_at: new Date(Date.now() + ADMIN_GRANT_TTL * 1000).toISOString() };
  });
  r.post('/api/admin/lock', (ctx) => { clearAdminCookie(ctx.res); return { ok: true }; });
  r.get('/api/admin/grant', (ctx) => {
    const u = requireUser(ctx);
    return { active: !!ctx.adminGrant && u.role === 'admin', expires_at: ctx.adminGrant ? new Date(ctx.adminGrant.exp * 1000).toISOString() : null };
  });

  r.post('/api/admin/access-code', (ctx) => {
    requireAdmin(ctx);
    if (!checkAdminCode(ctx.body.current_code)) throw new HttpError(401, 'Code actuel incorrect.', 'invalid_code');
    const next = String(ctx.body.new_code || '').trim();
    const cs = !!ctx.body.case_sensitive;
    const issue = adminCodeIssue(next); if (issue) throw badRequest(issue);
    if (!cs && next.toUpperCase() === DEFAULT_ADMIN_CODE.toUpperCase()) throw badRequest('Ce code est le code par défaut : choisissez-en un autre.');
    kvSet('admin_code_hash', adminCodeHash(next, cs));
    kvSet('admin_code_cs', cs ? '1' : '0');
    kvSet('admin_code_v', '3');
    log.info('admin.code_changed', { by: ctx.user.id, case_sensitive: cs });
    return { ok: true, case_sensitive: cs };
  });
  r.get('/api/admin/access-code/policy', (ctx) => { requireAdmin(ctx); return { case_sensitive: isCaseSensitive(), min: 10, max: 64, rule: ADMIN_CODE_RULE }; });

  r.get('/api/admin/status', (ctx) => {
    requireAdmin(ctx);
    const free = diskFreeBytes();
    return {
      version: config.version, schema: SCHEMA_VERSION, node: process.version, uptime_s: Math.round(process.uptime()), env: config.nodeEnv,
      mailer: mailerMode(), has_admin_code: !!kvGet('admin_code_hash'), admin_mfa_required: config.adminRequireMfa,
      disk_free_bytes: free, disk_reserve_bytes: config.diskReserveMb * MB, storage: storageTotals(),
      realtime: streamStats(), anchor_targets: anchorTargets(), backup: { configured: backupConfigured(), dir: config.backup.dir, schedule_hour_utc: config.backup.hourUtc },
      memory_mb: Math.round(process.memoryUsage().rss / MB),
    };
  });

  r.get('/api/admin/users', (ctx) => {
    requireAdmin(ctx);
    return listUsers().map((u) => ({ ...publicUser(u), files_count: countFilesOf(u.id), storage_used_bytes: storageUsedBy(u.id) }));
  });
  r.put('/api/admin/users/:id', (ctx) => {
    const me = requireAdmin(ctx);
    const target = userById(ctx.params.id); if (!target) throw notFound();
    const patch = {}; let bump = false;
    if ('role' in ctx.body) {
      const role = ctx.body.role;
      if (!['admin', 'user'].includes(role)) throw badRequest('Rôle invalide.');
      if (target.id === me.id) throw badRequest('Vous ne pouvez pas modifier votre propre rôle.');
      if (role === 'admin' && config.adminEmails.length && !config.adminEmails.includes(target.email)) throw badRequest('Cet e-mail ne figure pas dans ADMIN_EMAILS : il ne peut pas devenir administrateur.');
      patch.role = role; bump = role !== target.role;
    }
    if ('storage_quota_mb' in ctx.body) {
      const q = ctx.body.storage_quota_mb;
      if (q === null || q === '') patch.storage_quota_mb = null;
      else {
        const n = Number(q);
        if (!Number.isInteger(n) || n < 0 || n > 10_000_000) throw badRequest('Quota invalide (en Mo, 0 = illimité).');
        patch.storage_quota_mb = n;
      }
    }
    if (!Object.keys(patch).length) throw badRequest('Aucune modification.');
    const updated = updateUser(target.id, patch, { bumpTokenVersion: bump });
    if (bump) closeStreams(target.id);
    log.info('admin.user_updated', { by: me.id, target: target.id, fields: Object.keys(patch) });
    return publicUser(updated);
  });
  r.delete('/api/admin/users/:id', async (ctx) => {
    const me = requireAdmin(ctx);
    const target = userById(ctx.params.id); if (!target) throw notFound();
    if (target.id === me.id) throw badRequest('Vous ne pouvez pas supprimer votre propre compte ici : utilisez Paramètres, Mon compte.');
    if (target.role === 'admin' && countAdmins() <= 1) throw badRequest('Impossible de supprimer le dernier administrateur.');
    const summary = await purgeUser(target.id);
    closeStreams(target.id);
    log.info('admin.user_deleted', { by: me.id, target: target.id, ...summary });
    return { ok: true, deleted: summary };
  });

  // Statistiques agrégées de la plateforme (sans exposer le contenu privé des utilisateurs)
  r.get('/api/admin/stats', (ctx) => {
    requireAdmin(ctx);
    return { users: countUsers(), admins: countAdmins(), ...platformCounts(), storage: storageTotals() };
  });

  // ── Ancrage externe du journal ─────────────────────────────────────────────
  r.get('/api/admin/anchors', (ctx) => {
    requireAdmin(ctx);
    return { targets: anchorTargets(), anchors: listAnchors(100).map((a) => ({ ...a, heads: undefined, published: JSON.parse(a.published || '{}') })) };
  });
  r.post('/api/admin/anchors', async (ctx) => {
    requireAdmin(ctx);
    limited(`anchor:${ctx.user.id}`, 10, 600_000);
    const { created, anchor } = await createAnchor({ force: true });
    return { created, anchor: anchor ? { ...anchor, heads: undefined, published: JSON.parse(anchor.published || '{}') } : null };
  });
  r.get('/api/admin/anchors/verify', (ctx) => { requireAdmin(ctx); return verifyAnchors(); });

  // ── Sauvegardes chiffrées ──────────────────────────────────────────────────
  r.get('/api/admin/backups', (ctx) => { requireAdmin(ctx); return { configured: backupConfigured(), backups: listBackups() }; });
  r.post('/api/admin/backups', async (ctx) => {
    requireAdmin(ctx);
    if (!backupConfigured()) throw badRequest('Sauvegardes non configurées : définissez BACKUP_KEY (32 caractères minimum).', 'backup_not_configured');
    limited(`backup:${ctx.user.id}`, 6, 3600_000);
    const result = await runBackup({ reason: `manual:${ctx.user.id}` });
    return result;
  });

  // ── SMTP configurable depuis l'administration ─────────────────────────────
  const smtpView = () => { const c = getSmtp(); return { host: c.host, port: c.port, secure: !!c.secure, user: c.user, from: c.from, has_password: !!c.pass, source: c.source, mode: mailerMode() }; };
  r.get('/api/admin/smtp', (ctx) => { requireAdmin(ctx); return smtpView(); });
  r.put('/api/admin/smtp', (ctx) => {
    requireAdmin(ctx);
    const b = ctx.body;
    if (!b.host) { kvSet('smtp', ''); return smtpView(); } // hôte vide = retour à la configuration .env / mode console
    if (!/^[A-Za-z0-9.-]+$/.test(String(b.host))) throw badRequest('Hôte SMTP invalide.');
    const port = Number(b.port); if (!Number.isInteger(port) || port < 1 || port > 65535) throw badRequest('Port invalide.');
    const from = String(b.from || '').trim() || config.smtp.from;
    if (/[\r\n]/.test(from) || from.length > 200) throw badRequest('Expéditeur invalide.');
    const prev = (() => { try { return JSON.parse(kvGet('smtp') || '{}'); } catch { return {}; } })();
    const pass = b.pass === undefined || b.pass === '••••••••' ? prev.pass || '' : encrypt(String(b.pass));
    kvSet('smtp', JSON.stringify({ host: String(b.host).trim(), port, secure: !!b.secure, user: String(b.user || '').trim(), pass, from }));
    log.info('admin.smtp_updated', { by: ctx.user.id, host: String(b.host).trim(), port });
    return smtpView();
  });
  r.post('/api/admin/smtp/test', async (ctx) => {
    requireAdmin(ctx);
    limited(`smtptest:${ctx.user.id}`, 10, 600_000, 'Trop de tests. Patientez quelques minutes.');
    const to = String(ctx.body.to || ctx.user.email).trim();
    try {
      const res = await sendMail({ to, subject: 'REVONE — test SMTP', text: 'Si vous lisez ce message, la configuration SMTP de REVONE fonctionne.' });
      return { ok: true, delivered: res.delivered, mode: res.mode };
    } catch (e) { throw new HttpError(502, `Échec d'envoi SMTP : ${e.message}`, 'smtp_failed'); }
  });

  // ── Santé (supervision externe) ────────────────────────────────────────────
  // /api/health/live : le processus répond. /api/health : base accessible et disque au-dessus de la réserve.
  r.get('/api/health/live', () => ({ ok: true }));
  r.get('/api/health', (ctx) => {
    let dbOk = true;
    try { db.prepare('SELECT 1').get(); } catch { dbOk = false; }
    const free = diskFreeBytes();
    const diskOk = free === null || free >= config.diskReserveMb * MB;
    const ok = dbOk && diskOk;
    if (!ok) ctx.res.statusCode = 503;
    const body = { ok, version: config.version, time: new Date().toISOString(), checks: { database: dbOk ? 'ok' : 'error', disk: diskOk ? 'ok' : 'low' }, mailer: mailerMode() };
    if (!ok) { ctx.res.writeHead(503, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); ctx.res.end(JSON.stringify(body)); return 'raw'; }
    return body;
  });
  // Informations publiques nécessaires à l'interface (aucune donnée sensible)
  r.get('/api/meta', () => ({ version: config.version, max_upload_bytes: config.maxUploadMb * MB, consent_version: config.geoConsentVersion }));
  if (!config.isProd) r.get('/api/dev/outbox', () => ({ mailer: mailerMode(), messages: [...outbox].reverse() }));
}
