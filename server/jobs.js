// Tâches planifiées internes (une vérification par minute) : ancrage du journal, sauvegarde quotidienne,
// résumé hebdomadaire, purges techniques et surveillance de l'espace disque.
import { config } from './config.js';
import {
  kvGet, kvSet, purgeRateLimits, purgeViewerSessions, purgeExpiredOtps, usersWithActivitySince, ownerActivity, userById,
  findEntity, getEntity, countEntities, db,
} from './db/index.js';
import { createAnchor } from './anchor.js';
import { runBackup, backupConfigured } from './backup.js';
import { sendMail, weeklyDigestMail } from './mailer.js';
import { diskFreeBytes } from './storage.js';
import { notifyAdmins } from './ops.js';
import { INCIDENT_TYPES } from './alertCategory.js';
import { log } from './logger.js';

const MB = 1024 * 1024;
const timers = [];
let busy = new Set();

async function once(name, fn) {
  if (busy.has(name)) return;
  busy.add(name);
  try { await fn(); } catch (e) { log.error(`job.${name}_failed`, { error: e }); } finally { busy.delete(name); }
}

// Semaine ISO (AAAA-Snn) : clé d'unicité du résumé hebdomadaire
export function isoWeek(d = new Date()) {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((t - yearStart) / 86400000 + 1) / 7);
  return `${t.getUTCFullYear()}-S${String(week).padStart(2, '0')}`;
}

export async function sendWeeklyDigests({ force = false } = {}) {
  const week = isoWeek();
  if (!force && kvGet('digest_week') === week) return { sent: 0, skipped: true };
  const since = new Date(Date.now() - 7 * 86400_000).toISOString();
  let sent = 0;
  for (const uid of usersWithActivitySince(since)) {
    const key = `digest:${week}:${uid}`;
    if (!force && kvGet(key)) continue;
    const user = userById(uid);
    if (!user || !user.email_verified) continue;
    const profile = findEntity('Profile', { created_by_id: uid });
    if (profile && profile.weekly_digest === false) continue;
    const rows = ownerActivity(uid, since);
    const views = rows.filter((r) => r.type === 'view' && getEntity('ProtectedLink', r.link_id)?.kind !== 'owner').reduce((n, r) => n + r.n, 0);
    const incidents = rows.filter((r) => INCIDENT_TYPES.has(r.type) || String(r.type).endsWith('_attempt')).reduce((n, r) => n + r.n, 0);
    const byLink = new Map();
    for (const r of rows.filter((x) => x.type === 'view' && getEntity('ProtectedLink', x.link_id)?.kind !== 'owner')) byLink.set(r.link_id, (byLink.get(r.link_id) || 0) + r.n);
    const topDocuments = [...byLink.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3)
      .map(([linkId, n]) => ({ name: getEntity('ProtectedLink', linkId)?.config?.display_name || 'Document', views: n }));
    const pending = countEntities('AccessRequest', { owner_id: uid, status: 'pending' });
    if (!views && !incidents && !pending) continue;
    try {
      await sendMail({ to: user.email, ...weeklyDigestMail({ name: user.full_name || user.email, views, incidents, pending, topDocuments, url: `${config.appUrl}/dashboard` }) });
      kvSet(key, new Date().toISOString());
      sent++;
    } catch (e) { log.warn('digest.mail_failed', { user: uid, error: e.message }); }
  }
  kvSet('digest_week', week);
  db.prepare("DELETE FROM kv WHERE key LIKE 'digest:%' AND key NOT LIKE ?").run(`digest:${week}:%`);
  log.info('digest.sent', { week, sent });
  return { sent, skipped: false };
}

async function checkDisk() {
  const free = diskFreeBytes();
  if (free === null) return;
  if (free < config.diskReserveMb * MB * 2) {
    await notifyAdmins('disk_low', 'Espace disque faible', `Il reste ${Math.round(free / MB)} Mo libres sur le volume des données. Les imports seront refusés sous ${config.diskReserveMb} Mo.`);
  }
}

function tick() {
  const now = new Date();
  // Ancrage du journal
  // Cadence régulière quel que soit l'intervalle (comptée depuis l'origine Unix, pas depuis minuit)
  if (Math.floor(now.getTime() / 60_000) % config.anchor.intervalMinutes === 0) once('anchor', () => createAnchor());
  // Sauvegarde quotidienne
  if (config.backup.hourUtc !== null && backupConfigured() && now.getUTCHours() === config.backup.hourUtc && now.getUTCMinutes() === 0) {
    const today = now.toISOString().slice(0, 10);
    if (kvGet('backup_day') !== today) { kvSet('backup_day', today); once('backup', () => runBackup({ reason: 'scheduled' })); }
  }
  // Résumé hebdomadaire : le lundi à l'heure configurée
  if (now.getUTCDay() === 1 && now.getUTCHours() === config.digestHourUtc && now.getUTCMinutes() < 5) once('digest', () => sendWeeklyDigests());
  // Purges techniques (toutes les heures) et disque (toutes les 10 minutes)
  if (now.getUTCMinutes() === 7) once('purge', async () => {
    const r = { rate_limits: purgeRateLimits(), viewer_sessions: purgeViewerSessions(), otps: purgeExpiredOtps() };
    log.debug('purge.done', r);
  });
  if (now.getUTCMinutes() % 10 === 3) once('disk', checkDisk);
}

export function startJobs() {
  // Alignement sur le début de la minute suivante
  const delay = 60_000 - (Date.now() % 60_000) + 500;
  const first = setTimeout(() => { tick(); const iv = setInterval(tick, 60_000); iv.unref?.(); timers.push(iv); }, delay);
  first.unref?.(); timers.push(first);
  // Premier ancrage peu après le démarrage s'il y a des événements non ancrés
  const initial = setTimeout(() => once('anchor', () => createAnchor()), 15_000);
  initial.unref?.(); timers.push(initial);
}
export function stopJobs() {
  for (const t of timers) { clearTimeout(t); clearInterval(t); }
  timers.length = 0;
  busy = new Set();
}
