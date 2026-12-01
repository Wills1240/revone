// Règles d'accès par entité (équivalent des « RLS ») + validation/assainissement des écritures.
// Principe : tout ce qui touche à des secrets (codes d'accès, jetons de lien, événements chaînés,
// clés de paiement, code admin) passe par des endpoints serveur dédiés — jamais par le CRUD générique.
import { selectEntities, getEntity, userById, insertEntity, matchQuery } from './db.js';
import { HttpError, badRequest, forbidden } from './http.js';
import { encrypt, decrypt, randomToken } from './security.js';
import { alertMeta } from './alertCategory.js';

const lc = (s) => String(s || '').trim().toLowerCase();
const isOwner = (u, r) => !!u && r.created_by_id === u.id;
export const FILE_URL_RE = /^\/api\/files\/[a-f0-9]{24}$/;

export function acceptedCollab(user, fileId) {
  if (!user || !fileId) return null;
  return selectEntities('DocumentCollaborator', { file_id: fileId }).find(
    (c) => c.status === 'accepted' && (c.collaborator_user_id === user.id || lc(c.collaborator_email) === lc(user.email))
  ) || null;
}
export function relatedUserIds(user) {
  const ids = new Set([user.id]);
  for (const c of selectEntities('DocumentCollaborator', {})) {
    if (c.owner_id === user.id && c.collaborator_user_id) ids.add(c.collaborator_user_id);
    if (c.status === 'accepted' && (c.collaborator_user_id === user.id || lc(c.collaborator_email) === lc(user.email))) ids.add(c.owner_id);
  }
  return ids;
}
const arr = (v) => (Array.isArray(v) ? v : []);
const only = (obj, keys) => Object.fromEntries(Object.entries(obj || {}).filter(([k]) => keys.includes(k)));
const need = (cond, msg = 'Accès refusé.') => { if (!cond) throw forbidden(msg); };

const SECRET_MASK = '••••••••';

