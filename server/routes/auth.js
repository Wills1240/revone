// Authentification : inscription + OTP e-mail, connexion, MFA TOTP, mot de passe oublié, compte (export, suppression).
import {
  nowIso, userByEmail, userById, publicUser, insertEntity, updateEntity, findEntity, countUsers, createUser, updateUser,
  recordLogin, recordFailedLogin, putOtp, getOtp, getOtpByHash, bumpOtpAttempts, deleteOtp, countAdmins,
} from '../db/index.js';
import { HttpError, badRequest, unauthorized } from '../http.js';
import { config } from '../config.js';
import {
  hashPassword, verifyPassword, needsRehash, DUMMY_HASH, passwordIssue, randomDigits, randomToken, sha256, hmac, safeEqual,
  newId, newTotpSecret, verifyTotp, totpUri, encrypt, decrypt, signToken, verifyToken, randomCode,
} from '../security.js';
import { limited, rateReset } from '../limits.js';
import { issueAccessToken, setSessionCookie, clearSessionCookies, requireUser, isWebClient } from '../auth.js';
import { sendMail, otpMail, resetMail, accountDeletedMail, welcomeMail } from '../mailer.js';
import { deliver, notifySecurity } from '../mail/notify.js';
import { closeStreams } from '../realtime.js';
import { purgeUser, exportUserData } from '../account.js';
import { log } from '../logger.js';

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const normEmail = (e) => String(e || '').trim().toLowerCase();
const OTP_TTL_MIN = 15;

async function issueOtp(email) {
  const code = randomDigits(6);
  putOtp(email, 'verify', hmac(`otp:${email}:${code}`), new Date(Date.now() + OTP_TTL_MIN * 60000).toISOString());
  await sendMail({ to: email, ...otpMail(code) });
}

// Rôle admin : e-mails listés dans ADMIN_EMAILS. En développement seulement, et à défaut de liste, le tout premier compte.
export const roleFor = (email) => (config.adminEmails.includes(email) || (!config.isProd && config.adminEmails.length === 0 && countUsers() === 0) ? 'admin' : 'user');

// Profil collecté à l'inscription (formulaire ou finalisation Google)
export function saveSignupProfile(user, first, last, profile) {
  const p = profile && typeof profile === 'object' ? profile : {};
  const profileData = {
    first_name: first, last_name: last, company: String(p.company || '').slice(0, 160), role: String(p.role || '').slice(0, 120), sector: String(p.sector || '').slice(0, 120),
    company_size: String(p.company_size || '').slice(0, 60), country: String(p.country || '').slice(0, 80),
    use_cases: Array.isArray(p.use_cases) ? p.use_cases.slice(0, 20).map((x) => String(x).slice(0, 120)) : [], main_problem: String(p.main_problem || '').slice(0, 200),
    sharing_frequency: String(p.sharing_frequency || '').slice(0, 80), acquisition_source: String(p.acquisition_source || '').slice(0, 120),
    acquisition_referrer: String(p.acquisition_referrer || '').slice(0, 200), previously_used_tools: String(p.previously_used_tools || '').slice(0, 300),
    accepts_marketing: !!p.accepts_marketing, plan: 'starter', terms_accepted_at: nowIso(),
    notify_first_view: true, notify_incidents: true, weekly_digest: true, onboarding_done: false,
  };
  const existingProfile = findEntity('Profile', { created_by_id: user.id });
  if (existingProfile) updateEntity('Profile', existingProfile.id, profileData);
  else insertEntity('Profile', profileData, user);
}

// Ouvre la session : cookie HttpOnly pour le web ; jeton dans le corps pour le mobile et les intégrations.
export function loginPayload(ctx, user) {
  const token = issueAccessToken(user);
  recordLogin(user.id);
  setSessionCookie(ctx.res, token);
  const body = { user: publicUser(userById(user.id)) };
  if (!isWebClient(ctx.req)) body.access_token = token;
  return body;
}

// Compte créé avec Google : un mot de passe doit être défini avant les actions qui l'exigent
function requirePassword(user) {
  if (!user.password_hash) throw new HttpError(400, 'Ce compte se connecte avec Google. Définissez d\'abord un mot de passe avec « Mot de passe oublié », puis recommencez.', 'password_not_set');
}

// Contrôle du mot de passe (et du code MFA si actif) avant une action sensible sur le compte.
async function confirmIdentity(user, { password, code }) {
  requirePassword(user);
  if (!(await verifyPassword(String(password || ''), user.password_hash))) throw new HttpError(401, 'Mot de passe incorrect.', 'invalid_credentials');
  if (user.mfa_enabled && !verifyTotp(decrypt(user.totp_secret), code)) throw new HttpError(401, 'Code de double authentification invalide.', 'invalid_mfa');
}

