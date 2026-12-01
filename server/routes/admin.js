// Administration : code d'accès admin (haché, jamais exposé), utilisateurs, statistiques, santé.
import { db, kvGet, kvSet, userById, publicUser, selectEntities, nowIso } from '../db.js';
import { HttpError, badRequest, forbidden, notFound } from '../http.js';
import { config } from '../config.js';
import { hmac, safeEqual, randomCode, rateLimit, rateReset, encrypt } from '../security.js';
import { requireUser, requireAdmin, issueAdminGrant } from '../auth.js';
import { mailerMode, outbox, getSmtp, sendMail } from '../mailer.js';
import { afterDelete } from './entities.js';
import { removeUploadByUrl } from './entities.js';

// Deux modes : « insensible à la casse » (défaut : Revone123 = REVONE123 = revone123) ou « sensible » (casse exacte).
// Le mode insensible garde le format historique, donc les codes déjà enregistrés restent valides.
export const adminCodeHash = (code, caseSensitive) => (caseSensitive ? hmac(`adminCS:${String(code).trim()}`) : hmac(`admin:${String(code).trim().toUpperCase()}`));
const isCaseSensitive = () => kvGet('admin_code_cs') === '1';
export const checkAdminCode = (code) => safeEqual(kvGet('admin_code_hash') || '', adminCodeHash(code || '', isCaseSensitive()));
const hashAdminCode = (c) => adminCodeHash(c, false);

// Code initial : ADMIN_ACCESS_CODE si défini, sinon « Revone123 ». À changer depuis Admin → Sécurité.
export const DEFAULT_ADMIN_CODE = 'Revone123';
export function ensureAdminCode() {
  const initial = config.adminAccessCode || DEFAULT_ADMIN_CODE;
  // Migration unique (v2) : les bases créées par une version précédente avaient un code initial aléatoire ou différent.
  // Une seule fois, il est remplacé par Revone123 (ou ADMIN_ACCESS_CODE) ; les changements faits ensuite dans l'admin sont conservés.
  if (kvGet('admin_code_v') !== '2') {
    const existed = !!kvGet('admin_code_hash');
    kvSet('admin_code_hash', hashAdminCode(initial));
    kvSet('admin_code_cs', '0');
    kvSet('admin_code_v', '2');
    console.log(`\n🔐 Code d'accès administrateur ${existed ? 'réinitialisé (mise à jour)' : 'initial'} : ${config.adminAccessCode ? '(valeur de ADMIN_ACCESS_CODE)' : DEFAULT_ADMIN_CODE}  — modifiable dans Admin → Sécurité\n`);
  }
}

export function purgeUser(id) {
  for (const f of selectEntities('TrackedFile', { created_by_id: id })) {
    db.prepare("DELETE FROM entities WHERE entity='TrackedFile' AND id = ?").run(f.id);
    afterDelete('TrackedFile', f);
  }
  db.prepare("DELETE FROM entities WHERE entity IN ('Profile','Alert','DocumentCollaborator') AND (created_by_id = ? OR json_extract(data,'$.owner_id') = ?)").run(id, id);
  for (const up of db.prepare('SELECT id FROM uploads WHERE owner_id = ?').all(id)) removeUploadByUrl(`/api/files/${up.id}`);
  db.prepare('DELETE FROM users WHERE id = ?').run(id);
}

