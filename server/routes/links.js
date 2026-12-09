// Actions authentifiées sur liens / demandes / collaborateurs (logique sensible côté serveur).
import { getEntity, insertEntity, updateEntity, selectEntities, nowIso, userByEmail, activeLinkSessions, revokeViewerSession, revokeLinkSessions, getViewerSession, chainEvents, lastAnchor } from '../db/index.js';
import { HttpError, badRequest, forbidden, notFound, unauthorized } from '../http.js';
import { hmac, randomCode, randomToken } from '../security.js';
import { rateLimit } from '../limits.js';
import { acceptedCollab, policies } from '../policy.js';
import { config } from '../config.js';
import { sendMail, accessCodeMail, accessRejectedMail, inviteMail, shareMail } from '../mailer.js';
import { deliver } from '../mail/notify.js';
import { verifyChain } from '../events.js';
import { log } from '../logger.js';
import { alertMeta } from '../alertCategory.js';

const lc = (s) => String(s || '').trim().toLowerCase();
export const codeHash = (linkId, code) => hmac(`code:${linkId}:${String(code).trim().toUpperCase()}`);

function canManageLink(user, link) {
  if (!user) return false;
  if (link.created_by_id === user.id) return true;
  const file = getEntity('TrackedFile', link.file_id);
  return !!(file && file.created_by_id === user.id) || !!acceptedCollab(user, link.file_id)?.permissions?.can_protect;
}
export function issueCode({ link, recipient_email = '', scope = 'access', action_type = null, ttl_minutes = 1440, max_uses = 1, request_id = null }) {
  const code = randomCode(8);
  const rec = insertEntity('AccessCode', {
    link_id: link.id, owner_id: link.config?.owner_user_id || link.created_by_id, recipient_email: lc(recipient_email),
    code_hash: codeHash(link.id, code), code_preview: `${code.slice(0, 2)}••${code.slice(-2)}`,
    max_uses, used_count: 0, status: 'active', scope, action_type, request_id,
    expires_at: ttl_minutes > 0 ? new Date(Date.now() + ttl_minutes * 60000).toISOString() : null,
  }, null);
  return { code, record: rec };
}

