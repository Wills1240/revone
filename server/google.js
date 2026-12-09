// Connexion Google (OpenID Connect, code d'autorisation avec PKCE). Tout se passe côté serveur : aucun script Google
// n'est chargé dans les pages. Le jeton d'identité est reçu directement de Google par une liaison TLS vérifiée.
import http from 'node:http';
import https from 'node:https';
import crypto from 'node:crypto';
import { config } from './config.js';

export const googleEnabled = () => !!(config.google.clientId && config.google.clientSecret);

export function authorizationUrl({ state, nonce, verifier }) {
  const url = new URL(config.google.authUrl);
  url.search = new URLSearchParams({
    client_id: config.google.clientId, redirect_uri: config.google.redirectUri, response_type: 'code', scope: 'openid email profile',
    state, nonce, code_challenge: crypto.createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256', prompt: 'select_account',
  }).toString();
  return url.toString();
}

function postForm(target, form) {
  const url = new URL(target);
  const body = new URLSearchParams(form).toString();
  // Le certificat est toujours vérifié, même si l'environnement du poste désactive la vérification
  const transport = url.protocol === 'http:' ? http : https;
  return new Promise((resolve, reject) => {
    const req = transport.request(url, {
      method: 'POST', timeout: 10_000, ...(transport === https ? { rejectUnauthorized: true } : {}),
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': Buffer.byteLength(body), Accept: 'application/json' },
    }, (res) => {
      const chunks = []; let size = 0;
      res.on('data', (c) => { size += c.length; if (size > 100_000) req.destroy(new Error('réponse trop volumineuse')); else chunks.push(c); });
      res.on('end', () => {
        try {
          const data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          if (res.statusCode !== 200) return reject(new Error(`Google ${res.statusCode} : ${data.error || 'erreur'}`));
          resolve(data);
        } catch (e) { reject(e); }
      });
    });
    req.on('timeout', () => req.destroy(new Error('délai dépassé')));
    req.on('error', reject);
    req.end(body);
  });
}

// Échange le code contre l'identité vérifiée : { sub, email, emailVerified, authoritative, firstName, lastName }
export async function exchangeCode({ code, verifier, nonce }) {
  const tokens = await postForm(config.google.tokenUrl, {
    code, client_id: config.google.clientId, client_secret: config.google.clientSecret, redirect_uri: config.google.redirectUri,
    grant_type: 'authorization_code', code_verifier: verifier,
  });
  const claims = JSON.parse(Buffer.from(String(tokens.id_token || '').split('.')[1] || '', 'base64url').toString('utf8'));
  if (!['https://accounts.google.com', 'accounts.google.com'].includes(claims.iss)) throw new Error('émetteur inattendu');
  if (claims.aud !== config.google.clientId) throw new Error('destinataire inattendu');
  if (!claims.exp || claims.exp * 1000 < Date.now()) throw new Error('jeton expiré');
  if (claims.nonce !== nonce) throw new Error('nonce inattendu');
  if (!claims.sub || !claims.email) throw new Error('identité incomplète');
  const email = String(claims.email).trim().toLowerCase();
  return {
    sub: String(claims.sub), email,
    emailVerified: claims.email_verified === true || claims.email_verified === 'true',
    // Google fait autorité sur ces adresses : Gmail, et les domaines Google Workspace (champ « hd »)
    authoritative: /@(gmail|googlemail)\.com$/.test(email) || !!claims.hd,
    firstName: String(claims.given_name || '').slice(0, 80), lastName: String(claims.family_name || '').slice(0, 80),
  };
}
