// E-mails déclenchés par l'activité : envoyés en arrière-plan, jamais bloquants, avec limites anti-saturation.
import { userById, findEntity } from '../db/index.js';
import { rateLimit } from '../limits.js';
import { log } from '../logger.js';
import { sendMail } from '../mailer.js';
import { incidentMail, accessRequestMail, inviteAnswerMail, securityMail, contactMail } from './templates.js';
import { adminRecipients } from '../ops.js';

export function deliver(to, mail, replyTo) {
  if (!to) return;
  sendMail({ to, ...mail, replyTo }).catch((e) => log.warn('mail.failed', { type: mail.type, error: e.message }));
}

const safely = (name, fn) => { try { fn(); } catch (e) { log.warn('mail.notify_failed', { name, error: e.message }); } };

export const notifySecurity = (user, event, ip) => safely('security', () => deliver(user.email, securityMail(event, { ip })));

// Incident sur un document : au plus un e-mail par document et par heure
const INCIDENT_MAILS_PER_HOUR = 60;

export const notifyIncident = (link, { title, message, place, geo, device }) => safely('incident', () => {
  const owner = userById(link.config?.owner_user_id || link.created_by_id);
  if (!owner) return;
  if (findEntity('Profile', { created_by_id: owner.id })?.notify_incidents === false) return;
  // Un e-mail par action ; plafond de sécurité pour qu'un acharnement ne sature ni la boîte ni le serveur d'envoi
  if (!rateLimit(`mail:incident:${link.id}`, INCIDENT_MAILS_PER_HOUR, 3600_000).ok) return;
  deliver(owner.email, incidentMail({ fileName: link.config?.display_name || 'Document', title, detail: message, place, geo, device }));
});

export const notifyAccessRequest = (link, { requester, email, kind, message, place, geo }) => safely('access_request', () => {
  const ids = [...new Set([link.config?.owner_user_id || link.created_by_id, ...(link.authorized_approver_ids || [])])].filter(Boolean);
  for (const id of ids) {
    const user = userById(id);
    if (user && rateLimit(`mail:areq:${id}`, 20, 3600_000).ok) deliver(user.email, accessRequestMail({ fileName: link.config?.display_name || 'Document', requester, email, kind, message, place, geo }));
  }
});

export const notifyInviteAnswer = (collab, accepted) => safely('invite_answer', () => {
  const name = [collab.collaborator_first_name, collab.collaborator_last_name].filter(Boolean).join(' ') || collab.collaborator_email;
  deliver(collab.owner_email, inviteAnswerMail({ collaborator: name, fileName: collab.file_display_name, accepted }));
});

export const notifyContact = (m) => safely('contact', () => {
  if (!rateLimit('mail:contact', 20, 3600_000).ok) return;
  for (const to of adminRecipients()) deliver(to, contactMail(m), m.email);
});
