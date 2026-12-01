// Authentification : inscription + OTP e-mail, connexion, MFA TOTP, réinitialisation du mot de passe.
import { db, nowIso, userByEmail, userById, publicUser, insertEntity } from '../db.js';
import { HttpError, badRequest, unauthorized, forbidden } from '../http.js';
import { config } from '../config.js';
import {
  hashPassword, verifyPassword, passwordIssue, randomDigits, randomToken, sha256, hmac, safeEqual,
  rateLimit, rateReset, newId, newTotpSecret, verifyTotp, totpUri, encrypt, decrypt, signToken, verifyToken, randomCode,
} from '../security.js';
import { issueAccessToken, sessionCookie, requireUser } from '../auth.js';
import { sendMail, otpMail } from '../mailer.js';
import { esc } from '../mailer.js';

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const normEmail = (e) => String(e || '').trim().toLowerCase();
const OTP_TTL_MIN = 15;

function limited(key, max, windowMs) {
  const r = rateLimit(key, max, windowMs);
  if (!r.ok) throw new HttpError(429, `Trop de tentatives. Réessayez dans ${Math.ceil(r.retryAfter / 60)} min.`, 'rate_limited', { retryAfter: r.retryAfter });
}

async function issueOtp(email) {
  const code = randomDigits(6);
  db.prepare('INSERT OR REPLACE INTO otps (email, kind, code_hash, expires_at, attempts, created_date) VALUES (?,?,?,?,0,?)')
    .run(email, 'verify', hmac(`otp:${email}:${code}`), new Date(Date.now() + OTP_TTL_MIN * 60000).toISOString(), nowIso());
  await sendMail({ to: email, ...otpMail(code, 'verify') });
}

function loginPayload(res, user) {
  const token = issueAccessToken(user);
  db.prepare('UPDATE users SET last_login = ?, failed_logins = 0, locked_until = NULL WHERE id = ?').run(nowIso(), user.id);
  res.setHeader('Set-Cookie', sessionCookie(token));
  return { access_token: token, user: publicUser(userById(user.id)) };
}

