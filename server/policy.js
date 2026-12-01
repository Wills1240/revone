// @ts-check
// Règles d'accès par entité (équivalent des « RLS ») + validation et assainissement des écritures.
// Principe : tout ce qui touche à des secrets (codes d'accès, jetons de lien, événements chaînés, clés de paiement,
// code admin) passe par des endpoints serveur dédiés, jamais par le CRUD générique.
//
// Chaque politique fournit :
//   - scope(ctx)  : périmètre SQL des enregistrements visibles (filtrage et pagination dans la base) ;
//   - read(ctx, r): vérification finale, enregistrement par enregistrement (défense en profondeur) ;
//   - create / update / del : contrôle et assainissement des écritures.
import { selectEntities, getEntity, getUpload } from './db/index.js';
import { HttpError, badRequest, forbidden } from './http.js';
import { encrypt, decrypt, randomToken } from './security.js';
import { alertMeta } from './alertCategory.js';

/** @typedef {{ user: Record<string, any> | null, admin?: boolean }} Ctx */
/** @typedef {{ sql: string, args: unknown[] }} Scope */

/** @param {unknown} s */
const lc = (s) => String(s || '').trim().toLowerCase();
/** @param {Record<string, any> | null} u @param {Record<string, any>} r */
const isOwner = (u, r) => !!u && r.created_by_id === u.id;
export const FILE_URL_RE = /^\/api\/files\/[a-f0-9]{24}$/;

/** @type {Scope} */
const NONE = { sql: '0', args: [] };
/** @type {Scope} */
const ALL = { sql: '1', args: [] };
/** @param {string} field */
const jsonHas = (field) => `EXISTS (SELECT 1 FROM json_each(data, '$.${field}') WHERE value = ?)`;
/** @param {string} field */
const jf = (field) => `json_extract(data, '$.${field}')`;

/** @param {Record<string, any> | null} user @param {unknown} fileId */
export function acceptedCollab(user, fileId) {
  if (!user || !fileId) return null;
  return selectEntities('DocumentCollaborator', { file_id: fileId }).find(
    (c) => c.status === 'accepted' && (c.collaborator_user_id === user.id || lc(c.collaborator_email) === lc(user.email))
  ) || null;
}
/** @param {Record<string, any>} user */
export function relatedUserIds(user) {
  const ids = new Set([user.id]);
  for (const c of selectEntities('DocumentCollaborator', { owner_id: user.id })) if (c.collaborator_user_id) ids.add(c.collaborator_user_id);
  for (const c of selectEntities('DocumentCollaborator', { status: 'accepted' })) {
    if (c.collaborator_user_id === user.id || lc(c.collaborator_email) === lc(user.email)) ids.add(c.owner_id);
  }
  return ids;
}
/** @param {unknown} v @returns {unknown[]} */
const arr = (v) => (Array.isArray(v) ? v : []);
/** @param {Record<string, any>} obj @param {string[]} keys */
const only = (obj, keys) => Object.fromEntries(Object.entries(obj || {}).filter(([k]) => keys.includes(k)));
/** @param {unknown} cond */
const need = (cond, msg = 'Accès refusé.') => { if (!cond) throw forbidden(msg); };

const SECRET_MASK = '••••••••';
const PROFILE_FIELDS = ['first_name', 'last_name', 'company', 'role', 'sector', 'company_size', 'country', 'use_cases', 'main_problem', 'sharing_frequency', 'accepts_marketing'];
const NOTIFY_FIELDS = ['notify_first_view', 'notify_incidents', 'weekly_digest', 'onboarding_done'];

/** @param {Record<string, any>} p */
function sanitizeProfile(p) {
  /** @type {Record<string, any>} */
  const out = {};
  for (const [k, v] of Object.entries(only(p, PROFILE_FIELDS))) {
    if (k === 'use_cases') out[k] = arr(v).slice(0, 20).map((x) => String(x).slice(0, 120));
    else if (k === 'accepts_marketing') out[k] = !!v;
    else out[k] = String(v ?? '').slice(0, 200);
  }
  for (const [k, v] of Object.entries(only(p, NOTIFY_FIELDS))) out[k] = !!v;
  return out;
}

