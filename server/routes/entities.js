// CRUD générique des entités, protégé par les règles de policy.js.
// Le filtrage, le tri et la pagination sont faits dans la base, dans le périmètre d'accès de l'utilisateur.
import { notifyContact, notifyInviteAnswer } from '../mail/notify.js';
import {
  getEntity, insertEntity, updateEntity, deleteEntity, listEntities, selectEntities, deleteWhere, getUpload,
  deleteUploadRow, uploadStillReferenced, deleteLinkSessions, revokeLinkSessions,
} from '../db/index.js';
import { policies } from '../policy.js';
import { badRequest, forbidden, notFound, unauthorized } from '../http.js';
import { removeStoredFile } from '../storage.js';
import { log } from '../logger.js';

export const ENTITY_NAMES = Object.keys(policies);
const MAX_LIMIT = 5000;
const DEFAULT_LIMIT = 1000;

function policyFor(name) {
  if (!Object.prototype.hasOwnProperty.call(policies, name)) throw notFound(`Entité inconnue : ${name}`);
  return policies[name];
}
const present = (pol, ctx, rec) => (pol.out ? pol.out(ctx, rec) : rec);

// Suppression en cascade (le journal TrackingEvent est conservé : c'est une preuve d'audit, sauf suppression de compte).
export function purgeLink(linkId) {
  deleteWhere(['AccessCode', 'AccessRequest'], 'link_id', linkId);
  deleteLinkSessions(linkId);
  deleteEntity('ProtectedLink', linkId);
}
export function removeUploadByUrl(url) {
  const m = /^\/api\/(?:public-)?files\/([a-f0-9]{24})$/.exec(url || ''); if (!m) return;
  if (uploadStillReferenced(`/api/files/${m[1]}`)) return;
  if (!getUpload(m[1])) return;
  deleteUploadRow(m[1]);
  removeStoredFile(m[1]).catch((e) => log.warn('upload.remove_failed', { id: m[1], error: e.message }));
}
export function afterDelete(name, rec) {
  if (name === 'TrackedFile') {
    for (const l of selectEntities('ProtectedLink', { file_id: rec.id })) purgeLink(l.id);
    deleteWhere('DocumentCollaborator', 'file_id', rec.id);
    removeUploadByUrl(rec.file_url);
  } else if (name === 'ProtectedLink') {
    purgeLink(rec.id);
  } else if (name === 'Folder') {
    // Supprimer un dossier ne détruit jamais son contenu : fichiers et sous-dossiers remontent d'un niveau
    const parent = rec.parent_id || null;
    for (const f of selectEntities('TrackedFile', { created_by_id: rec.created_by_id, folder_id: rec.id })) updateEntity('TrackedFile', f.id, { folder_id: parent });
    for (const ch of selectEntities('Folder', { created_by_id: rec.created_by_id, parent_id: rec.id })) {
      const taken = new Set(selectEntities('Folder', { created_by_id: rec.created_by_id }).filter((x) => (x.parent_id || null) === parent && x.id !== ch.id).map((x) => String(x.name).toLowerCase()));
      let name = ch.name; let i = 2;
      while (taken.has(name.toLowerCase())) name = `${ch.name} (${i++})`;
      updateEntity('Folder', ch.id, { parent_id: parent, name });
    }
  }
}

function parseQuery(raw) {
  if (!raw) return {};
  let q;
  try { q = JSON.parse(raw); } catch { throw badRequest('Paramètre q invalide.'); }
  if (!q || typeof q !== 'object' || Array.isArray(q)) throw badRequest('Paramètre q invalide.');
  return q;
}

export function registerEntityRoutes(r) {
  r.get('/api/entities/:entity', (ctx) => {
    const name = ctx.params.entity; const pol = policyFor(name);
    if (!ctx.user && !pol.publicRead) throw unauthorized();
    const query = parseQuery(ctx.query.q);
    const limit = Math.min(Math.max(parseInt(ctx.query.limit, 10) || DEFAULT_LIMIT, 1), MAX_LIMIT);
    const offset = Math.max(parseInt(ctx.query.offset, 10) || 0, 0);
    const { rows, total } = listEntities(name, {
      query, sort: ctx.query.sort || '-created_date', limit, offset,
      scope: pol.scope ? pol.scope(ctx) : null,
      filterFn: (rec) => pol.read(ctx, rec),
    });
    ctx.res.setHeader('X-Total-Count', String(total));
    return rows.map((rec) => present(pol, ctx, rec));
  });

  r.get('/api/entities/:entity/:id', (ctx) => {
    const name = ctx.params.entity; const pol = policyFor(name);
    if (!ctx.user && !pol.publicRead) throw unauthorized();
    const rec = getEntity(name, ctx.params.id);
    if (!rec || !pol.read(ctx, rec)) throw notFound();
    return present(pol, ctx, rec);
  });

  r.post('/api/entities/:entity', (ctx) => {
    const name = ctx.params.entity; const pol = policyFor(name);
    if (!ctx.user && !pol.publicCreate) throw unauthorized();
    if (!ctx.body || typeof ctx.body !== 'object' || Array.isArray(ctx.body)) throw badRequest('Corps invalide.');
    const data = pol.create(ctx, ctx.body);
    const rec = insertEntity(name, data, ctx.user);
    if (name === 'ContactMessage') notifyContact(rec);
    return present(pol, ctx, rec);
  });

  r.put('/api/entities/:entity/:id', (ctx) => {
    const name = ctx.params.entity; const pol = policyFor(name);
    if (!ctx.user) throw unauthorized();
    const rec = getEntity(name, ctx.params.id);
    if (!rec || !pol.read(ctx, rec)) throw notFound();
    const patch = pol.update(ctx, rec, ctx.body || {});
    const updated = updateEntity(name, rec.id, patch);
    // Réponse à une invitation : le propriétaire est prévenu
    if (name === 'DocumentCollaborator' && rec.status === 'pending' && ['accepted', 'rejected'].includes(patch.status) && rec.owner_id !== ctx.user.id) notifyInviteAnswer(updated, patch.status === 'accepted');
    // Révocation d'un lien : les sessions de lecture ouvertes sont fermées immédiatement
    if (name === 'ProtectedLink' && patch.is_revoked === true && !rec.is_revoked) revokeLinkSessions(rec.id, 'link_revoked');
    return present(pol, ctx, updated);
  });

  r.delete('/api/entities/:entity/:id', (ctx) => {
    const name = ctx.params.entity; const pol = policyFor(name);
    if (!ctx.user) throw unauthorized();
    const rec = getEntity(name, ctx.params.id);
    if (!rec || !pol.read(ctx, rec)) throw notFound();
    if (!pol.del(ctx, rec)) throw forbidden();
    deleteEntity(name, rec.id);
    afterDelete(name, rec);
    return { ok: true };
  });
}