export function registerAdminRoutes(r) {
  r.post('/api/admin/unlock', (ctx) => {
    const u = requireUser(ctx);
    if (u.role !== 'admin') throw forbidden('Réservé aux administrateurs.');
    const rl = rateLimit(`adm:${u.id}`, 5, 15 * 60_000);
    if (!rl.ok) throw new HttpError(429, `Trop d'essais. Réessayez dans ${Math.ceil(rl.retryAfter / 60)} min.`, 'rate_limited');
    if (!checkAdminCode(ctx.body.code)) throw new HttpError(401, `Code d'accès incorrect. ${isCaseSensitive() ? 'Les majuscules/minuscules comptent.' : 'Majuscules et minuscules sont acceptées.'}`, 'invalid_code');
    rateReset(`adm:${u.id}`);
    return { grant: issueAdminGrant(u), expires_in: 3600 };
  });

  r.post('/api/admin/access-code', (ctx) => {
    requireAdmin(ctx);
    if (!checkAdminCode(ctx.body.current_code)) throw new HttpError(401, 'Code actuel incorrect.', 'invalid_code');
    const next = String(ctx.body.new_code || '').trim();
    const cs = !!ctx.body.case_sensitive;
    if (!/^\S{4,64}$/.test(next)) throw badRequest('Le code doit contenir 4 à 64 caractères, sans espace (lettres, chiffres, symboles).');
    kvSet('admin_code_hash', adminCodeHash(next, cs));
    kvSet('admin_code_cs', cs ? '1' : '0');
    return { ok: true, case_sensitive: cs };
  });
  r.get('/api/admin/access-code/policy', (ctx) => { requireAdmin(ctx); return { case_sensitive: isCaseSensitive(), min: 4, max: 64 }; });

  r.get('/api/admin/status', (ctx) => {
    requireAdmin(ctx);
    return { mailer: mailerMode(), has_admin_code: !!kvGet('admin_code_hash'), node: process.version, uptime_s: Math.round(process.uptime()) };
  });

  r.get('/api/admin/users', (ctx) => {
    requireAdmin(ctx);
    return db.prepare('SELECT * FROM users ORDER BY created_date DESC').all().map((u) => {
      const files = db.prepare("SELECT COUNT(*) n FROM entities WHERE entity='TrackedFile' AND created_by_id = ?").get(u.id).n;
      return { ...publicUser(u), files_count: files };
    });
  });
  r.put('/api/admin/users/:id', (ctx) => {
    const me = requireAdmin(ctx);
    const target = userById(ctx.params.id); if (!target) throw notFound();
    const role = ctx.body.role;
    if (!['admin', 'user'].includes(role)) throw badRequest('Rôle invalide.');
    if (target.id === me.id) throw badRequest('Vous ne pouvez pas modifier votre propre rôle.');
    db.prepare('UPDATE users SET role = ?, token_version = token_version + 1, updated_date = ? WHERE id = ?').run(role, nowIso(), target.id);
    return publicUser(userById(target.id));
  });
  r.delete('/api/admin/users/:id', (ctx) => {
    const me = requireAdmin(ctx);
    const target = userById(ctx.params.id); if (!target) throw notFound();
    if (target.id === me.id) throw badRequest('Vous ne pouvez pas supprimer votre propre compte.');
    if (target.role === 'admin' && db.prepare("SELECT COUNT(*) n FROM users WHERE role='admin'").get().n <= 1) throw badRequest('Impossible de supprimer le dernier administrateur.');
    purgeUser(target.id);
    return { ok: true };
  });

  // Statistiques agrégées de la plateforme (sans exposer le contenu privé des utilisateurs)
  r.get('/api/admin/stats', (ctx) => {
    requireAdmin(ctx);
    const count = (e, extra = '') => db.prepare(`SELECT COUNT(*) n FROM entities WHERE entity = ? ${extra}`).get(e).n;
    const since = new Date(Date.now() - 24 * 3600_000).toISOString();
    return {
      users: db.prepare('SELECT COUNT(*) n FROM users').get().n,
      admins: db.prepare("SELECT COUNT(*) n FROM users WHERE role='admin'").get().n,
      files: count('TrackedFile'), links: count('ProtectedLink'),
      active_links: db.prepare("SELECT COUNT(*) n FROM entities WHERE entity='ProtectedLink' AND COALESCE(json_extract(data,'$.is_revoked'),0) = 0").get().n,
      alerts: count('Alert'), events: count('TrackingEvent'),
      events_24h: db.prepare("SELECT COUNT(*) n FROM entities WHERE entity='TrackingEvent' AND created_date >= ?").get(since).n,
      critical_alerts: db.prepare("SELECT COUNT(*) n FROM entities WHERE entity='Alert' AND json_extract(data,'$.severity') = 'critical'").get().n,
      pending_requests: db.prepare("SELECT COUNT(*) n FROM entities WHERE entity='AccessRequest' AND json_extract(data,'$.status') = 'pending'").get().n,
      messages_new: db.prepare("SELECT COUNT(*) n FROM entities WHERE entity='ContactMessage' AND json_extract(data,'$.status') = 'new'").get().n,
    };
  });

  // ── SMTP configurable depuis l'administration ─────────────────────────────
  const smtpView = () => { const c = getSmtp(); return { host: c.host, port: c.port, secure: !!c.secure, user: c.user, from: c.from, has_password: !!c.pass, source: c.source, mode: mailerMode() }; };
  r.get('/api/admin/smtp', (ctx) => { requireAdmin(ctx); return smtpView(); });
  r.put('/api/admin/smtp', (ctx) => {
    requireAdmin(ctx);
    const b = ctx.body;
    if (!b.host) { kvSet('smtp', ''); return smtpView(); } // hôte vide = retour à la configuration .env / mode console
    if (!/^[A-Za-z0-9.-]+$/.test(String(b.host))) throw badRequest('Hôte SMTP invalide.');
    const port = Number(b.port); if (!Number.isInteger(port) || port < 1 || port > 65535) throw badRequest('Port invalide.');
    const prev = (() => { try { return JSON.parse(kvGet('smtp') || '{}'); } catch { return {}; } })();
    const pass = b.pass === undefined || b.pass === '••••••••' ? prev.pass || '' : encrypt(String(b.pass));
    kvSet('smtp', JSON.stringify({ host: String(b.host).trim(), port, secure: !!b.secure, user: String(b.user || '').trim(), pass, from: String(b.from || '').trim() || config.smtp.from }));
    return smtpView();
  });
  r.post('/api/admin/smtp/test', async (ctx) => {
    requireAdmin(ctx);
    if (!rateLimit(`smtptest:${ctx.user.id}`, 10, 600_000).ok) throw new HttpError(429, 'Trop de tests. Patientez quelques minutes.', 'rate_limited');
    const to = String(ctx.body.to || ctx.user.email).trim();
    try {
      const res = await sendMail({ to, subject: 'REVONE — test SMTP', text: 'Si vous lisez ce message, la configuration SMTP de REVONE fonctionne.' });
      return { ok: true, delivered: res.delivered, mode: res.mode };
    } catch (e) { throw new HttpError(502, `Échec d'envoi SMTP : ${e.message}`, 'smtp_failed'); }
  });

  r.get('/api/health', () => ({ ok: true, time: nowIso(), mailer: mailerMode() }));
  if (!config.isProd) r.get('/api/dev/outbox', () => ({ mailer: mailerMode(), messages: [...outbox].reverse() }));
}
