// Routes « Continuer avec Google » : départ, retour de Google, puis finalisation d'une première inscription.
import { userByEmail, userByGoogleSub, userById, createUser, updateUser, recordLogin } from '../db/index.js';
import { HttpError, badRequest, parseCookies, serializeCookie, appendCookie } from '../http.js';
import { config } from '../config.js';
import { signToken, verifyToken, randomToken, safeEqual, newId } from '../security.js';
import { limited } from '../limits.js';
import { issueAccessToken, setSessionCookie, isWebClient } from '../auth.js';
import { welcomeMail } from '../mailer.js';
import { deliver, notifySecurity } from '../mail/notify.js';
import { googleEnabled, authorizationUrl, exchangeCode } from '../google.js';
import { loginPayload, roleFor, saveSignupProfile } from './auth.js';
import { closeStreams } from '../realtime.js';
import { log } from '../logger.js';

const OAUTH = 'revone_oauth';
const SIGNUP = 'revone_google_signup';
const PATH = '/api/auth/google';
const setCookie = (res, name, value, maxAge) => appendCookie(res, serializeCookie(name, value, { path: PATH, maxAge }));

// Chemin interne uniquement : jamais de redirection vers un autre site
const safeNext = (raw) => {
  const s = String(raw || '');
  return /^\/(?![/\\])[^\\\u0000-\u001f]{0,300}$/.test(s) ? s : '/dashboard';
};

function redirect(ctx, target) {
  ctx.res.writeHead(302, { Location: target.startsWith('http') ? target : `${config.appUrl}${target}`, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
  ctx.res.end();
  return 'raw';
}
const refuse = (ctx, reason) => redirect(ctx, `/login?google=${reason}`);

export function registerGoogleRoutes(r) {
  r.get('/api/auth/providers', () => ({ google: googleEnabled() || !config.isProd }));

  r.get('/api/auth/google/start', (ctx) => {
    limited(`gstart:${ctx.ip}`, 40, 15 * 60_000);
    if (!googleEnabled()) return refuse(ctx, 'unavailable');
    const flow = { state: randomToken(24), nonce: randomToken(24), verifier: randomToken(48) };
    setCookie(ctx.res, OAUTH, signToken({ kind: 'oauth', ...flow, next: safeNext(ctx.query.redirect) }, 600), 600);
    return redirect(ctx, authorizationUrl(flow));
  });

  r.get('/api/auth/google/callback', async (ctx) => {
    limited(`gcb:${ctx.ip}`, 40, 15 * 60_000);
    const flow = verifyToken(parseCookies(ctx.req.headers.cookie)[OAUTH], 'oauth');
    setCookie(ctx.res, OAUTH, '', 0);
    if (ctx.query.error) return refuse(ctx, 'cancelled');
    if (!googleEnabled() || !flow || !ctx.query.code || !safeEqual(flow.state, String(ctx.query.state || ''))) return refuse(ctx, 'expired');

    let identity;
    try {
      identity = await exchangeCode({ code: String(ctx.query.code), verifier: flow.verifier, nonce: flow.nonce });
    } catch (e) {
      log.warn('auth.google_failed', { error: e.message });
      return refuse(ctx, 'failed');
    }
    if (!identity.emailVerified) return refuse(ctx, 'unverified');

    let user = userByGoogleSub(identity.sub);
    if (!user) {
      const existing = userByEmail(identity.email);
      if (!existing) {
        // Première visite : le compte n'est créé qu'après le profil et l'acceptation des conditions
        const pending = { kind: 'google_signup', sub: identity.sub, email: identity.email, first: identity.firstName, last: identity.lastName };
        setCookie(ctx.res, SIGNUP, signToken(pending, 1800), 1800);
        return redirect(ctx, '/register?google=1');
      }
      if (existing.google_sub) return refuse(ctx, 'conflict');
      if (existing.email_verified) {
        if (!identity.authoritative) return refuse(ctx, 'use_password');
        user = updateUser(existing.id, { google_sub: identity.sub });
        notifySecurity(user, 'google_linked', ctx.ip);
      } else {
        // Inscription jamais confirmée : son mot de passe a pu être choisi par un tiers, il est effacé
        user = updateUser(existing.id, { google_sub: identity.sub, email_verified: 1, password_hash: '' }, { bumpTokenVersion: true });
        closeStreams(user.id);
      }
      log.info('auth.google_linked', { user: user.id });
    }

    const next = safeNext(flow.next);
    if (user.mfa_enabled) {
      // La double authentification reste exigée ; le jeton voyage dans le fragment, jamais envoyé au serveur ni journalisé
      const mfa = signToken({ kind: 'mfa', sub: user.id, tv: user.token_version }, 300);
      return redirect(ctx, `/login?redirect=${encodeURIComponent(next)}#mfa=${mfa}`);
    }
    setSessionCookie(ctx.res, issueAccessToken(user));
    recordLogin(user.id);
    return redirect(ctx, `/login?google=ok&redirect=${encodeURIComponent(next)}`); // la page de connexion joue la transition d'entrée
  });

  const pendingSignup = (ctx) => verifyToken(parseCookies(ctx.req.headers.cookie)[SIGNUP], 'google_signup');

  r.get('/api/auth/google/pending', (ctx) => {
    const p = pendingSignup(ctx);
    return p ? { pending: { email: p.email, first_name: p.first, last_name: p.last } } : { pending: null };
  });

  r.post('/api/auth/google/complete', (ctx) => {
    limited(`greg:${ctx.ip}`, 10, 3600_000);
    const p = pendingSignup(ctx);
    if (!p || !isWebClient(ctx.req)) throw new HttpError(401, 'La session Google a expiré. Recommencez avec « Continuer avec Google ».', 'google_expired');
    if (ctx.body.accept_terms !== true) throw badRequest('Vous devez accepter les conditions d\'utilisation.');
    if (userByEmail(p.email) || userByGoogleSub(p.sub)) throw new HttpError(409, 'Un compte avec cet e-mail existe déjà.', 'already_exists');
    const first = String(ctx.body.first_name || p.first || '').trim().slice(0, 80), last = String(ctx.body.last_name || p.last || '').trim().slice(0, 80);
    const created = createUser({ id: newId(), email: p.email, fullName: `${first} ${last}`.trim(), passwordHash: '', role: roleFor(p.email) });
    const user = updateUser(created.id, { email_verified: 1, google_sub: p.sub });
    saveSignupProfile(user, first, last, ctx.body.profile);
    setCookie(ctx.res, SIGNUP, '', 0);
    deliver(user.email, welcomeMail({ name: user.full_name || user.email }));
    return loginPayload(ctx, userById(user.id));
  });
}
