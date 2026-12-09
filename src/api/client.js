// Client API REVONE : parle au serveur REVONE (/api).
//
// Session web : cookie HttpOnly posé par le serveur, jamais accessible aux scripts (aucun jeton en localStorage).
// Chaque requête porte l'en-tête « X-Revone-Client: web », exigé par le serveur pour toute écriture authentifiée
// par cookie (protection CSRF). Le droit d'administration (grant) est lui aussi un cookie HttpOnly.
import { trackRequest } from '@/lib/activity';
import { tr } from '@/i18n';

const CLIENT_HEADER = { 'X-Revone-Client': 'web' };
const ADMIN_UNTIL_KEY = 'revone_admin_until';
const LEGACY_KEYS = ['revone_token']; // anciennes sessions stockées dans le navigateur : effacées au chargement

export class ApiError extends Error {
  constructor(message, status, code, data) { super(message); this.name = 'ApiError'; this.status = status; this.code = code; this.data = data; }
}

const session = {
  get: (k) => { try { return sessionStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { sessionStorage.setItem(k, v); } catch { /* stockage indisponible */ } },
  del: (k) => { try { sessionStorage.removeItem(k); } catch { /* idem */ } },
};
try { for (const k of LEGACY_KEYS) localStorage.removeItem(k); sessionStorage.removeItem('revone_admin_grant'); } catch { /* idem */ }

// Événements globaux : session expirée (redirection vers la connexion), droits admin expirés.
const emit = (name, detail) => { try { window.dispatchEvent(new CustomEvent(name, { detail })); } catch { /* hors navigateur */ } };
let sessionKnown = false; // vrai dès qu'une session a été établie dans cet onglet
export const markSession = (on) => { sessionKnown = !!on; };

export async function request(method, url, options = {}) {
  const done = trackRequest(method);
  try { return await send(method, url, options); } finally { done(); }
}

async function send(method, url, { body, raw, headers = {}, signal, expectSession = true, onProgress } = {}) {
  const h = { ...CLIENT_HEADER, ...headers };
  if (!raw && body !== undefined) h['Content-Type'] = 'application/json';
  if (onProgress && raw) return uploadWithProgress(method, url, { body, headers: h, onProgress, signal });
  let res;
  try {
    res = await fetch(url, { method, headers: h, credentials: 'same-origin', signal, body: raw ? body : body !== undefined ? JSON.stringify(body) : undefined });
  } catch (e) {
    if (e?.name === 'AbortError') throw e;
    throw new ApiError(tr('Connexion au serveur impossible. Vérifiez votre connexion internet puis réessayez.'), 0, 'network');
  }
  return handleResponse(res, url, expectSession);
}

async function handleResponse(res, url, expectSession) {
  const isJson = (res.headers.get('content-type') || '').includes('json');
  const data = isJson ? await res.json().catch(() => ({})) : null;
  if (!res.ok) {
    const code = data?.error?.code;
    if (res.status === 401 && expectSession && sessionKnown && !/\/api\/(auth\/(login|mfa|register|verify-otp|reset)|public\/)/.test(url)) {
      sessionKnown = false;
      emit('revone:session-expired', { url });
    }
    if (res.status === 403 && (code === 'admin_grant_required' || /administrateur requis/i.test(data?.error?.message || ''))) {
      session.del(ADMIN_UNTIL_KEY); emit('revone:admin-locked');
    }
    // Les messages du serveur sont en français : traduits ici quand ils figurent au dictionnaire
    const message = tr(data?.error?.message || data?.detail || (res.status >= 500 ? 'Le serveur a rencontré un problème. Réessayez dans un instant.' : 'Erreur {status}'), { status: res.status });
    throw new ApiError(message, res.status, code, data);
  }
  return data;
}

// Envoi de fichier avec progression (XMLHttpRequest : fetch ne fournit pas la progression de l'envoi).
function uploadWithProgress(method, url, { body, headers, onProgress, signal }) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url);
    xhr.withCredentials = true;
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100)); };
    xhr.onerror = () => reject(new ApiError(tr('Connexion au serveur impossible pendant l\'envoi.'), 0, 'network'));
    xhr.onabort = () => reject(Object.assign(new Error(tr('Envoi annulé.')), { name: 'AbortError' }));
    xhr.onload = () => {
      const res = new Response(xhr.responseText, { status: xhr.status, headers: { 'content-type': xhr.getResponseHeader('content-type') || '' } });
      handleResponse(res, url, true).then(resolve, reject);
    };
    signal?.addEventListener('abort', () => xhr.abort());
    xhr.send(body);
  });
}

