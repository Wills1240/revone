// Envoi d'e-mails : SMTP natif (STARTTLS / TLS) ou, à défaut, journal local (data/outbox.log) pour les tests.
import net from 'node:net';
import tls from 'node:tls';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { config } from './config.js';
import { kvGet } from './db/index.js';
import { log } from './logger.js';
import { decrypt } from './security.js';
import { esc, LOGO_CID } from './mail/templates.js';

const EMAIL_RE = /^[^@\s<>,;]+@[^@\s<>,;]+\.[^@\s<>,;]+$/;

export const outbox = []; // derniers messages (visibles en dev via /api/dev/outbox)
// Réglages SMTP : ceux enregistrés depuis l'administration priment sur le fichier .env
export function getSmtp() {
  try {
    const raw = kvGet('smtp');
    if (raw) {
      const c = JSON.parse(raw);
      if (c.host) return { host: c.host, port: Number(c.port) || 587, secure: !!c.secure, user: c.user || '', pass: decrypt(c.pass || ''), from: c.from || config.smtp.from, source: 'admin' };
    }
  } catch { /* configuration illisible : repli sur .env */ }
  return { ...config.smtp, source: config.smtp.host ? 'env' : 'none' };
}
export const mailerMode = () => (getSmtp().host ? 'smtp' : 'console');

const b64 = (s) => Buffer.from(s, 'utf8').toString('base64');
const wrap = (s) => s.replace(/(.{76})/g, '$1\r\n');
// En-têtes non ASCII : mots encodés courts (RFC 2047) ; aucun retour à la ligne possible dans une valeur
const encHeader = (value) => {
  const s = String(value ?? '').replace(/[\r\n]+/g, ' ');
  if (/^[\x20-\x7e]*$/.test(s)) return s;
  const chars = Array.from(s); const words = [];
  for (let k = 0; k < chars.length; k += 12) words.push(`=?UTF-8?B?${b64(chars.slice(k, k + 12).join(''))}?=`);
  return words.join('\r\n ');
};
const addressOf = (from) => from.match(/<([^>]+)>/)?.[1] || from.trim();
const fromHeader = (from) => {
  const found = from.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>/);
  return found && found[1] ? `${encHeader(found[1])} <${found[2]}>` : `REVONE <${addressOf(from)}>`;
};

let logoPart = null;
const logo = () => (logoPart ??= wrap(fs.readFileSync(new URL('./mail/logo.png', import.meta.url)).toString('base64')));

function buildMime({ from, to, subject, html, text, replyTo, messageId }) {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
  const alt = `rv_alt_${id}`, rel = `rv_rel_${id}`;
  const body = html || `<pre style="font-family:Arial,sans-serif;white-space:pre-wrap">${esc(text || '')}</pre>`;
  const htmlPart = ['Content-Type: text/html; charset=utf-8', 'Content-Transfer-Encoding: base64', '', wrap(b64(body))];
  return [
    `From: ${fromHeader(from)}`, `To: ${to}`, `Subject: ${encHeader(subject)}`, `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`,
    `Message-ID: ${messageId}`, ...(replyTo && EMAIL_RE.test(replyTo) ? [`Reply-To: ${replyTo}`] : []), 'Auto-Submitted: auto-generated', 'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${alt}"`, '',
    `--${alt}`, 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: base64', '', wrap(b64(text || '')),
    `--${alt}`,
    ...(body.includes(`cid:${LOGO_CID}`) ? [
      `Content-Type: multipart/related; boundary="${rel}"`, '', `--${rel}`, ...htmlPart,
      `--${rel}`, 'Content-Type: image/png; name="revone.png"', 'Content-Transfer-Encoding: base64', `Content-ID: <${LOGO_CID}>`, 'Content-Disposition: inline; filename="revone.png"', '', logo(),
      `--${rel}--`,
    ] : htmlPart),
    `--${alt}--`, '',
  ].join('\r\n');
}

