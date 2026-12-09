// Temps réel (Server-Sent Events) : chaque utilisateur reçoit instantanément la notification des changements
// qui le concernent (consultation, incident, demande, collaboration). Le message ne contient que des métadonnées :
// le client relit les données par l'API, où les règles d'accès s'appliquent.
import { changes } from './db/index.js';
import { log } from './logger.js';

const LIVE = new Set(['Alert', 'TrackingEvent', 'AccessRequest', 'DocumentCollaborator', 'ProtectedLink', 'TrackedFile', 'Folder']);
const MAX_PER_USER = 8;
const subscribers = new Map(); // userId -> Set<res>

function audience(entity, r) {
  const ids = new Set();
  const add = (v) => { if (typeof v === 'string' && v) ids.add(v); };
  add(r.owner_id); add(r.created_by_id); add(r.collaborator_user_id);
  for (const v of Array.isArray(r.authorized_viewer_ids) ? r.authorized_viewer_ids : []) add(v);
  for (const v of Array.isArray(r.authorized_approver_ids) ? r.authorized_approver_ids : []) add(v);
  if (entity === 'ProtectedLink') { add(r.config?.owner_user_id); add(r.config?.collaborator_user_id); }
  return ids;
}

function send(res, event, data) {
  try { res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); } catch { /* connexion fermée */ }
}

changes.on('change', ({ op, entity, record }) => {
  if (!LIVE.has(entity) || !subscribers.size) return;
  const payload = {
    entity, op, id: record.id, link_id: record.link_id || null, file_id: record.file_id || null,
    type: record.event_type || record.type || null, severity: record.severity || null,
    category: record.category || null, title: entity === 'Alert' ? record.title || null : null, at: new Date().toISOString(),
  };
  for (const uid of audience(entity, record)) {
    const set = subscribers.get(uid);
    if (set) for (const res of set) send(res, 'change', payload);
  }
});

export function openStream(ctx, res) {
  const uid = ctx.user.id;
  const set = subscribers.get(uid) || new Set();
  if (set.size >= MAX_PER_USER) {
    // On ferme la plus ancienne connexion plutôt que de refuser la nouvelle (onglet rechargé, etc.)
    const oldest = set.values().next().value;
    try { oldest.end(); } catch { /* déjà fermée */ }
    set.delete(oldest);
  }
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-store',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write('retry: 5000\n\n');
  send(res, 'ready', { at: new Date().toISOString() });
  set.add(res); subscribers.set(uid, set);
  const ping = setInterval(() => { try { res.write(': ping\n\n'); } catch { /* fermée */ } }, 25_000);
  const close = () => {
    clearInterval(ping);
    set.delete(res);
    if (!set.size) subscribers.delete(uid);
  };
  ctx.req.on('close', close);
  res.on('error', close);
  log.debug('sse.open', { user: uid, connections: set.size });
}

// Fermeture de tous les flux (arrêt du serveur, déconnexion globale d'un utilisateur)
export function closeStreams(userId) {
  const targets = userId ? [[userId, subscribers.get(userId)]] : [...subscribers.entries()];
  for (const [uid, set] of targets) {
    if (!set) continue;
    for (const res of set) { try { res.end(); } catch { /* déjà fermée */ } }
    subscribers.delete(uid);
  }
}
export const streamStats = () => ({ users: subscribers.size, connections: [...subscribers.values()].reduce((n, s) => n + s.size, 0) });
