// Données d'un compte : export complet (droit d'accès et de portabilité) et suppression définitive (droit à l'effacement).
import {
  tx, userById, publicUser, selectEntities, deleteEntity, deleteByOwner, deleteWhere, deleteUserRow, deleteOtpsFor,
  uploadsOf, getUpload, deleteUploadRow, kvGet, kvSet, listEntities, db,
} from './db/index.js';
import { afterDelete } from './routes/entities.js';
import { removeStoredFile } from './storage.js';
import { storageInfo } from './routes/files.js';
import { policies } from './policy.js';
import { config } from './config.js';
import { log } from './logger.js';

const listAll = (entity, user) => listEntities(entity, { limit: 1_000_000, scope: policies[entity].scope({ user }), sort: 'created_date' }).rows;

export function exportUserData(user) {
  const u = userById(user.id);
  const strip = ({ code_hash, ...rest }) => rest;
  return {
    format: 'revone-export-v1',
    exported_at: new Date().toISOString(),
    service: { name: 'REVONE', url: config.appUrl, version: config.version },
    account: publicUser(u),
    storage: storageInfo(u),
    profile: selectEntities('Profile', { created_by_id: u.id })[0] || null,
    files: listAll('TrackedFile', u),
    uploads: uploadsOf(u.id).map(({ enc_key, ...meta }) => meta),
    protected_links: listAll('ProtectedLink', u),
    tracking_events: listAll('TrackingEvent', u),
    alerts: listAll('Alert', u),
    access_requests: listAll('AccessRequest', u).map(strip),
    collaborations: listAll('DocumentCollaborator', u).map(({ invitation_token, ...rest }) => rest),
    protection_templates: listAll('ProtectionTemplate', u),
    folders: listAll('Folder', u),
  };
}

// Pierres tombales des chaînes supprimées : l'ancrage externe peut ainsi distinguer une suppression légitime
// (effacement d'un compte) d'une altération.
function recordPurgedLinks(linkIds) {
  if (!linkIds.length) return;
  let list = [];
  try { list = JSON.parse(kvGet('purged_links') || '[]'); } catch { list = []; }
  const at = new Date().toISOString();
  for (const id of linkIds) list.push({ link_id: id, at });
  kvSet('purged_links', JSON.stringify(list.slice(-20000)));
}
export function purgedLinkIds() {
  try { return new Set(JSON.parse(kvGet('purged_links') || '[]').map((x) => x.link_id)); } catch { return new Set(); }
}

// Suppression définitive d'un compte et de toutes ses données.
export async function purgeUser(id) {
  const user = userById(id);
  if (!user) return { files: 0, links: 0, events: 0 };
  const summary = { files: 0, links: 0, events: 0, alerts: 0, requests: 0, collaborations: 0, uploads: 0 };
  const removedUploads = [];
  tx(() => {
    // Fichiers du compte, avec leurs liens, codes, demandes, collaborations et contenus (cascade)
    for (const f of selectEntities('TrackedFile', { created_by_id: id })) {
      summary.links += selectEntities('ProtectedLink', { file_id: f.id }).length;
      deleteEntity('TrackedFile', f.id);
      afterDelete('TrackedFile', f);
      summary.files++;
    }
    // Journal du propriétaire : il contient les données de consultation de tiers, effacées avec le compte
    const ownedLinks = db.prepare("SELECT DISTINCT json_extract(data, '$.link_id') AS id FROM entities WHERE entity = 'TrackingEvent' AND json_extract(data, '$.owner_id') = ?").all(id).map((r) => r.id).filter(Boolean);
    summary.events = deleteByOwner('TrackingEvent', id);
    recordPurgedLinks(ownedLinks);
    summary.alerts = deleteByOwner('Alert', id);
    summary.requests = deleteByOwner(['AccessRequest', 'AccessCode'], id);
    summary.collaborations = deleteByOwner('DocumentCollaborator', id) + deleteWhere('DocumentCollaborator', 'collaborator_user_id', id);
    db.prepare("DELETE FROM entities WHERE entity IN ('Profile','ProtectionTemplate','Folder') AND created_by_id = ?").run(id);
    // Fichiers importés restants (images publiques, imports non rattachés)
    for (const up of uploadsOf(id)) { if (getUpload(up.id)) { deleteUploadRow(up.id); removedUploads.push(up.id); } }
    deleteOtpsFor(user.email);
    deleteUserRow(id);
  });
  for (const upId of removedUploads) {
    try { await removeStoredFile(upId); summary.uploads++; } catch (e) { log.warn('account.upload_remove_failed', { id: upId, error: e.message }); }
  }
  return summary;
}