function smtpSend(message, smtp) {
  const { to } = message;
  const { host, port, secure, user, pass, from } = smtp;
  const fromAddr = addressOf(from);
  const ehloName = fromAddr.split('@')[1] || os.hostname() || 'revone.local';
  return new Promise((resolve, reject) => {
    let socket; let buffer = ''; let waiter = null; let done = false;
    const fail = (e) => { if (!done) { done = true; try { socket?.destroy(); } catch {} reject(e); } };
    const onData = (d) => {
      buffer += d.toString('utf8');
      const lines = buffer.split(/\r?\n/);
      // une réponse est complète quand la dernière ligne non vide a le format "250 ..." (espace après le code)
      const complete = lines.filter(Boolean);
      const last = complete[complete.length - 1];
      if (last && /^\d{3} /.test(last) && buffer.endsWith('\n')) { const r = buffer; buffer = ''; waiter?.(r); }
    };
    const read = () => new Promise((res) => { waiter = res; });
    const cmd = async (line, expect) => {
      if (line) socket.write(line + '\r\n');
      const r = await read();
      if (expect && !String(r).startsWith(String(expect))) throw new Error(`SMTP: attendu ${expect}, reçu ${r.trim()}`);
      return r;
    };
    const timer = setTimeout(() => fail(new Error('SMTP: délai dépassé')), 20000);
    const attach = (s) => { socket = s; socket.on('data', onData); socket.on('error', fail); };
    (async () => {
      try {
        await new Promise((res, rej) => {
          const s = secure ? tls.connect({ host, port, servername: host, rejectUnauthorized: true }, res) : net.connect({ host, port }, res);
          s.once('error', rej); attach(s);
        });
        await read(); // 220
        let ehlo = await cmd(`EHLO ${ehloName}`, '250');
        if (!secure && /STARTTLS/i.test(ehlo)) {
          await cmd('STARTTLS', '220');
          socket.removeAllListeners('data');
          await new Promise((res, rej) => { const t = tls.connect({ socket, servername: host, rejectUnauthorized: true }, res); t.once('error', rej); attach(t); });
          ehlo = await cmd(`EHLO ${ehloName}`, '250');
        }
        if (user) {
          // Jamais de mot de passe en clair sur le réseau
          if (!socket.encrypted && !['localhost', '127.0.0.1'].includes(host)) throw new Error('SMTP: le serveur ne propose pas de connexion chiffrée.');
          if (/AUTH[^\n]*PLAIN/i.test(ehlo)) await cmd(`AUTH PLAIN ${b64(`\0${user}\0${pass}`)}`, '235');
          else { await cmd('AUTH LOGIN', '334'); await cmd(b64(user), '334'); await cmd(b64(pass), '235'); }
        }
        await cmd(`MAIL FROM:<${fromAddr}>`, '250');
        await cmd(`RCPT TO:<${to}>`, '250');
        await cmd('DATA', '354');
        const body = buildMime({ ...message, from }).replace(/^\./gm, '..');
        await cmd(body + '\r\n.', '250');
        await cmd('QUIT');
        clearTimeout(timer); done = true; socket.end(); resolve();
      } catch (e) { clearTimeout(timer); fail(e); }
    })();
  });
}

// Journal des envois (date, type, destinataire, objet, statut), sans contenu ni code
function trace(entry) {
  try { fs.appendFileSync(path.join(config.dataDir, 'mail.log'), `${JSON.stringify(entry)}\n`); } catch { /* journal facultatif */ }
}

export async function sendMail({ to, subject, html, text, replyTo, type = 'other' }) {
  if (!EMAIL_RE.test(String(to))) throw new Error('Adresse e-mail destinataire invalide.');
  const entry = { to, subject, text: text || '', html: html || '', type, at: new Date().toISOString() };
  const smtp = getSmtp();
  if (smtp.host) {
    const messageId = `<${Date.now().toString(36)}.${Math.random().toString(36).slice(2)}@${addressOf(smtp.from).split('@')[1] || 'revone.local'}>`;
    const message = { to, subject, html, text, replyTo, messageId };
    try {
      // Un second essai en cas de panne passagère (réseau ou réponse 4xx)
      try { await smtpSend(message, smtp); } catch (e) {
        if (!/reçu 4\d\d|délai|ECONN|ETIMEDOUT|EAI_AGAIN/.test(e.message)) throw e;
        await new Promise((res) => setTimeout(res, 1500));
        await smtpSend(message, smtp);
      }
    } catch (e) {
      trace({ at: entry.at, type, to, subject, status: 'failed', error: String(e.message).slice(0, 300) });
      throw e;
    }
    trace({ at: entry.at, type, to, subject, status: 'sent', message_id: messageId });
    log.info('mail.sent', { type, to });
    return { delivered: true, mode: 'smtp' };
  }
  trace({ at: entry.at, type, to, subject, status: 'not_sent', error: 'SMTP non configuré' });
  if (!config.isProd) {
    outbox.push(entry); if (outbox.length > 50) outbox.shift();
    try { fs.appendFileSync(path.join(config.dataDir, 'outbox.log'), `\n=== ${entry.at} à ${to}\n${subject}\n${text}\n`); } catch { /* journal de développement facultatif */ }
  }
  // Le contenu (codes à usage unique) n'est affiché qu'en développement ; en production seule la trace est journalisée.
  if (config.isProd) log.warn('mail.not_delivered', { to, subject, reason: 'SMTP non configuré' });
  else process.stdout.write(`\n[e-mail simulé, SMTP non configuré] à ${to} : ${subject}\n${text}\n\n`);
  return { delivered: false, mode: 'console' };
}

// Les modèles sont dans mail/templates.js
export * from './mail/templates.js';