export function registerAuthRoutes(r) {
  // Inscription
  r.post('/api/auth/register', async (ctx) => {
    limited(`reg:${ctx.ip}`, 10, 3600_000);
    const b = ctx.body; const email = normEmail(b.email);
    if (!EMAIL_RE.test(email) || email.length > 200) throw badRequest('Adresse e-mail invalide.');
    const issue = passwordIssue(b.password); if (issue) throw badRequest(issue);
    if (b.accept_terms === false) throw badRequest('Vous devez accepter les conditions d\'utilisation.');
    const first = String(b.first_name || '').trim().slice(0, 80), last = String(b.last_name || '').trim().slice(0, 80);
    const existing = userByEmail(email);
    if (existing && existing.email_verified) throw new HttpError(409, 'Un compte avec cet e-mail existe déjà.', 'already_exists');
    let user = existing;
    const passwordHash = await hashPassword(b.password);
    if (existing) {
      user = updateUser(existing.id, { password_hash: passwordHash, full_name: `${first} ${last}`.trim() || existing.full_name });
    } else {
      user = createUser({ id: newId(), email, fullName: `${first} ${last}`.trim(), passwordHash, role: roleFor(email) });
    }
    saveSignupProfile(user, first, last, b.profile);
    await issueOtp(email);
    return { ok: true, email, message: 'Code de vérification envoyé.' };
  });

  r.post('/api/auth/verify-otp', async (ctx) => {
    const email = normEmail(ctx.body.email); const code = String(ctx.body.otp_code || ctx.body.otpCode || '').replace(/\s/g, '');
    limited(`otp:${ctx.ip}`, 30, 3600_000);
    const row = getOtp(email, 'verify');
    const user = userByEmail(email);
    if (!row || !user) throw badRequest('Code invalide ou expiré.', 'invalid_otp');
    if (row.attempts >= 5) throw new HttpError(429, 'Trop d\'essais. Demandez un nouveau code.', 'rate_limited');
    if (new Date(row.expires_at) < new Date()) throw badRequest('Code expiré. Demandez-en un nouveau.', 'expired_otp');
    if (!safeEqual(row.code_hash, hmac(`otp:${email}:${code}`))) {
      bumpOtpAttempts(email, 'verify');
      throw badRequest('Code invalide. Vérifiez votre e-mail et réessayez.', 'invalid_otp');
    }
    deleteOtp(email, 'verify');
    updateUser(user.id, { email_verified: 1 });
    const verified = userById(user.id);
    if (!user.email_verified) deliver(verified.email, welcomeMail({ name: verified.full_name || verified.email }));
    return loginPayload(ctx, verified);
  });

  r.post('/api/auth/resend-otp', async (ctx) => {
    const email = normEmail(ctx.body.email);
    limited(`resend:${email}`, 5, 3600_000); limited(`resendip:${ctx.ip}`, 20, 3600_000);
    const user = userByEmail(email);
    if (user && !user.email_verified) await issueOtp(email);
    return { ok: true };
  });

  // Connexion
  r.post('/api/auth/login', async (ctx) => {
    const email = normEmail(ctx.body.email); const password = String(ctx.body.password || '');
    limited(`login:${ctx.ip}`, 30, 15 * 60_000);
    const user = userByEmail(email);
    const generic = new HttpError(401, 'E-mail ou mot de passe incorrect.', 'invalid_credentials');
    if (!user) { await verifyPassword(password, await DUMMY_HASH); throw generic; } // temps de réponse identique
    if (!user.password_hash) throw new HttpError(401, 'Ce compte se connecte avec Google. Utilisez le bouton « Continuer avec Google ».', 'google_account');
    if (user.locked_until && new Date(user.locked_until) > new Date()) throw new HttpError(429, 'Compte temporairement verrouillé après plusieurs échecs. Réessayez dans quelques minutes.', 'locked');
    if (!(await verifyPassword(password, user.password_hash))) {
      const fails = user.failed_logins + 1;
      recordFailedLogin(user.id, fails, fails >= 5 ? new Date(Date.now() + 15 * 60000).toISOString() : null);
      if (fails === 5) { log.warn('auth.account_locked', { user: user.id, ip: ctx.ip }); notifySecurity(user, 'locked', ctx.ip); }
      throw generic;
    }
    // Empreinte au format historique ou trop faible : re-hachage transparent avec les paramètres actuels
    if (needsRehash(user.password_hash)) updateUser(user.id, { password_hash: await hashPassword(password) });
    if (!user.email_verified) {
      await issueOtp(email);
      throw new HttpError(403, 'E-mail non vérifié. Un nouveau code vient d\'être envoyé.', 'email_not_verified');
    }
    if (user.mfa_enabled) {
      return { mfa_required: true, mfa_token: signToken({ kind: 'mfa', sub: user.id, tv: user.token_version }, 300) };
    }
    return loginPayload(ctx, user);
  });

  // Session courante. Le cookie est renouvelé s'il a plus d'un jour (session glissante).
  r.get('/api/auth/me', (ctx) => {
    const u = requireUser(ctx);
    if (ctx.auth?.via === 'cookie' && ctx.auth.payload && Date.now() / 1000 - ctx.auth.payload.iat > 86400) setSessionCookie(ctx.res, issueAccessToken(u));
    return { user: publicUser(u) };
  });
  // État de session sans erreur : utilisé au chargement de l'application (un visiteur non connecté n'est pas une erreur)
  r.get('/api/auth/session', (ctx) => ({ user: ctx.user ? publicUser(ctx.user) : null }));
  r.post('/api/auth/logout', (ctx) => {
    clearSessionCookies(ctx.res);
    return { ok: true };
  });
  // Déconnexion de tous les appareils
  r.post('/api/auth/logout-all', (ctx) => {
    const u = requireUser(ctx);
    updateUser(u.id, {}, { bumpTokenVersion: true });
    clearSessionCookies(ctx.res);
    closeStreams(u.id);
    return { ok: true };
  });

  // Changement de mot de passe (connecté)
  r.post('/api/auth/change-password', async (ctx) => {
    const u = requireUser(ctx);
    limited(`chpw:${u.id}`, 10, 3600_000);
    requirePassword(u);
    if (!(await verifyPassword(String(ctx.body.current_password || ''), u.password_hash))) throw new HttpError(401, 'Mot de passe actuel incorrect.', 'invalid_credentials');
    const issue = passwordIssue(ctx.body.new_password); if (issue) throw badRequest(issue);
    const updated = updateUser(u.id, { password_hash: await hashPassword(ctx.body.new_password) }, { bumpTokenVersion: true });
    closeStreams(u.id);
    notifySecurity(u, 'password_changed', ctx.ip);
    return loginPayload(ctx, updated);
  });

  // Mot de passe oublié
  r.post('/api/auth/reset-request', async (ctx) => {
    const email = normEmail(ctx.body.email);
    limited(`rst:${ctx.ip}`, 10, 3600_000); limited(`rstm:${email}`, 3, 3600_000);
    // Choix produit : une adresse sans compte est annoncée clairement (l'inscription le révèle déjà) ; les essais restent limités
    const user = userByEmail(email);
    if (!user) throw new HttpError(404, 'Aucun compte REVONE n\'est associé à cette adresse e-mail.', 'account_not_found');
    const token = randomToken(32);
    putOtp(email, 'reset', sha256(token), new Date(Date.now() + 3600_000).toISOString());
    const url = `${config.appUrl}/reset-password?token=${token}&email=${encodeURIComponent(email)}`;
    try { await sendMail({ to: email, ...resetMail(url) }); } catch (e) {
      log.warn('mail.reset_failed', { error: e.message });
      throw new HttpError(502, 'L\'e-mail n\'a pas pu être envoyé. Réessayez dans quelques instants.', 'mail_failed');
    }
    return { ok: true };
  });
  r.post('/api/auth/reset-password', async (ctx) => {
    limited(`rstc:${ctx.ip}`, 20, 3600_000);
    const token = String(ctx.body.reset_token || ctx.body.resetToken || '');
    const newPassword = ctx.body.new_password || ctx.body.newPassword;
    const issue = passwordIssue(newPassword); if (issue) throw badRequest(issue);
    const row = token ? getOtpByHash('reset', sha256(token)) : null;
    if (!row || new Date(row.expires_at) < new Date()) throw badRequest('Lien invalide ou expiré. Refaites une demande.', 'invalid_token');
    const user = userByEmail(row.email); if (!user) throw badRequest('Lien invalide.', 'invalid_token');
    deleteOtp(row.email, 'reset'); // usage unique, avant tout traitement asynchrone
    updateUser(user.id, { password_hash: await hashPassword(newPassword), failed_logins: 0, locked_until: null, email_verified: 1 }, { bumpTokenVersion: true });
    closeStreams(user.id);
    notifySecurity(user, 'password_changed', ctx.ip);
    return { ok: true };
  });

  // MFA TOTP
  r.post('/api/auth/mfa/login', (ctx) => {
    limited(`mfa:${ctx.ip}`, 20, 15 * 60_000);
    const p = verifyToken(ctx.body.mfa_token, 'mfa'); if (!p) throw unauthorized('Session MFA expirée. Reconnectez-vous.');
    limited(`mfau:${p.sub}`, 8, 15 * 60_000);
    const user = userById(p.sub); if (!user || !user.mfa_enabled || (p.tv !== undefined && p.tv !== user.token_version)) throw unauthorized();
    const code = String(ctx.body.code || '').trim();
    let ok = verifyTotp(decrypt(user.totp_secret), code);
    if (!ok) { // code de secours
      const codes = JSON.parse(user.backup_codes || '[]'); const h = hmac(`backup:${code.toUpperCase().replace(/[\s-]/g, '')}`);
      const idx = codes.indexOf(h);
      if (idx >= 0) { codes.splice(idx, 1); updateUser(user.id, { backup_codes: JSON.stringify(codes) }); ok = true; log.info('auth.backup_code_used', { user: user.id, left: codes.length }); }
    }
    if (!ok) throw new HttpError(401, 'Code invalide.', 'invalid_mfa');
    rateReset(`mfau:${p.sub}`);
    return loginPayload(ctx, userById(user.id));
  });
  r.get('/api/auth/mfa/status', (ctx) => {
    const u = requireUser(ctx);
    return { enabled: !!u.mfa_enabled, backup_codes_left: JSON.parse(u.backup_codes || '[]').length };
  });
  r.post('/api/auth/mfa/setup', async (ctx) => {
    const u = requireUser(ctx);
    if (u.mfa_enabled) throw badRequest('La double authentification est déjà active.');
    const secret = newTotpSecret();
    updateUser(u.id, { pending_totp_secret: encrypt(secret) });
    return { secret, otpauth_uri: totpUri(secret, u.email) };
  });
  r.post('/api/auth/mfa/enable', (ctx) => {
    const u = requireUser(ctx); limited(`mfaen:${u.id}`, 10, 15 * 60_000);
    if (!u.pending_totp_secret) throw badRequest('Démarrez d\'abord la configuration.');
    const secret = decrypt(u.pending_totp_secret);
    if (!verifyTotp(secret, ctx.body.code)) throw badRequest('Code invalide. Vérifiez l\'heure de votre téléphone.', 'invalid_mfa');
    const plain = Array.from({ length: 8 }, () => randomCode(10));
    updateUser(u.id, { totp_secret: encrypt(secret), pending_totp_secret: null, mfa_enabled: 1, backup_codes: JSON.stringify(plain.map((c) => hmac(`backup:${c}`))) });
    notifySecurity(u, 'mfa_enabled', ctx.ip);
    return { enabled: true, backup_codes: plain };
  });
  r.post('/api/auth/mfa/disable', async (ctx) => {
    const u = requireUser(ctx); limited(`mfadis:${u.id}`, 10, 15 * 60_000);
    if (u.role === 'admin' && config.adminRequireMfa) throw badRequest('La double authentification est obligatoire pour les administrateurs.', 'mfa_required');
    await confirmIdentity(u, { password: ctx.body.password, code: ctx.body.code });
    updateUser(u.id, { totp_secret: null, pending_totp_secret: null, mfa_enabled: 0, backup_codes: null });
    notifySecurity(u, 'mfa_disabled', ctx.ip);
    return { enabled: false };
  });

  // Droits RGPD : export et suppression du compte, en libre-service
  r.get('/api/account/export', (ctx) => {
    const u = requireUser(ctx);
    limited(`export:${u.id}`, 5, 3600_000, 'Trop d\'exports. Réessayez dans une heure.');
    const data = exportUserData(u);
    const body = JSON.stringify(data, null, 2);
    const stamp = new Date().toISOString().slice(0, 10);
    ctx.res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="revone-export-${stamp}.json"`,
      'Content-Length': Buffer.byteLength(body),
      'Cache-Control': 'no-store',
    });
    ctx.res.end(body);
    log.info('account.exported', { user: u.id });
    return 'raw';
  });
  r.post('/api/account/delete', async (ctx) => {
    const u = requireUser(ctx);
    limited(`delacc:${u.id}`, 5, 3600_000);
    if (String(ctx.body.confirm || '').trim().toUpperCase() !== 'SUPPRIMER') throw badRequest('Saisissez SUPPRIMER pour confirmer.', 'confirmation_required');
    await confirmIdentity(u, { password: ctx.body.password, code: ctx.body.code });
    if (u.role === 'admin' && countAdmins() <= 1) throw badRequest('Vous êtes le dernier administrateur : désignez-en un autre avant de supprimer votre compte.', 'last_admin');
    const email = u.email;
    const summary = await purgeUser(u.id);
    closeStreams(u.id);
    clearSessionCookies(ctx.res);
    sendMail({ to: email, ...accountDeletedMail() }).catch((e) => log.warn('mail.account_deleted_failed', { error: e.message }));
    log.info('account.deleted', { user: u.id, ...summary });
    return { ok: true, deleted: summary };
  });
}