function entityApi(name) {
  const base = `/api/entities/${name}`;
  const listUrl = (query, sort, limit, offset) => {
    const p = new URLSearchParams();
    if (query && Object.keys(query).length) p.set('q', JSON.stringify(query));
    if (sort) p.set('sort', sort);
    if (limit) p.set('limit', String(limit));
    if (offset) p.set('offset', String(offset));
    const s = p.toString(); return s ? `${base}?${s}` : base;
  };
  return {
    list: (sort, limit) => request('GET', listUrl(null, sort, limit)),
    // filter(query, sort, limit) ou filter(query, { sort, limit, offset })
    filter: (query, sort, limit) => {
      let offset;
      if (sort && typeof sort === 'object') { limit = sort.limit; offset = sort.offset; sort = sort.sort; }
      return request('GET', listUrl(query, sort, limit, offset));
    },
    // Nombre d'enregistrements correspondant au filtre (le serveur compte dans la base, sans tout transférer)
    async count(query) {
      const res = await fetch(listUrl(query, null, 1), { headers: CLIENT_HEADER, credentials: 'same-origin' });
      if (!res.ok) await handleResponse(res, base, true);
      return Number(res.headers.get('X-Total-Count') || 0);
    },
    get: (id) => request('GET', `${base}/${id}`),
    create: (data) => request('POST', base, { body: data }),
    update: (id, data) => request('PUT', `${base}/${id}`, { body: data }),
    delete: (id) => request('DELETE', `${base}/${id}`),
  };
}
// Les utilisateurs passent par les routes d'administration (jamais par le CRUD générique)
const userApi = {
  list: () => request('GET', '/api/admin/users'),
  update: (id, data) => request('PUT', `/api/admin/users/${id}`, { body: data }),
  delete: (id) => request('DELETE', `/api/admin/users/${id}`),
};
const entities = new Proxy({}, { get: (cache, name) => (name === 'User' ? userApi : (cache[name] ||= entityApi(String(name)))) });