export const policies = {
  // ── Fichiers suivis : strictement privés au propriétaire ─────────────────────
  TrackedFile: {
    /** @param {Ctx} c */ scope: (c) => (c.user ? { sql: 'created_by_id = ?', args: [c.user.id] } : NONE),
    /** @param {Ctx} c @param {Record<string, any>} r */ read: (c, r) => isOwner(c.user, r),
    /** @param {Ctx} c @param {Record<string, any>} d */
    create(c, d) {
      need(c.user);
      if (!d.original_name || !d.display_name) throw badRequest('Nom du fichier requis.');
      if (d.file_url && !FILE_URL_RE.test(d.file_url)) throw badRequest('file_url doit provenir de l\'import REVONE.');
      const out = only(d, ['original_name', 'display_name', 'file_type', 'size_bytes', 'folder', 'file_url', 'tags', 'description', 'template_id']);
      out.original_name = String(out.original_name).slice(0, 255); out.display_name = String(out.display_name).slice(0, 255);
      // Empreinte du contenu : reprise de l'import (calculée par le serveur), jamais fournie par le client.
      // Le fichier importé doit appartenir à l'utilisateur.
      let contentSha256 = null;
      if (out.file_url) {
        const up = getUpload(String(out.file_url).split('/').pop());
        if (!up || up.owner_id !== c.user?.id) throw badRequest('Fichier importé introuvable.');
        contentSha256 = up.sha256 || null;
        out.size_bytes = up.size;
      }
      return { ...out, content_sha256: contentSha256, status: 'active', risk_level: 'low', steg_sequence: '', steg_map: [] };
    },
    /** @param {Ctx} c @param {Record<string, any>} r @param {Record<string, any>} p */
    update(c, r, p) { need(isOwner(c.user, r)); return only(p, ['display_name', 'folder', 'tags', 'description', 'status', 'risk_level']); },
    /** @param {Ctx} c @param {Record<string, any>} r */ del: (c, r) => isOwner(c.user, r),
  },

  // ── Liens protégés : jeton et configuration de confiance générés ou forcés côté serveur ──
  ProtectedLink: {
    /** @param {Ctx} c */
    scope: (c) => {
      if (!c.user) return NONE;
      const u = c.user;
      return {
        sql: `created_by_id = ? OR ${jsonHas('authorized_viewer_ids')}
          OR ${jf('file_id')} IN (SELECT id FROM entities WHERE entity = 'TrackedFile' AND created_by_id = ?)
          OR ${jf('file_id')} IN (SELECT ${jf('file_id')} FROM entities WHERE entity = 'DocumentCollaborator' AND ${jf('status')} = 'accepted'
              AND (${jf('collaborator_user_id')} = ? OR lower(trim(${jf('collaborator_email')})) = ?))`,
        args: [u.id, u.id, u.id, u.id, lc(u.email)],
      };
    },
    /** @param {Ctx} c @param {Record<string, any>} r */
    read(c, r) {
      const u = c.user; if (!u) return false;
      if (isOwner(u, r) || arr(r.authorized_viewer_ids).includes(u.id)) return true;
      const f = getEntity('TrackedFile', r.file_id);
      return (f && f.created_by_id === u.id) || !!acceptedCollab(u, r.file_id);
    },
    /** @param {Ctx} c @param {Record<string, any>} d */
    create(c, d) {
      need(c.user);
      const user = /** @type {Record<string, any>} */ (c.user);
      const file = getEntity('TrackedFile', d.file_id);
      if (!file) throw badRequest('Fichier introuvable.');
      const isOwnerOfFile = file.created_by_id === user.id;
      const collab = isOwnerOfFile ? null : acceptedCollab(user, file.id);
      need(isOwnerOfFile || collab?.permissions?.can_protect, 'Vous n\'avez pas la permission de protéger ce fichier.');
      const accepted = selectEntities('DocumentCollaborator', { file_id: file.id }).filter((x) => x.status === 'accepted' && x.collaborator_user_id);
      const viewers = new Set(accepted.map((x) => x.collaborator_user_id));
      const approvers = new Set([file.created_by_id, ...accepted.filter((x) => x.permissions?.can_approve_requests).map((x) => x.collaborator_user_id)]);
      if (!isOwnerOfFile) { viewers.add(user.id); if (collab?.permissions?.can_approve_requests) approvers.add(user.id); }
      const cfg = { ...(d.config && typeof d.config === 'object' ? d.config : {}) };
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
          collaborator_user_id: isOwnerOfFile ? null : user.id,
          collaborator_name: isOwnerOfFile ? null : (user.full_name || user.email),
          recipient_email: lc(cfg.recipient_email),
          require_email: !!(cfg.require_email && lc(cfg.recipient_email)),
          file_url: file.file_url, file_type: file.file_type, display_name: file.display_name, original_name: file.original_name,
          steg_sequence: stegOn ? file.steg_sequence : '',
          fingerprint_sequence: stegOn ? String(file.steg_sequence).split('') : [],
          max_views: Math.max(0, Math.floor(Number(cfg.max_views) || 0)),
          geo_pin: null,
        },
        is_revoked: false, revocation_message: '', view_count: 0, expires_at: expires,
        code_required: cfg.code_required !== false,
        code_max_uses: Math.min(Math.max(1, Math.floor(Number(d.code_max_uses) || 999)), 999),
        code_ttl_minutes: Math.max(0, Math.floor(Number(d.code_ttl_minutes ?? cfg.code_ttl_minutes ?? 1440))),
        authorized_viewer_ids: [...viewers], authorized_approver_ids: [...approvers],
      };
    },
    /** @param {Ctx} c @param {Record<string, any>} r @param {Record<string, any>} p */
    update(c, r, p) {
      const f = getEntity('TrackedFile', r.file_id);
      need(isOwner(c.user, r) || (f && f.created_by_id === c.user?.id));
      const out = only(p, ['is_revoked', 'revocation_message', 'expires_at']);
      if ('is_revoked' in out) out.is_revoked = !!out.is_revoked;
      if ('revocation_message' in out) out.revocation_message = String(out.revocation_message || '').slice(0, 500);
      if ('expires_at' in out && out.expires_at !== null && Number.isNaN(Date.parse(out.expires_at))) throw badRequest('Date d\'expiration invalide.');
      return out;
    },
    /** @param {Ctx} c @param {Record<string, any>} r */
    del(c, r) { const f = getEntity('TrackedFile', r.file_id); return isOwner(c.user, r) || !!(f && f.created_by_id === c.user?.id); },
  },

  // ── Codes d'accès : jamais accessibles via le CRUD ──────────────────────────
  AccessCode: {
    scope: () => NONE,
    read: () => false,
    create() { throw forbidden(); },
    update() { throw forbidden(); },
    del: () => false,
  },

  // ── Demandes d'accès : créées par le lecteur (endpoint public), traitées par les approbateurs ──
  AccessRequest: {
    /** @param {Ctx} c */
    scope: (c) => (c.user ? { sql: `${jf('owner_id')} = ? OR created_by_id = ? OR ${jsonHas('authorized_approver_ids')}`, args: [c.user.id, c.user.id, c.user.id] } : NONE),
    /** @param {Ctx} c @param {Record<string, any>} r */
    read: (c, r) => !!c.user && (r.owner_id === c.user.id || isOwner(c.user, r) || arr(r.authorized_approver_ids).includes(c.user.id)),
    create() { throw forbidden('Les demandes sont créées depuis la page de lecture.'); },
    update() { throw forbidden('Utilisez les actions approuver ou rejeter.'); },
    /** @param {Ctx} c @param {Record<string, any>} r */
    del: (c, r) => !!c.user && (r.owner_id === c.user.id || isOwner(c.user, r)),
  },

  Alert: {
    /** @param {Ctx} c */
    scope: (c) => (c.user ? { sql: `${jf('owner_id')} = ? OR created_by_id = ? OR ${jsonHas('authorized_viewer_ids')}`, args: [c.user.id, c.user.id, c.user.id] } : NONE),
    /** @param {Ctx} c @param {Record<string, any>} r */
    read: (c, r) => !!c.user && (r.owner_id === c.user.id || isOwner(c.user, r) || arr(r.authorized_viewer_ids).includes(c.user.id)),
    /** @param {Ctx} c @param {Record<string, any>} d */
    create(c, d) {
      need(c.user);
      const user = /** @type {Record<string, any>} */ (c.user);
      if (!d.type || !d.title) throw badRequest('type et title requis.');
      const owner = d.owner_id || user.id;
      need(relatedUserIds(user).has(owner), 'Destinataire non autorisé.');
      const severity = ['info', 'warning', 'critical'].includes(d.severity) ? d.severity : 'info';
      const target = typeof d.target_url === 'string' && d.target_url.startsWith('/') && !d.target_url.startsWith('//') ? d.target_url.slice(0, 200) : null;
      return {
        ...only(d, ['file_id', 'link_id']), type: String(d.type).slice(0, 60), title: String(d.title).slice(0, 200), message: String(d.message || '').slice(0, 1000),
        owner_id: owner, severity, ...alertMeta(d.type, severity), target_url: target, is_read: false, authorized_viewer_ids: [],
      };
    },
    /** @param {Ctx} c @param {Record<string, any>} r @param {Record<string, any>} p */
    update(c, r, p) { need(policies.Alert.read(c, r)); const out = only(p, ['is_read']); if ('is_read' in out) out.is_read = !!out.is_read; return out; },
    /** @param {Ctx} c @param {Record<string, any>} r */
    del: (c, r) => !!c.user && (r.owner_id === c.user.id || isOwner(c.user, r)),
  },

  // ── Journal de traçabilité : écriture serveur uniquement, immuable ──────────
  TrackingEvent: {
    /** @param {Ctx} c */
    scope: (c) => (c.user ? { sql: `${jf('owner_id')} = ? OR ${jsonHas('authorized_viewer_ids')}`, args: [c.user.id, c.user.id] } : NONE),
    /** @param {Ctx} c @param {Record<string, any>} r */
    read: (c, r) => !!c.user && (r.owner_id === c.user.id || arr(r.authorized_viewer_ids).includes(c.user.id)),
    create() { throw forbidden('Journal en écriture serveur uniquement.'); },
    update() { throw forbidden('Le journal est immuable.'); },
    del: () => false,
  },

  DocumentCollaborator: {
    /** @param {Ctx} c */
    scope: (c) => (c.user ? { sql: `${jf('owner_id')} = ? OR ${jf('collaborator_user_id')} = ? OR lower(trim(${jf('collaborator_email')})) = ?`, args: [c.user.id, c.user.id, lc(c.user.email)] } : NONE),
    /** @param {Ctx} c @param {Record<string, any>} r */
    read: (c, r) => !!c.user && (r.owner_id === c.user.id || r.collaborator_user_id === c.user.id || lc(r.collaborator_email) === lc(c.user.email)),
    create() { throw forbidden('Utilisez l\'invitation depuis le fichier.'); },
    /** @param {Ctx} c @param {Record<string, any>} r @param {Record<string, any>} p */
    update(c, r, p) {
      const u = c.user; need(u);
      const user = /** @type {Record<string, any>} */ (u);
      if (r.owner_id === user.id) {
        const out = only(p, ['permissions', 'status', 'collaborator_first_name', 'collaborator_last_name']);
        if (out.permissions) out.permissions = { can_protect: !!out.permissions.can_protect, can_approve_requests: !!out.permissions.can_approve_requests, can_view_combination: !!out.permissions.can_view_combination };
        if (out.status && !['pending', 'accepted', 'rejected', 'revoked'].includes(out.status)) throw badRequest('Statut invalide.');
        return out;
      }
      need(lc(r.collaborator_email) === lc(user.email) || r.collaborator_user_id === user.id);
      /** @type {Record<string, any>} */
      const out = only(p, ['status', 'collaborator_first_name', 'collaborator_last_name']);
      if (out.status && !['accepted', 'rejected'].includes(out.status)) throw badRequest('Statut invalide.');
      if (out.status && r.status !== 'pending') throw badRequest('Cette invitation a déjà été traitée.');
      if (out.status === 'accepted') {
        if (Date.now() - Date.parse(r.invited_at || r.created_date) > 14 * 86400000) throw new HttpError(410, 'Invitation expirée.', 'invitation_expired');
        out.collaborator_user_id = user.id; out.accepted_at = new Date().toISOString();
      }
      if (out.status === 'rejected') out.accepted_at = new Date().toISOString();
      return out;
    },
    /** @param {Ctx} c @param {Record<string, any>} r */
    del: (c, r) => !!c.user && r.owner_id === c.user.id,
  },

  Profile: {
    /** @param {Ctx} c */ scope: (c) => (c.user ? { sql: 'created_by_id = ?', args: [c.user.id] } : NONE),
    /** @param {Ctx} c @param {Record<string, any>} r */ read: (c, r) => isOwner(c.user, r),
    /** @param {Ctx} c @param {Record<string, any>} d */
    create(c, d) {
      need(c.user);
      if (selectEntities('Profile', { created_by_id: c.user?.id }).length) throw badRequest('Profil déjà existant.');
      return { ...sanitizeProfile(d), plan: 'starter' };
    },
    /** @param {Ctx} c @param {Record<string, any>} r @param {Record<string, any>} p */
    update(c, r, p) { need(isOwner(c.user, r)); return sanitizeProfile(p); },
    /** @param {Ctx} c @param {Record<string, any>} r */ del: (c, r) => isOwner(c.user, r),
  },

  // Modèles de protection réutilisables (paramètres d'un lien enregistrés par l'utilisateur)
  ProtectionTemplate: {
    /** @param {Ctx} c */ scope: (c) => (c.user ? { sql: 'created_by_id = ?', args: [c.user.id] } : NONE),
    /** @param {Ctx} c @param {Record<string, any>} r */ read: (c, r) => isOwner(c.user, r),
    /** @param {Ctx} c @param {Record<string, any>} d */
    create(c, d) {
      need(c.user);
      const name = String(d.name || '').trim();
      if (!name || name.length > 80) throw badRequest('Nom du modèle requis (80 caractères maximum).');
      if (selectEntities('ProtectionTemplate', { created_by_id: c.user?.id }).length >= 50) throw badRequest('Nombre maximal de modèles atteint (50).');
      return { name, description: String(d.description || '').slice(0, 200), settings: sanitizeTemplateSettings(d.settings) };
    },
    /** @param {Ctx} c @param {Record<string, any>} r @param {Record<string, any>} p */
    update(c, r, p) {
      need(isOwner(c.user, r));
      /** @type {Record<string, any>} */
      const out = {};
      if ('name' in p) { const n = String(p.name || '').trim(); if (!n || n.length > 80) throw badRequest('Nom du modèle invalide.'); out.name = n; }
      if ('description' in p) out.description = String(p.description || '').slice(0, 200);
      if ('settings' in p) out.settings = sanitizeTemplateSettings(p.settings);
      return out;
    },
    /** @param {Ctx} c @param {Record<string, any>} r */ del: (c, r) => isOwner(c.user, r),
  },

  SiteConfig: {
    publicRead: true,
    scope: () => ALL,
    read: () => true,
    /** @param {Ctx} c @param {Record<string, any>} r */
    out: (c, r) => { const { admin_access_code, ...rest } = r; return rest; },
    /** @param {Ctx} c @param {Record<string, any>} d */
    create(c, d) {
      need(c.admin, 'Réservé aux administrateurs.');
      if (selectEntities('SiteConfig', {}).length) throw badRequest('La configuration existe déjà : modifiez-la.');
      const { admin_access_code, ...rest } = d; return rest;
    },
    /** @param {Ctx} c @param {Record<string, any>} r @param {Record<string, any>} p */
    update(c, r, p) { need(c.admin, 'Réservé aux administrateurs.'); const { admin_access_code, ...rest } = p; return rest; },
    del: () => false,
  },

  PaymentMethod: {
    /** @param {Ctx} c */ scope: (c) => (c.admin ? ALL : NONE),
    /** @param {Ctx} c */ read: (c) => !!c.admin,
    /** @param {Ctx} c @param {Record<string, any>} r */
    out(c, r) { return { ...r, api_secret: r.api_secret ? SECRET_MASK : '', has_secret: !!r.api_secret }; },
    /** @param {Ctx} c @param {Record<string, any>} d */
    create(c, d) {
      need(c.admin, 'Réservé aux administrateurs.');
      if (!d.name) throw badRequest('Nom requis.');
      return { ...d, api_secret: encrypt(d.api_secret || ''), is_active: !!d.is_active };
    },
    /** @param {Ctx} c @param {Record<string, any>} r @param {Record<string, any>} p */
    update(c, r, p) {
      need(c.admin, 'Réservé aux administrateurs.');
      const out = { ...p };
      if ('api_secret' in out) { if (!out.api_secret || out.api_secret === SECRET_MASK) delete out.api_secret; else out.api_secret = encrypt(out.api_secret); }
      delete out.has_secret;
      return out;
    },
    /** @param {Ctx} c */ del: (c) => !!c.admin,
  },

  ContactMessage: {
    publicCreate: true,
    /** @param {Ctx} c */ scope: (c) => (c.admin ? ALL : NONE),
    /** @param {Ctx} c */ read: (c) => !!c.admin,
    /** @param {Ctx} c @param {Record<string, any>} d */
    create(c, d) {
      const name = String(d.name || '').trim(), email = String(d.email || '').trim(), message = String(d.message || '').trim();
      if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || message.length < 3) throw badRequest('Nom, e-mail valide et message requis.');
      if (name.length > 120 || email.length > 200 || message.length > 5000) throw badRequest('Champs trop longs.');
      return { name, email, subject: String(d.subject || '').slice(0, 200), message, status: 'new' };
    },
    /** @param {Ctx} c @param {Record<string, any>} r @param {Record<string, any>} p */
    update(c, r, p) { need(c.admin, 'Réservé aux administrateurs.'); return only(p, ['status']); },
    /** @param {Ctx} c */ del: (c) => !!c.admin,
  },
};

// Paramètres de protection acceptés dans un modèle (liste blanche, types forcés)
const TEMPLATE_BOOLS = ['block_download', 'block_print', 'block_copy', 'block_screenshot', 'block_devtools', 'watermark', 'geo_lock', 'allow_request', 'code_required', 'require_email', 'stego_combination'];
/** @param {unknown} s */
function sanitizeTemplateSettings(s) {
  const src = s && typeof s === 'object' ? /** @type {Record<string, any>} */ (s) : {};
  /** @type {Record<string, any>} */
  const out = {};
  for (const k of TEMPLATE_BOOLS) if (k in src) out[k] = !!src[k];
  if ('max_views' in src) out.max_views = Math.max(0, Math.min(10000, Math.floor(Number(src.max_views) || 0)));
  if ('expires_in_days' in src) out.expires_in_days = Math.max(0, Math.min(3650, Math.floor(Number(src.expires_in_days) || 0)));
  if ('code_ttl_minutes' in src) out.code_ttl_minutes = Math.max(0, Math.min(525600, Math.floor(Number(src.code_ttl_minutes) || 0)));
  if ('watermark_text' in src) out.watermark_text = String(src.watermark_text || '').slice(0, 120);
  return out;
}
export { decrypt };