export const policies = {
  // ── Fichiers suivis : strictement privés au propriétaire ─────────────────────
  TrackedFile: {
    read: (c, r) => isOwner(c.user, r),
    create(c, d) {
      need(c.user);
      if (!d.original_name || !d.display_name) throw badRequest('Nom du fichier requis.');
      if (d.file_url && !FILE_URL_RE.test(d.file_url)) throw badRequest('file_url doit provenir de l\'import REVONE.');
      return { ...only(d, ['original_name', 'display_name', 'file_type', 'size_bytes', 'folder', 'file_url', 'tags', 'description']), status: 'active', risk_level: 'low', steg_sequence: '', steg_map: [] };
    },
    update(c, r, p) { need(isOwner(c.user, r)); return only(p, ['display_name', 'folder', 'tags', 'description', 'status', 'risk_level']); },
    del: (c, r) => isOwner(c.user, r),
  },

  // ── Liens protégés : jeton et config générés/forcés côté serveur ─────────────
  ProtectedLink: {
    read(c, r) {
      const u = c.user; if (!u) return false;
      if (isOwner(u, r) || arr(r.authorized_viewer_ids).includes(u.id)) return true;
      const f = getEntity('TrackedFile', r.file_id);
      return (f && f.created_by_id === u.id) || !!acceptedCollab(u, r.file_id);
    },
    create(c, d) {
      need(c.user);
      const file = getEntity('TrackedFile', d.file_id);
      if (!file) throw badRequest('Fichier introuvable.');
      const isOwnerOfFile = file.created_by_id === c.user.id;
      const collab = isOwnerOfFile ? null : acceptedCollab(c.user, file.id);
      need(isOwnerOfFile || collab?.permissions?.can_protect, 'Vous n\'avez pas la permission de protéger ce fichier.');
      const accepted = selectEntities('DocumentCollaborator', { file_id: file.id }).filter((x) => x.status === 'accepted' && x.collaborator_user_id);
      const viewers = new Set(accepted.map((x) => x.collaborator_user_id));
      const approvers = new Set([file.created_by_id, ...accepted.filter((x) => x.permissions?.can_approve_requests).map((x) => x.collaborator_user_id)]);
      if (!isOwnerOfFile) { viewers.add(c.user.id); if (collab?.permissions?.can_approve_requests) approvers.add(c.user.id); }
      const cfg = { ...(d.config || {}) };
      const stegOn = cfg.stego_combination !== false && !!file.steg_sequence;
      const days = Number(d.expires_in_days ?? 0);
      const expires = d.expires_at && !Number.isNaN(Date.parse(d.expires_at)) ? new Date(d.expires_at).toISOString() : (days > 0 ? new Date(Date.now() + days * 86400000).toISOString() : null);
      return {
        file_id: file.id,
        access_token: randomToken(24),
        config: {
          ...cfg,
          // champs de confiance : jamais pris du client
          owner_user_id: file.created_by_id,
          collaborator_user_id: isOwnerOfFile ? null : c.user.id,
          collaborator_name: isOwnerOfFile ? null : (c.user.full_name || c.user.email),
          recipient_email: lc(cfg.recipient_email),
          require_email: !!(cfg.require_email && lc(cfg.recipient_email)),
          file_url: file.file_url, file_type: file.file_type, display_name: file.display_name, original_name: file.original_name,
          steg_sequence: stegOn ? file.steg_sequence : '',
          fingerprint_sequence: stegOn ? file.steg_sequence.split('') : [],
          max_views: Math.max(0, Math.floor(Number(cfg.max_views) || 0)),
        },
        is_revoked: false, revocation_message: '', view_count: 0, expires_at: expires,
        code_required: cfg.code_required !== false,
        code_max_uses: Math.min(Math.max(1, Math.floor(Number(d.code_max_uses) || 999)), 999),
        code_ttl_minutes: Math.max(0, Math.floor(Number(d.code_ttl_minutes ?? cfg.code_ttl_minutes ?? 1440))),
        authorized_viewer_ids: [...viewers], authorized_approver_ids: [...approvers],
      };
    },
    update(c, r, p) {
      const f = getEntity('TrackedFile', r.file_id);
      need(isOwner(c.user, r) || (f && f.created_by_id === c.user.id));
      return only(p, ['is_revoked', 'revocation_message', 'expires_at']);
    },
    del(c, r) { const f = getEntity('TrackedFile', r.file_id); return isOwner(c.user, r) || !!(f && f.created_by_id === c.user?.id); },
  },

  // ── Codes d'accès : jamais accessibles via le CRUD ──────────────────────────
  AccessCode: { read: () => false, create() { throw forbidden(); }, update() { throw forbidden(); }, del: () => false },

  // ── Demandes d'accès : créées par le lecteur (endpoint public), traitées par les approbateurs ──
  AccessRequest: {
    read: (c, r) => !!c.user && (r.owner_id === c.user.id || isOwner(c.user, r) || arr(r.authorized_approver_ids).includes(c.user.id)),
    create() { throw forbidden('Les demandes sont créées depuis la page de lecture.'); },
    update() { throw forbidden('Utilisez les actions approuver / rejeter.'); },
    del: (c, r) => !!c.user && (r.owner_id === c.user.id || isOwner(c.user, r)),
  },

  Alert: {
    read: (c, r) => !!c.user && (r.owner_id === c.user.id || isOwner(c.user, r) || arr(r.authorized_viewer_ids).includes(c.user.id)),
    create(c, d) {
      need(c.user);
      if (!d.type || !d.title) throw badRequest('type et title requis.');
      const owner = d.owner_id || c.user.id;
      need(relatedUserIds(c.user).has(owner), 'Destinataire non autorisé.');
      const severity = ['info', 'warning', 'critical'].includes(d.severity) ? d.severity : 'info';
      return { ...only(d, ['file_id', 'link_id', 'type', 'title', 'message']), owner_id: owner, severity, ...alertMeta(d.type, severity), target_url: typeof d.target_url === 'string' && d.target_url.startsWith('/') && !d.target_url.startsWith('//') ? d.target_url.slice(0, 200) : null, is_read: false, authorized_viewer_ids: [] };
    },
    update(c, r, p) { need(this.read(c, r)); return only(p, ['is_read']); },
    del: (c, r) => !!c.user && (r.owner_id === c.user.id || isOwner(c.user, r)),
  },

  // ── Journal de traçabilité : écriture serveur uniquement, immuable ──────────
  TrackingEvent: {
    read: (c, r) => !!c.user && (r.owner_id === c.user.id || arr(r.authorized_viewer_ids).includes(c.user.id)),
    create() { throw forbidden('Journal en écriture serveur uniquement.'); },
    update() { throw forbidden('Le journal est immuable.'); },
    del: () => false,
  },

  DocumentCollaborator: {
    read: (c, r) => !!c.user && (r.owner_id === c.user.id || r.collaborator_user_id === c.user.id || lc(r.collaborator_email) === lc(c.user.email)),
    create() { throw forbidden('Utilisez l\'invitation depuis le fichier.'); },
    update(c, r, p) {
      const u = c.user; need(u);
      if (r.owner_id === u.id) return only(p, ['permissions', 'status', 'collaborator_first_name', 'collaborator_last_name']);
      need(lc(r.collaborator_email) === lc(u.email) || r.collaborator_user_id === u.id);
      const out = only(p, ['status', 'collaborator_first_name', 'collaborator_last_name']);
      if (out.status && !['accepted', 'rejected'].includes(out.status)) throw badRequest('Statut invalide.');
      if (out.status && r.status !== 'pending') throw badRequest('Cette invitation a déjà été traitée.');
      if (out.status === 'accepted') {
        if (Date.now() - Date.parse(r.invited_at || r.created_date) > 14 * 86400000) throw new HttpError(410, 'Invitation expirée.', 'invitation_expired');
        out.collaborator_user_id = u.id; out.accepted_at = new Date().toISOString();
      }
      if (out.status === 'rejected') out.accepted_at = new Date().toISOString();
      return out;
    },
    del: (c, r) => !!c.user && r.owner_id === c.user.id,
  },

  Profile: {
    read: (c, r) => isOwner(c.user, r),
    create(c, d) {
      need(c.user);
      if (selectEntities('Profile', { created_by_id: c.user.id }).length) throw badRequest('Profil déjà existant.');
      return { ...only(d, ['first_name', 'last_name', 'company', 'role', 'sector', 'company_size', 'country', 'use_cases', 'main_problem', 'sharing_frequency', 'acquisition_source', 'acquisition_referrer', 'previously_used_tools', 'accepts_marketing']), plan: 'starter' };
    },
    update(c, r, p) { need(isOwner(c.user, r)); return only(p, ['first_name', 'last_name', 'company', 'role', 'sector', 'company_size', 'country', 'use_cases', 'main_problem', 'sharing_frequency', 'accepts_marketing']); },
    del: (c, r) => isOwner(c.user, r),
  },

  SiteConfig: {
    publicRead: true,
    read: () => true,
    out: (c, r) => { const { admin_access_code, ...rest } = r; return rest; },
    create(c, d) {
      need(c.admin, 'Réservé aux administrateurs.');
      if (selectEntities('SiteConfig', {}).length) throw badRequest('La configuration existe déjà : modifiez-la.');
      const { admin_access_code, ...rest } = d; return rest;
    },
    update(c, r, p) { need(c.admin, 'Réservé aux administrateurs.'); const { admin_access_code, ...rest } = p; return rest; },
    del: () => false,
  },

  PaymentMethod: {
    read: (c) => !!c.admin,
    out(c, r) { return { ...r, api_secret: r.api_secret ? SECRET_MASK : '', has_secret: !!r.api_secret }; },
    create(c, d) {
      need(c.admin, 'Réservé aux administrateurs.');
      if (!d.name) throw badRequest('Nom requis.');
      return { ...d, api_secret: encrypt(d.api_secret || ''), is_active: !!d.is_active };
    },
    update(c, r, p) {
      need(c.admin, 'Réservé aux administrateurs.');
      const out = { ...p };
      if ('api_secret' in out) { if (!out.api_secret || out.api_secret === SECRET_MASK) delete out.api_secret; else out.api_secret = encrypt(out.api_secret); }
      delete out.has_secret;
      return out;
    },
    del: (c) => !!c.admin,
  },

  ContactMessage: {
    publicCreate: true,
    read: (c) => !!c.admin,
    create(c, d) {
      const name = String(d.name || '').trim(), email = String(d.email || '').trim(), message = String(d.message || '').trim();
      if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || message.length < 3) throw badRequest('Nom, e-mail valide et message requis.');
      if (name.length > 120 || email.length > 200 || message.length > 5000) throw badRequest('Champs trop longs.');
      return { name, email, subject: String(d.subject || '').slice(0, 200), message, status: 'new' };
    },
    update(c, r, p) { need(c.admin, 'Réservé aux administrateurs.'); return only(p, ['status']); },
    del: (c) => !!c.admin,
  },
};
export { decrypt };
