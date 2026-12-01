// Client API REVONE — remplace l'ancien SDK tiers. Parle à notre propre serveur (/api).
const TOKEN_KEY = 'revone_token';
const GRANT_KEY = 'revone_admin_grant';

export class ApiError extends Error {
  constructor(message, status, code, data) { super(message); this.name = 'ApiError'; this.status = status; this.code = code; this.data = data; }
}

const store = {
  get: (k, s = localStorage) => { try { return s.getItem(k); } catch { return null; } },
  set: (k, v, s = localStorage) => { try { s.setItem(k, v); } catch { /* stockage indisponible */ } },
  del: (k, s = localStorage) => { try { s.removeItem(k); } catch { /* ignore */ } },
};
export const getToken = () => store.get(TOKEN_KEY);
export const getAdminGrant = () => store.get(GRANT_KEY, sessionStorage);

export async function request(method, url, { body, raw, headers = {}, auth = true } = {}) {
  const h = { ...headers };
  if (!raw && body !== undefined) h['Content-Type'] = 'application/json';
  const token = getToken();
  if (auth && token) h.Authorization = `Bearer ${token}`;
  const grant = getAdminGrant();
  if (auth && grant) h['X-Admin-Grant'] = grant;
  let res;
  try {
    res = await fetch(url, { method, headers: h, credentials: 'same-origin', body: raw ? body : body !== undefined ? JSON.stringify(body) : undefined });
  } catch {
    throw new ApiError('Serveur injoignable. Vérifiez que l\'API REVONE est démarrée (npm run dev).', 0, 'network');
  }
  const isJson = (res.headers.get('content-type') || '').includes('json');
  const data = isJson ? await res.json().catch(() => ({})) : null;
  if (!res.ok) {
    if (res.status === 401 && token && !/\/auth\/(login|mfa)/.test(url)) store.del(TOKEN_KEY); // jeton expiré/invalide
    if (res.status === 403 && /grant|administrateur/i.test(data?.error?.message || '')) store.del(GRANT_KEY, sessionStorage);
    throw new ApiError(data?.error?.message || data?.detail || `Erreur ${res.status}`, res.status, data?.error?.code, data);
  }
  return data;
}

const q = (obj) => encodeURIComponent(JSON.stringify(obj));

function entityApi(name) {
  const base = `/api/entities/${name}`;
  const listUrl = (query, sort, limit) => {
    const p = new URLSearchParams();
    if (query && Object.keys(query).length) p.set('q', JSON.stringify(query));
    if (sort) p.set('sort', sort);
    if (limit) p.set('limit', String(limit));
    const s = p.toString(); return s ? `${base}?${s}` : base;
  };
  return {
    list: (sort, limit) => request('GET', listUrl(null, sort, limit)),
    // filter(query, sort, limit) ou filter(query, { sort, limit })
    filter: (query, sort, limit) => {
      if (sort && typeof sort === 'object') { limit = sort.limit; sort = sort.sort; }
      return request('GET', listUrl(query, sort, limit));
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

function setToken(t) { if (t) store.set(TOKEN_KEY, t); }
function clearSession() { store.del(TOKEN_KEY); store.del(GRANT_KEY, sessionStorage); }

const auth = {
  setToken,
  getToken,
  async me() { return (await request('GET', '/api/auth/me')).user; },
  async isAuthenticated() { if (!getToken()) return false; try { await auth.me(); return true; } catch { return false; } },
  // Retourne { user } (jeton enregistré) ou { mfa_required, mfa_token }
  async loginViaEmailPassword(email, password) {
    const r = await request('POST', '/api/auth/login', { body: { email, password }, auth: false });
    if (r.access_token) setToken(r.access_token);
    return r;
  },
  async loginMfa(mfaToken, code) {
    const r = await request('POST', '/api/auth/mfa/login', { body: { mfa_token: mfaToken, code }, auth: false });
    setToken(r.access_token); return r;
  },
  register: (payload) => request('POST', '/api/auth/register', { body: payload, auth: false }),
  async verifyOtp({ email, otpCode }) {
    const r = await request('POST', '/api/auth/verify-otp', { body: { email, otp_code: otpCode }, auth: false });
    if (r.access_token) setToken(r.access_token); return r;
  },
  resendOtp: (email) => request('POST', '/api/auth/resend-otp', { body: { email }, auth: false }),
  resetPasswordRequest: (email) => request('POST', '/api/auth/reset-request', { body: { email }, auth: false }),
  resetPassword: ({ resetToken, newPassword }) => request('POST', '/api/auth/reset-password', { body: { reset_token: resetToken, new_password: newPassword }, auth: false }),
  async changePassword(current_password, new_password) {
    const r = await request('POST', '/api/auth/change-password', { body: { current_password, new_password } });
    setToken(r.access_token); return r;
  },
  async logoutAll() { await request('POST', '/api/auth/logout-all').catch(() => {}); clearSession(); },
  // logout(redirectTo?) : efface la session puis redirige si demandé
  async logout(redirectTo) {
    try { await request('POST', '/api/auth/logout'); } catch { /* session déjà invalide */ }
    clearSession();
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

async function upload(path, { file }) {
  const r = await request('POST', path, { raw: true, body: file, headers: { 'X-File-Name': encodeURIComponent(file.name), 'Content-Type': file.type || 'application/octet-stream' } });
  return r;
}
const integrations = { Core: { UploadFile: (a) => upload('/api/files/upload', a), UploadPublicFile: (a) => upload('/api/public-files/upload', a) } };

const links = {
  issueCode: (linkId, body) => request('POST', `/api/links/${linkId}/codes`, { body }),
  send: (linkId, body) => request('POST', `/api/links/${linkId}/send`, { body }),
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
const files = { ensureFingerprint: (id, sequence, map) => request('POST', `/api/files/${id}/fingerprint`, { body: { sequence, map } }) };

// Lecteur sécurisé (sans compte)
const viewer = {
  info: (t) => request('GET', `/api/public/links/${t}`, { auth: false }),
  identify: (t, body) => request('POST', `/api/public/links/${t}/identify`, { body, auth: false }),
  unlock: (t, body) => request('POST', `/api/public/links/${t}/unlock`, { body, auth: false }),
  request: (t, body) => request('POST', `/api/public/links/${t}/request`, { body, auth: false }),
  authorize: (t, body) => request('POST', `/api/public/links/${t}/authorize`, { body, auth: false }),
  event: (t, body) => request('POST', `/api/public/links/${t}/event`, { body, auth: false }).catch(() => null),
};

const admin = {
  async unlock(code) { const r = await request('POST', '/api/admin/unlock', { body: { code } }); store.set(GRANT_KEY, r.grant, sessionStorage); return r; },
  hasGrant: () => !!getAdminGrant(),
  lock: () => store.del(GRANT_KEY, sessionStorage),
  changeCode: (current_code, new_code, case_sensitive = false) => request('POST', '/api/admin/access-code', { body: { current_code, new_code, case_sensitive } }),
  stats: () => request('GET', '/api/admin/stats'),
  status: () => request('GET', '/api/admin/status'),
  smtp: () => request('GET', '/api/admin/smtp'),
  saveSmtp: (body) => request('PUT', '/api/admin/smtp', { body }),
  testSmtp: (to) => request('POST', '/api/admin/smtp/test', { body: { to } }),
};

export const db = { auth, entities, integrations, links, requests, collaborators, files, viewer, admin };
export default db;