const auth = {
  async me() { const r = await request('GET', '/api/auth/me', { expectSession: false }); markSession(true); return r.user; },
  // Session courante ou null (aucune erreur pour un visiteur non connecté)
  async session() { const r = await request('GET', '/api/auth/session', { expectSession: false }); markSession(!!r.user); return r.user; },
  async isAuthenticated() { try { await auth.me(); return true; } catch { return false; } },
  // Retourne { user } (session ouverte) ou { mfa_required, mfa_token }
  async loginViaEmailPassword(email, password) {
    const r = await request('POST', '/api/auth/login', { body: { email, password }, expectSession: false });
    if (r.user) markSession(true);
    return r;
  },
  async loginMfa(mfaToken, code) {
    const r = await request('POST', '/api/auth/mfa/login', { body: { mfa_token: mfaToken, code }, expectSession: false });
    markSession(true); return r;
  },
  register: (payload) => request('POST', '/api/auth/register', { body: payload, expectSession: false }),
  providers: () => request('GET', '/api/auth/providers', { expectSession: false }),
  async googlePending() { return (await request('GET', '/api/auth/google/pending', { expectSession: false })).pending; },
  async googleComplete(payload) { const r = await request('POST', '/api/auth/google/complete', { body: payload, expectSession: false }); markSession(true); return r; },
  async verifyOtp({ email, otpCode }) {
    const r = await request('POST', '/api/auth/verify-otp', { body: { email, otp_code: otpCode }, expectSession: false });
    markSession(true); return r;
  },
  resendOtp: (email) => request('POST', '/api/auth/resend-otp', { body: { email }, expectSession: false }),
  resetPasswordRequest: (email) => request('POST', '/api/auth/reset-request', { body: { email }, expectSession: false }),
  resetPassword: ({ resetToken, newPassword }) => request('POST', '/api/auth/reset-password', { body: { reset_token: resetToken, new_password: newPassword }, expectSession: false }),
  changePassword: (current_password, new_password) => request('POST', '/api/auth/change-password', { body: { current_password, new_password } }),
  async logoutAll() { await request('POST', '/api/auth/logout-all').catch(() => {}); markSession(false); session.del(ADMIN_UNTIL_KEY); },
  // logout(redirectTo?) : ferme la session puis redirige si demandé
  async logout(redirectTo) {
    markSession(false);
    try { await request('POST', '/api/auth/logout', { expectSession: false }); } catch { /* session déjà invalide */ }
    session.del(ADMIN_UNTIL_KEY);
    if (redirectTo) window.location.href = redirectTo;
  },
  redirectToLogin(returnTo) {
    const next = returnTo && returnTo.startsWith('/') && !returnTo.startsWith('//') ? `?redirect=${encodeURIComponent(returnTo)}` : '';
    window.location.href = `/login${next}`;
  },
  mfa: {
    status: () => request('GET', '/api/auth/mfa/status'),
    setup: () => request('POST', '/api/auth/mfa/setup'),
    enable: (code) => request('POST', '/api/auth/mfa/enable', { body: { code } }),
    disable: (password, code) => request('POST', '/api/auth/mfa/disable', { body: { password, code } }),
  },
};

// Compte : espace de stockage, droits RGPD
const account = {
  storage: () => request('GET', '/api/account/storage'),
  // Téléchargement de l'export : le navigateur reçoit un fichier JSON en pièce jointe
  async exportData() {
    const res = await fetch('/api/account/export', { headers: CLIENT_HEADER, credentials: 'same-origin' });
    if (!res.ok) { const d = await res.json().catch(() => ({})); throw new ApiError(d?.error?.message || `Erreur ${res.status}`, res.status, d?.error?.code, d); }
    const blob = await res.blob();
    const name = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') || '')?.[1] || 'revone-export.json';
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement('a'), { href: url, download: name });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return { name, size: blob.size };
  },
  async deleteAccount({ password, code, confirm }) {
    const r = await request('POST', '/api/account/delete', { body: { password, code, confirm } });
    markSession(false); session.del(ADMIN_UNTIL_KEY);
    return r;
  },
};

// Informations publiques du serveur (limite d'import, version) : mises en cache pour la session
let metaPromise = null;
export const getMeta = () => (metaPromise ||= request('GET', '/api/meta', { expectSession: false }).catch((e) => { metaPromise = null; throw e; }));

function upload(path, { file, onProgress, signal }) {
  let name = file.name || 'fichier';
  try { name = encodeURIComponent(name); } catch { /* nom non encodable : conservé tel quel */ }
  return request('POST', path, { raw: true, body: file, onProgress, signal, headers: { 'X-File-Name': name, 'Content-Type': file.type || 'application/octet-stream' } });
}
const integrations = { Core: { UploadFile: (a) => upload('/api/files/upload', a), UploadPublicFile: (a) => upload('/api/public-files/upload', a) } };