export function registerLinkRoutes(r) {
  // Code d'accès initial d'un lien (affiché une seule fois à son créateur ; seul le HMAC est stocké)
  r.post('/api/links/:id/codes', (ctx) => {
    if (!ctx.user) throw unauthorized();
    const link = getEntity('ProtectedLink', ctx.params.id); if (!link) throw notFound();
    if (!canManageLink(ctx.user, link)) throw forbidden();
    const ttl = Math.max(0, Math.floor(Number(ctx.body.ttl_minutes ?? link.code_ttl_minutes ?? 1440)));
    const maxUses = Math.min(Math.max(1, Math.floor(Number(ctx.body.max_uses) || link.code_max_uses || 999)), 999);
    const { code, record } = issueCode({ link, recipient_email: ctx.body.recipient_email || link.config?.recipient_email, scope: 'access', ttl_minutes: ttl, max_uses: maxUses });
    return { code, id: record.id, code_preview: record.code_preview, expires_at: record.expires_at };
  });

  // Envoi du lien (+ code) au destinataire par e-mail
  r.post('/api/links/:id/send', async (ctx) => {
    if (!ctx.user) throw unauthorized();
    if (!rateLimit(`send:${ctx.user.id}`, 30, 3600_000).ok) throw new HttpError(429, 'Trop d\'envois. Réessayez plus tard.', 'rate_limited');
    const link = getEntity('ProtectedLink', ctx.params.id); if (!link) throw notFound();
    if (!canManageLink(ctx.user, link)) throw forbidden();
    const to = lc(ctx.body.to || link.config?.recipient_email);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) throw badRequest('Adresse e-mail destinataire invalide.');
    const url = `${config.appUrl}/v/${link.access_token}`;
    const mail = shareMail({ ownerName: ctx.user.full_name || ctx.user.email, fileName: link.config?.display_name || 'Document', url, code: String(ctx.body.code || '').slice(0, 20), message: String(ctx.body.message || '').slice(0, 500) });
    const res = await sendMail({ to, ...mail });
    return { ok: true, delivered: res.delivered, mode: res.mode };
  });

  // Demandes d'accès
  function loadPendingRequest(ctx) {
    if (!ctx.user) throw unauthorized();
    const req = getEntity('AccessRequest', ctx.params.id); if (!req) throw notFound();
    const allowed = req.owner_id === ctx.user.id || (req.authorized_approver_ids || []).includes(ctx.user.id);
    if (!allowed) throw forbidden('Vous n\'êtes pas autorisé à traiter cette demande.');
    if (req.status !== 'pending') throw new HttpError(409, 'Cette demande a déjà été traitée.', 'already_processed');
    const link = getEntity('ProtectedLink', req.link_id); if (!link) throw notFound('Lien supprimé.');
    return { req, link };
  }
  r.post('/api/requests/:id/approve', async (ctx) => {
    const { req, link } = loadPendingRequest(ctx);
    const type = req.request_type || 'access';
    const isAction = type !== 'access';
    const { code, record } = issueCode({
      link, recipient_email: req.requester_email, scope: isAction ? 'action' : 'access', action_type: isAction ? type : null,
      ttl_minutes: isAction ? 1440 : (link.code_ttl_minutes || 1440), max_uses: isAction ? 1 : 3, request_id: req.id,
    });
    updateEntity('AccessRequest', req.id, { status: 'approved', responded_at: nowIso(), responded_by_id: ctx.user.id, issued_code_id: record.id });
    insertEntity('Alert', {
      link_id: link.id, file_id: link.file_id, owner_id: link.config?.owner_user_id || link.created_by_id, authorized_viewer_ids: link.authorized_viewer_ids || [],
      type: 'access_approved', severity: 'info', ...alertMeta('access_approved', 'info'), target_url: '/requests', title: 'Demande approuvée : code émis', is_read: false,
      message: `${req.requester_name || req.requester_email}, ${isAction ? `action « ${type} »` : 'accès au document'} (code ${record.code_preview})`,
    }, ctx.user);
    let emailed = false;
    if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(req.requester_email || '')) {
      try { const m = await sendMail({ to: req.requester_email, ...accessCodeMail({ fileName: link.config?.display_name || 'Document', code, purpose: isAction ? type : 'accès', link: `${config.appUrl}/v/${link.access_token}` }) }); emailed = m.delivered; } catch (e) { log.warn('mail.access_code_failed', { error: e.message }); }
    }
    return { code, emailed, request_id: req.id };
  });
  r.post('/api/requests/:id/reject', (ctx) => {
    const { req, link } = loadPendingRequest(ctx);
    updateEntity('AccessRequest', req.id, { status: 'rejected', responded_at: nowIso(), responded_by_id: ctx.user.id });
    insertEntity('Alert', { link_id: link.id, file_id: link.file_id, owner_id: link.config?.owner_user_id || link.created_by_id, authorized_viewer_ids: link.authorized_viewer_ids || [], type: 'access_rejected', severity: 'info', ...alertMeta('access_rejected', 'info'), target_url: '/requests', title: 'Demande rejetée', is_read: false, message: `${req.requester_name || req.requester_email}` }, ctx.user);
    if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(req.requester_email || '')) deliver(req.requester_email, accessRejectedMail({ fileName: link.config?.display_name || 'Document' }));
    return { ok: true };
  });

  // Collaborateurs
  r.post('/api/collaborators/invite', async (ctx) => {
    const u = ctx.user; if (!u) throw unauthorized();
    if (!rateLimit(`invite:${u.id}`, 40, 3600_000).ok) throw new HttpError(429, 'Trop d\'invitations. Réessayez plus tard.', 'rate_limited');
    const file = getEntity('TrackedFile', ctx.body.file_id);
    if (!file || file.created_by_id !== u.id) throw forbidden('Seul le propriétaire peut inviter des associés.');
    const email = lc(ctx.body.email);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw badRequest('Adresse e-mail invalide.');
    if (email === lc(u.email)) throw badRequest('Vous ne pouvez pas vous inviter vous-même.');
    const dup = selectEntities('DocumentCollaborator', { file_id: file.id }).find((c) => lc(c.collaborator_email) === email && c.status !== 'rejected');
    if (dup) throw new HttpError(409, dup.status === 'accepted' ? 'Cet associé collabore déjà sur ce fichier.' : 'Une invitation est déjà en attente pour cette adresse.', 'duplicate');
    const p = ctx.body.permissions || {};
    const rec = insertEntity('DocumentCollaborator', {
      file_id: file.id, file_display_name: file.display_name, file_url: file.file_url, file_type: file.file_type,
      owner_id: u.id, owner_name: u.full_name || u.email, owner_email: u.email, collaborator_email: email,
      collaborator_first_name: String(ctx.body.first_name || '').slice(0, 80), collaborator_last_name: String(ctx.body.last_name || '').slice(0, 80),
      status: 'pending', permissions: { can_protect: !!p.can_protect, can_approve_requests: !!p.can_approve_requests, can_view_combination: !!p.can_view_combination },
      invitation_token: randomToken(24), invited_at: nowIso(),
    }, u);
    const inviteUrl = `${config.appUrl}/invite/${rec.invitation_token}`;
    let emailed = false;
    try { const m = await sendMail({ to: email, ...inviteMail({ ownerName: u.full_name || u.email, fileName: file.display_name, inviteUrl, permissions: rec.permissions }) }); emailed = m.delivered; } catch (e) { log.warn('mail.invite_failed', { error: e.message }); }
    insertEntity('Alert', { title: 'Invitation envoyée', type: 'collaboration_invite', severity: 'info', ...alertMeta('collaboration_invite', 'info'), target_url: '/files', is_read: false, message: `Invitation envoyée à ${email} pour collaborer sur « ${file.display_name} »`, owner_id: u.id, file_id: file.id, authorized_viewer_ids: [] }, u);
    const invitee = userByEmail(email);
    if (invitee) {
      insertEntity('Alert', { title: 'Vous avez été invité à collaborer', type: 'collaboration_received', severity: 'info', ...alertMeta('collaboration_received', 'info'), target_url: `/invite/${rec.invitation_token}`, is_read: false,
        message: `${u.full_name || u.email} vous invite à collaborer sur « ${file.display_name} »`, owner_id: invitee.id, file_id: null, authorized_viewer_ids: [] }, u);
    }
    return { record: rec, invite_url: inviteUrl, emailed };
  });
  r.post('/api/collaborators/:id/resend', async (ctx) => {
    const u = ctx.user; if (!u) throw unauthorized();
    const c = getEntity('DocumentCollaborator', ctx.params.id);
    if (!c || c.owner_id !== u.id) throw notFound();
    if (c.status !== 'pending') throw badRequest('Cette invitation n\'est plus en attente.');
    const inviteUrl = `${config.appUrl}/invite/${c.invitation_token}`;
    const m = await sendMail({ to: c.collaborator_email, ...inviteMail({ ownerName: c.owner_name, fileName: c.file_display_name, inviteUrl, permissions: c.permissions }) });
    updateEntity('DocumentCollaborator', c.id, { invited_at: nowIso() });
    return { ok: true, emailed: m.delivered, invite_url: inviteUrl };
  });
  // Le collaborateur lit l'invitation par jeton (e-mail du compte requis)
  r.get('/api/collaborators/by-token/:token', (ctx) => {
    if (!ctx.user) throw unauthorized();
    const c = selectEntities('DocumentCollaborator', { invitation_token: ctx.params.token })[0];
    if (!c) throw notFound('Invitation introuvable.');
    if (lc(c.collaborator_email) !== lc(ctx.user.email)) throw new HttpError(403, 'Cette invitation est destinée à une autre adresse e-mail.', 'email_mismatch', { invited_email: c.collaborator_email.replace(/^(.).*(@.*)$/, '$1***$2') });
    return c;
  });

  // Sessions de lecture ouvertes sur un lien (propriétaire et associés autorisés)
  function manageableLink(ctx) {
    if (!ctx.user) throw unauthorized();
    const link = getEntity('ProtectedLink', ctx.params.id); if (!link) throw notFound();
    if (!canManageLink(ctx.user, link)) throw forbidden();
    return link;
  }
  r.get('/api/links/:id/sessions', (ctx) => {
    const link = manageableLink(ctx);
    return activeLinkSessions(link.id).map((s) => ({
      id: s.id, email: s.email, name: s.name, ip: s.ip, device: s.device,
      created_at: new Date(s.created_at).toISOString(), last_seen_at: new Date(s.last_seen_at).toISOString(), expires_at: new Date(s.expires_at).toISOString(),
    }));
  });
  r.post('/api/links/:id/sessions/:sid/revoke', (ctx) => {
    const link = manageableLink(ctx);
    const s = getViewerSession(ctx.params.sid);
    if (!s || s.link_id !== link.id) throw notFound('Session introuvable.');
    revokeViewerSession(s.id, `revoked_by:${ctx.user.id}`);
    log.info('viewer_session.revoked', { link: link.id, session: s.id, by: ctx.user.id });
    return { ok: true };
  });
  r.post('/api/links/:id/sessions/revoke-all', (ctx) => {
    const link = manageableLink(ctx);
    const n = revokeLinkSessions(link.id, `revoked_by:${ctx.user.id}`);
    log.info('viewer_session.revoked_all', { link: link.id, count: n, by: ctx.user.id });
    return { ok: true, revoked: n };
  });

  // Vérification de la chaîne de traçabilité d'un lien (recalcul côté serveur)
  r.get('/api/links/:id/verify', (ctx) => {
    if (!ctx.user) throw unauthorized();
    const link = getEntity('ProtectedLink', ctx.params.id);
    if (!link || !policies.ProtectedLink.read(ctx, link)) throw notFound();
    const events = chainEvents(link.id);
    const result = verifyChain(events);
    const anchor = lastAnchor();
    let anchored = null;
    if (anchor) {
      const head = JSON.parse(anchor.heads).find((h) => h.link_id === link.id);
      anchored = head ? { anchor_id: anchor.id, anchored_at: anchor.created_at, digest: anchor.digest, seq: head.seq } : null;
    }
    return { ...result, link_id: link.id, hash_versions: [...new Set(events.map((e) => e.hash_v || 1))], anchored, verified_at: nowIso() };
  });
}
