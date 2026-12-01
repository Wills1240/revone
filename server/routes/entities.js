// CRUD générique des entités, protégé par les règles de policy.js.
import fs from 'node:fs';
import path from 'node:path';
import { selectEntities, getEntity, insertEntity, updateEntity, deleteEntity, matchQuery, sortRecords, db } from '../db.js';
import { policies } from '../policy.js';
import { badRequest, forbidden, notFound, unauthorized, HttpError } from '../http.js';
import { config } from '../config.js';

export const ENTITY_NAMES = Object.keys(policies);
const MAX_LIMIT = 5000;

function policyFor(name) {
  const p = policies[name]; if (!p) throw notFound(`Entité inconnue : ${name}`);
  return p;
}
const present = (pol, ctx, rec) => (pol.out ? pol.out(ctx, rec) : rec);

// Suppression en cascade (le journal TrackingEvent est conservé : c'est une preuve d'audit).
export function purgeLink(linkId) {
  db.prepare("DELETE FROM entities WHERE entity IN ('AccessCode','AccessRequest') AND json_extract(data,'$.link_id') = ?").run(linkId);
  deleteEntity('ProtectedLink', linkId);
}
export function removeUploadByUrl(url) {
  const m = /^\/api\/files\/([a-f0-9]{24})$/.exec(url || ''); if (!m) return;
  const stillUsed = db.prepare("SELECT 1 FROM entities WHERE entity IN ('TrackedFile','DocumentCollaborator') AND json_extract(data,'$.file_url') = ? LIMIT 1").get(url);
  if (stillUsed) return;
  db.prepare('DELETE FROM uploads WHERE id = ?').run(m[1]);
  fs.rm(path.join(config.dataDir, 'uploads', m[1]), { force: true }, () => {});
}
export function afterDelete(name, rec) {
  if (name === 'TrackedFile') {
    for (const l of selectEntities('ProtectedLink', { file_id: rec.id })) purgeLink(l.id);
    db.prepare("DELETE FROM entities WHERE entity = 'DocumentCollaborator' AND json_extract(data,'$.file_id') = ?").run(rec.id);
    removeUploadByUrl(rec.file_url);
  } else if (name === 'ProtectedLink') {
    purgeLink(rec.id);
  }
}

export function registerEntityRoutes(r) {
  r.get('/api/entities/:entity', (ctx) => {
    const name = ctx.params.entity; const pol = policyFor(name);
    if (!ctx.user && !pol.publicRead) throw unauthorized();
    let q = {};
    if (ctx.query.q) { try { q = JSON.parse(ctx.query.q); } catch { throw badRequest('Paramètre q invalide.'); } }
    const limit = Math.min(Math.max(parseInt(ctx.query.limit, 10) || 1000, 1), MAX_LIMIT);
    let rows = selectEntities(name, q).filter((rec) => matchQuery(rec, q) && pol.read(ctx, rec));
    rows = sortRecords(rows, ctx.query.sort || '-created_date').slice(0, limit);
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
    return present(pol, ctx, rec);
  });

  r.put('/api/entities/:entity/:id', (ctx) => {
    const name = ctx.params.entity; const pol = policyFor(name);
    if (!ctx.user) throw unauthorized();
    const rec = getEntity(name, ctx.params.id);
    if (!rec || !pol.read(ctx, rec)) throw notFound();
    const patch = pol.update(ctx, rec, ctx.body || {});
    return present(pol, ctx, updateEntity(name, rec.id, patch));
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