const links = {
  issueCode: (linkId, body) => request('POST', `/api/links/${linkId}/codes`, { body }),
  send: (linkId, body) => request('POST', `/api/links/${linkId}/send`, { body }),
  sessions: (linkId) => request('GET', `/api/links/${linkId}/sessions`),
  revokeSession: (linkId, sessionId) => request('POST', `/api/links/${linkId}/sessions/${sessionId}/revoke`),
  revokeAllSessions: (linkId) => request('POST', `/api/links/${linkId}/sessions/revoke-all`),
  verify: (linkId) => request('GET', `/api/links/${linkId}/verify`),
};
const requests = {
  approve: (id) => request('POST', `/api/requests/${id}/approve`),
  reject: (id) => request('POST', `/api/requests/${id}/reject`),
};
const collaborators = {
  invite: (body) => request('POST', '/api/collaborators/invite', { body }),
  resend: (id) => request('POST', `/api/collaborators/${id}/resend`),
  byToken: (token) => request('GET', `/api/collaborators/by-token/${token}`),
};
const files = {
  ensureFingerprint: (id, sequence, map) => request('POST', `/api/files/${id}/fingerprint`, { body: { sequence, map } }),
  // Accès personnel au lecteur sécurisé : renvoie { token, path }
  open: (id) => request('POST', `/api/files/${id}/open`),
};

// Explorateur : déplacement et copie en lot ({ file_ids, folder_ids, target }, target null = racine)
const explorer = {
  move: (body) => request('POST', '/api/explorer/move', { body }),
  copy: (body) => request('POST', '/api/explorer/copy', { body }),
};

// Lecteur sécurisé (sans compte)
const viewer = {
  info: (t) => request('GET', `/api/public/links/${t}`, { expectSession: false }),
  identify: (t, body) => request('POST', `/api/public/links/${t}/identify`, { body, expectSession: false }),
  unlock: (t, body) => request('POST', `/api/public/links/${t}/unlock`, { body, expectSession: false }),
  refresh: (t, body) => request('POST', `/api/public/links/${t}/session/refresh`, { body, expectSession: false }),
  request: (t, body) => request('POST', `/api/public/links/${t}/request`, { body, expectSession: false }),
  authorize: (t, body) => request('POST', `/api/public/links/${t}/authorize`, { body, expectSession: false }),
  // Les événements ne bloquent jamais la lecture ; une session fermée est en revanche remontée à l'appelant.
  event: (t, body) => request('POST', `/api/public/links/${t}/event`, { body, expectSession: false }).catch((e) => {
    if (e?.status === 401 || e?.status === 410) emit('revone:viewer-session-ended', { code: e.code, message: e.message, status: e.status });
    return null;
  }),
};

const admin = {
  async unlock(code) {
    const r = await request('POST', '/api/admin/unlock', { body: { code } });
    session.set(ADMIN_UNTIL_KEY, String(Date.parse(r.expires_at) || Date.now() + 3600_000));
    return r;
  },
  hasGrant: () => Number(session.get(ADMIN_UNTIL_KEY) || 0) > Date.now(),
  async grantStatus() {
    const r = await request('GET', '/api/admin/grant');
    if (r.active) session.set(ADMIN_UNTIL_KEY, String(Date.parse(r.expires_at))); else session.del(ADMIN_UNTIL_KEY);
    return r;
  },
  async lock() { session.del(ADMIN_UNTIL_KEY); await request('POST', '/api/admin/lock').catch(() => {}); },
  changeCode: (current_code, new_code, case_sensitive = false) => request('POST', '/api/admin/access-code', { body: { current_code, new_code, case_sensitive } }),
  codePolicy: () => request('GET', '/api/admin/access-code/policy'),
  stats: () => request('GET', '/api/admin/stats'),
  status: () => request('GET', '/api/admin/status'),
  smtp: () => request('GET', '/api/admin/smtp'),
  saveSmtp: (body) => request('PUT', '/api/admin/smtp', { body }),
  testSmtp: (to) => request('POST', '/api/admin/smtp/test', { body: { to } }),
  anchors: () => request('GET', '/api/admin/anchors'),
  createAnchor: () => request('POST', '/api/admin/anchors'),
  verifyAnchors: () => request('GET', '/api/admin/anchors/verify'),
  backups: () => request('GET', '/api/admin/backups'),
  runBackup: () => request('POST', '/api/admin/backups'),
  setQuota: (userId, mb) => request('PUT', `/api/admin/users/${userId}`, { body: { storage_quota_mb: mb } }),
};

export const db = { auth, account, entities, integrations, links, requests, collaborators, files, explorer, viewer, admin };
export default db;
