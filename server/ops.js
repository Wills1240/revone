// Alertes d'exploitation adressées aux administrateurs (e-mail), avec anti-répétition persistante.
import { config } from './config.js';
import { kvGet, kvSet, listAdminEmails } from './db/index.js';
import { sendMail, opsAlertMail } from './mailer.js';
import { log } from './logger.js';

export function adminRecipients() {
  return [...new Set([...config.adminEmails, ...listAdminEmails()])].filter((e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e));
}

export async function notifyAdmins(key, title, details, windowMs = 6 * 3600_000) {
  const kvKey = `ops_alert:${key}`;
  const last = Number(kvGet(kvKey) || 0);
  if (Date.now() - last < windowMs) return false;
  kvSet(kvKey, String(Date.now()));
  log.error('ops.alert', { key, title, details });
  const mail = opsAlertMail({ title, details });
  for (const to of adminRecipients()) {
    try { await sendMail({ to, ...mail }); } catch (e) { log.error('ops.alert_mail_failed', { to, error: e }); }
  }
  return true;
}