export function registerAuthRoutes(r) {
  // ── Inscription ──────────────────────────────────────────────────────────
  r.post('/api/auth/register', async (ctx) => {
    limited(`reg:${ctx.ip}`, 10, 3600_000);
    const b = ctx.body; const email = normEmail(b.email);
    if (!EMAIL_RE.test(email) || email.length > 200) throw badRequest('Adresse e-mail invalide.');
    const issue = passwordIssue(b.password); if (issue) throw badRequest(issue);
    const first = String(b.first_name || '').trim().slice(0, 80), last = String(b.last_name || '').trim().slice(0, 80);
    const existing = userByEmail(email);
    if (existing && existing.email_verified) throw new HttpError(409, 'Un compte avec cet e-mail existe déjà.', 'already_exists');
    let user = existing;
    const now = nowIso();
    if (existing) {
      db.prepare('UPDATE users SET password_hash = ?, full_name = ?, updated_date = ? WHERE id = ?').run(hashPassword(b.password), `${first} ${last}`.trim() || existing.full_name, now, existing.id);
    } else {
      const count = db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
      // Rôle admin : e-mails listés dans ADMIN_EMAILS ; à défaut, le tout premier compte créé.
      const isAdmin = config.adminEmails.includes(email) || (config.adminEmails.length === 0 && count === 0);
      const id = newId();
      db.prepare('INSERT INTO users (id,email,full_name,password_hash,role,email_verified,created_date,updated_date) VALUES (?,?,?,?,?,0,?,?)')
        .run(id, email, `${first} ${last}`.trim(), hashPassword(b.password), isAdmin ? 'admin' : 'user', now, now);
      user = userByEmail(email);
    }
    // Profil commercial collecté à l'inscription (enregistré — il n'était jamais persisté auparavant)
    const p = b.profile && typeof b.profile === 'object' ? b.profile : {};
    const profileData = {
      first_name: first, last_name: last, company: String(p.company || '').slice(0, 160), role: String(p.role || '').slice(0, 120), sector: String(p.sector || '').slice(0, 120),
      company_size: String(p.company_size || '').slice(0, 60), country: String(p.country || '').slice(0, 80),
      use_cases: Array.isArray(p.use_cases) ? p.use_cases.slice(0, 20).map(String) : [], main_problem: String(p.main_problem || '').slice(0, 200),
      sharing_frequency: String(p.sharing_frequency || '').slice(0, 80), acquisition_source: String(p.acquisition_source || '').slice(0, 120),
      acquisition_referrer: String(p.acquisition_referrer || '').slice(0, 200), previously_used_tools: String(p.previously_used_tools || '').slice(0, 300),
      accepts_marketing: !!p.accepts_marketing, plan: 'starter',
    };
    const existingProfile = db.prepare("SELECT id FROM entities WHERE entity='Profile' AND created_by_id=?").get(user.id);
    if (existingProfile) db.prepare('UPDATE entities SET data=?, updated_date=? WHERE id=?').run(JSON.stringify(profileData), now, existingProfile.id);
    else insertEntity('Profile', profileData, user);
    await issueOtp(email);
    return { ok: true, email, message: 'Code de vérification envoyé.' };
  });

  r.post('/api/auth/verify-otp', async (ctx, res) => {
    const email = normEmail(ctx.body.email); const code = String(ctx.body.otp_code || ctx.body.otpCode || '').replace(/\s/g, '');
    limited(`otp:${ctx.ip}`, 30, 3600_000);
    const row = db.prepare("SELECT * FROM otps WHERE email = ? AND kind = 'verify'").get(email);
    const user = userByEmail(email);
    if (!row || !user) throw badRequest('Code invalide ou expiré.', 'invalid_otp');
    if (row.attempts >= 5) throw new HttpError(429, 'Trop d\'essais. Demandez un nouveau code.', 'rate_limited');
    if (new Date(row.expires_at) < new Date()) throw badRequest('Code expiré. Demandez-en un nouveau.', 'expired_otp');
    if (!safeEqual(row.code_hash, hmac(`otp:${email}:${code}`))) {
      db.prepare("UPDATE otps SET attempts = attempts + 1 WHERE email = ? AND kind = 'verify'").run(email);
      throw badRequest('Code invalide. Vérifiez votre e-mail et réessayez.', 'invalid_otp');
    }
    db.prepare("DELETE FROM otps WHERE email = ? AND kind = 'verify'").run(email);
    db.prepare('UPDATE users SET email_verified = 1, updated_date = ? WHERE id = ?').run(nowIso(), user.id);
    return loginPayload(res, userById(user.id));
  });

  r.post('/api/auth/resend-otp', async (ctx) => {
    const email = normEmail(ctx.body.email);
    limited(`resend:${email}`, 5, 3600_000); limited(`resendip:${ctx.ip}`, 20, 3600_000);
    const user = userByEmail(email);
    if (user && !user.email_verified) await issueOtp(email);
    return { ok: true };
  });

  // ── Connexion ────────────────────────────────────────────────────────────
  r.post('/api/auth/login', async (ctx, res) => {
    const email = normEmail(ctx.body.email); const password = String(ctx.body.password || '');
    limited(`login:${ctx.ip}`, 30, 15 * 60_000);
    const user = userByEmail(email);
    const generic = new HttpError(401, 'E-mail ou mot de passe incorrect.', 'invalid_credentials');
    if (!user) { verifyPassword(password, 'scrypt$AAAA$AAAA'); throw generic; } // temps constant approximatif
    if (user.locked_until && new Date(user.locked_until) > new Date()) throw new HttpError(429, 'Compte temporairement verrouillé après plusieurs échecs. Réessayez dans quelques minutes.', 'locked');
    if (!verifyPassword(password, user.password_hash)) {
      const fails = user.failed_logins + 1;
      db.prepare('UPDATE users SET failed_logins = ?, locked_until = ? WHERE id = ?').run(fails, fails >= 5 ? new Date(Date.now() + 15 * 60000).toISOString() : null, user.id);
      throw generic;
    }
    if (!user.email_verified) {
      await issueOtp(email);
      throw new HttpError(403, 'E-mail non vérifié. Un nouveau code vient d\'être envoyé.', 'email_not_verified');
    }
    if (user.mfa_enabled) {
      return { mfa_required: true, mfa_token: signToken({ kind: 'mfa', sub: user.id }, 300) };
    }
    return loginPayload(res, user);
  });

  r.get('/api/auth/me', (ctx) => ({ user: publicUser(requireUser(ctx)) }));
  r.post('/api/auth/logout', (ctx, res) => {
    res.setHeader('Set-Cookie', sessionCookie('', { clear: true }));
    return { ok: true };
  });
  // Déconnexion de tous les appareils
  r.post('/api/auth/logout-all', (ctx, res) => {
    const u = requireUser(ctx);
    db.prepare('UPDATE users SET token_version = token_version + 1 WHERE id = ?').run(u.id);
    res.setHeader('Set-Cookie', sessionCookie('', { clear: true }));
    return { ok: true };
  });

  // ── Changement de mot de passe (connecté) ────────────────────────────────
  r.post('/api/auth/change-password', (ctx, res) => {
    const u = requireUser(ctx);
    limited(`chpw:${u.id}`, 10, 3600_000);
    if (!verifyPassword(String(ctx.body.current_password || ''), u.password_hash)) throw new HttpError(401, 'Mot de passe actuel incorrect.', 'invalid_credentials');
    const issue = passwordIssue(ctx.body.new_password); if (issue) throw badRequest(issue);
    db.prepare('UPDATE users SET password_hash = ?, token_version = token_version + 1, updated_date = ? WHERE id = ?').run(hashPassword(ctx.body.new_password), nowIso(), u.id);
    return loginPayload(res, userById(u.id));
  });

  // ── Mot de passe oublié ──────────────────────────────────────────────────
  r.post('/api/auth/reset-request', async (ctx) => {
    const email = normEmail(ctx.body.email);
    limited(`rst:${ctx.ip}`, 10, 3600_000); limited(`rstm:${email}`, 3, 3600_000);
    const user = userByEmail(email);
    if (user) {
      const token = randomToken(32);
      db.prepare('INSERT OR REPLACE INTO otps (email, kind, code_hash, expires_at, attempts, created_date) VALUES (?,?,?,?,0,?)')
        .run(email, 'reset', sha256(token), new Date(Date.now() + 3600_000).toISOString(), nowIso());
      const url = `${config.appUrl}/reset-password?token=${token}&email=${encodeURIComponent(email)}`;
      const subject = 'REVONE — réinitialisation du mot de passe';
      await sendMail({
        to: email, subject,
        text: `Pour définir un nouveau mot de passe, ouvrez ce lien (valable 1 heure) :\n${url}\n\nSi vous n'êtes pas à l'origine de cette demande, ignorez ce message.`,
        html: `<p>Pour définir un nouveau mot de passe, cliquez sur le lien ci-dessous (valable 1 heure) :</p><p><a href="${esc(url)}">${esc(url)}</a></p><p style="color:#777;font-size:12px">Si vous n'êtes pas à l'origine de cette demande, ignorez ce message.</p>`,
      }).catch((e) => console.error('reset mail:', e.message));
    }
    return { ok: true }; // réponse identique que le compte existe ou non
  });
  r.post('/api/auth/reset-password', (ctx) => {
    limited(`rstc:${ctx.ip}`, 20, 3600_000);
    const token = String(ctx.body.reset_token || ctx.body.resetToken || '');
    const issue = passwordIssue(ctx.body.new_password || ctx.body.newPassword); if (issue) throw badRequest(issue);
    const row = db.prepare("SELECT * FROM otps WHERE kind = 'reset' AND code_hash = ?").get(sha256(token));
    if (!row || new Date(row.expires_at) < new Date()) throw badRequest('Lien invalide ou expiré. Refaites une demande.', 'invalid_token');
    const user = userByEmail(row.email); if (!user) throw badRequest('Lien invalide.', 'invalid_token');
    db.prepare('UPDATE users SET password_hash = ?, token_version = token_version + 1, failed_logins = 0, locked_until = NULL, email_verified = 1, updated_date = ? WHERE id = ?')
      .run(hashPassword(ctx.body.new_password || ctx.body.newPassword), nowIso(), user.id);
    db.prepare("DELETE FROM otps WHERE email = ? AND kind = 'reset'").run(row.email);
    return { ok: true };
  });

  // ── MFA TOTP ─────────────────────────────────────────────────────────────
  r.post('/api/auth/mfa/login', (ctx, res) => {
    limited(`mfa:${ctx.ip}`, 20, 15 * 60_000);
    const p = verifyToken(ctx.body.mfa_token, 'mfa'); if (!p) throw unauthorized('Session MFA expirée. Reconnectez-vous.');
    limited(`mfau:${p.sub}`, 8, 15 * 60_000);
    const user = userById(p.sub); if (!user || !user.mfa_enabled) throw unauthorized();
    const code = String(ctx.body.code || '').trim();
    let ok = verifyTotp(decrypt(user.totp_secret), code);
    if (!ok) { // code de secours
      const codes = JSON.parse(user.backup_codes || '[]'); const h = hmac(`backup:${code.toUpperCase().replace(/[\s-]/g, '')}`);
      const idx = codes.indexOf(h);
      if (idx >= 0) { codes.splice(idx, 1); db.prepare('UPDATE users SET backup_codes = ? WHERE id = ?').run(JSON.stringify(codes), user.id); ok = true; }
    }
    if (!ok) throw new HttpError(401, 'Code invalide.', 'invalid_mfa');
    return loginPayload(res, user);
  });
  r.get('/api/auth/mfa/status', (ctx) => {
    const u = requireUser(ctx);
    return { enabled: !!u.mfa_enabled, backup_codes_left: JSON.parse(u.backup_codes || '[]').length };
  });
  r.post('/api/auth/mfa/setup', async (ctx) => {
    const u = requireUser(ctx);
    if (u.mfa_enabled) throw badRequest('La double authentification est déjà active.');
    const secret = newTotpSecret();
    db.prepare('UPDATE users SET pending_totp_secret = ? WHERE id = ?').run(encrypt(secret), u.id);
    return { secret, otpauth_uri: totpUri(secret, u.email) };
  });
  r.post('/api/auth/mfa/enable', (ctx) => {
    const u = requireUser(ctx); limited(`mfaen:${u.id}`, 10, 15 * 60_000);
    if (!u.pending_totp_secret) throw badRequest('Démarrez d\'abord la configuration.');
    const secret = decrypt(u.pending_totp_secret);
    if (!verifyTotp(secret, ctx.body.code)) throw badRequest('Code invalide. Vérifiez l\'heure de votre téléphone.', 'invalid_mfa');
    const plain = Array.from({ length: 8 }, () => randomCode(10));
    db.prepare('UPDATE users SET totp_secret = ?, pending_totp_secret = NULL, mfa_enabled = 1, backup_codes = ?, updated_date = ? WHERE id = ?')
      .run(encrypt(secret), JSON.stringify(plain.map((c) => hmac(`backup:${c}`))), nowIso(), u.id);
    return { enabled: true, backup_codes: plain };
  });
  r.post('/api/auth/mfa/disable', (ctx) => {
    const u = requireUser(ctx); limited(`mfadis:${u.id}`, 10, 15 * 60_000);
    if (!verifyPassword(String(ctx.body.password || ''), u.password_hash)) throw new HttpError(401, 'Mot de passe incorrect.', 'invalid_credentials');
    if (u.mfa_enabled && !verifyTotp(decrypt(u.totp_secret), ctx.body.code)) throw new HttpError(401, 'Code invalide.', 'invalid_mfa');
    db.prepare('UPDATE users SET totp_secret = NULL, pending_totp_secret = NULL, mfa_enabled = 0, backup_codes = NULL, updated_date = ? WHERE id = ?').run(nowIso(), u.id);
    return { enabled: false };
  });
}
