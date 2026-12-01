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
const encHeader = (s) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export { esc };

function buildMime({ from, to, subject, html, text }) {
  const boundary = `rv_${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
  const fromAddr = from.match(/<([^>]+)>/)?.[1] || from;
  const lines = [
    `From: ${from}`, `To: ${to}`, `Subject: ${encHeader(subject)}`, `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${boundary}@${fromAddr.split('@')[1] || 'revone.local'}>`, 'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`, '',
    `--${boundary}`, 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: base64', '', b64(text || '').replace(/(.{76})/g, '$1\r\n'),
    `--${boundary}`, 'Content-Type: text/html; charset=utf-8', 'Content-Transfer-Encoding: base64', '', b64(html || esc(text || '')).replace(/(.{76})/g, '$1\r\n'),
    `--${boundary}--`, '',
  ];
  return lines.join('\r\n');
}

function smtpSend({ to, subject, html, text }, smtp) {
  const { host, port, secure, user, pass, from } = smtp;
  const fromAddr = from.match(/<([^>]+)>/)?.[1] || from;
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
          const s = secure ? tls.connect({ host, port, servername: host }, res) : net.connect({ host, port }, res);
          s.once('error', rej); attach(s);
        });
        await read(); // 220
        let ehlo = await cmd(`EHLO ${os.hostname() || 'revone.local'}`, '250');
        if (!secure && /STARTTLS/i.test(ehlo)) {
          await cmd('STARTTLS', '220');
          socket.removeAllListeners('data');
          await new Promise((res, rej) => { const t = tls.connect({ socket, servername: host }, res); t.once('error', rej); attach(t); });
          ehlo = await cmd(`EHLO ${os.hostname() || 'revone.local'}`, '250');
        }
        if (user) {
          if (/AUTH[^\n]*PLAIN/i.test(ehlo)) await cmd(`AUTH PLAIN ${b64(`\0${user}\0${pass}`)}`, '235');
          else { await cmd('AUTH LOGIN', '334'); await cmd(b64(user), '334'); await cmd(b64(pass), '235'); }
        }
        await cmd(`MAIL FROM:<${fromAddr}>`, '250');
        await cmd(`RCPT TO:<${to}>`, '250');
        await cmd('DATA', '354');
        const body = buildMime({ from, to, subject, html, text }).replace(/^\./gm, '..');
        await cmd(body + '\r\n.', '250');
        await cmd('QUIT');
        clearTimeout(timer); done = true; socket.end(); resolve();
      } catch (e) { clearTimeout(timer); fail(e); }
    })();
  });
}

export async function sendMail({ to, subject, html, text }) {
  const entry = { to, subject, text: text || '', html: html || '', at: new Date().toISOString() };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(to))) throw new Error('Adresse e-mail destinataire invalide.');
  const smtp = getSmtp();
  if (smtp.host) { await smtpSend({ to, subject, html, text }, smtp); return { delivered: true, mode: 'smtp' }; }
  if (!config.isProd) {
    outbox.push(entry); if (outbox.length > 50) outbox.shift();
    try { fs.appendFileSync(path.join(config.dataDir, 'outbox.log'), `\n=== ${entry.at} à ${to}\n${subject}\n${text}\n`); } catch { /* journal de développement facultatif */ }
  }
  // Le contenu (codes à usage unique) n'est affiché qu'en développement ; en production seule la trace est journalisée.
  if (config.isProd) log.warn('mail.not_delivered', { to, subject, reason: 'SMTP non configuré' });
  else process.stdout.write(`\n✉  [e-mail simulé, SMTP non configuré] à ${to} : ${subject}\n${text}\n\n`);
  return { delivered: false, mode: 'console' };
}

// ── Gabarits ────────────────────────────────────────────────────────────────
const shell = (title, inner) => `<!doctype html><html><body style="margin:0;background:#f4f1ea;font-family:Arial,Helvetica,sans-serif;color:#1a1a1a">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 12px">
<table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #d9d2c0">
<tr><td style="padding:20px 28px;background:#14130f;color:#c9a24a;letter-spacing:.25em;font-size:12px;font-weight:bold">◈ REVONE</td></tr>
<tr><td style="padding:28px"><h1 style="font-size:18px;margin:0 0 16px;letter-spacing:.04em">${esc(title)}</h1>${inner}</td></tr>
<tr><td style="padding:14px 28px;background:#faf8f3;color:#8a8372;font-size:11px">Message automatique REVONE — ne pas répondre.</td></tr>
</table></td></tr></table></body></html>`;

export function otpMail(code, kind) {
  const verify = kind === 'verify';
  const subject = verify ? 'REVONE — votre code de vérification' : 'REVONE — réinitialisation du mot de passe';
  const intro = verify ? 'Voici votre code de vérification pour activer votre compte :' : 'Voici votre code pour réinitialiser votre mot de passe :';
  return {
    subject,
    text: `${intro}\n\n${code}\n\nCe code expire dans 15 minutes. Si vous n'êtes pas à l'origine de cette demande, ignorez ce message.`,
    html: shell(subject, `<p style="font-size:14px">${intro}</p><p style="font-size:32px;letter-spacing:.35em;font-weight:bold;margin:20px 0;color:#14130f">${esc(code)}</p><p style="font-size:12px;color:#6b6556">Ce code expire dans 15 minutes. Si vous n'êtes pas à l'origine de cette demande, ignorez ce message.</p>`),
  };
}
export function inviteMail({ ownerName, fileName, inviteUrl, permissions = {} }) {
  const perms = [permissions.can_protect && 'protéger le document', permissions.can_approve_requests && 'approuver les demandes d\'accès', permissions.can_view_combination && 'consulter la combinaison forensique'].filter(Boolean);
  const subject = `REVONE — ${ownerName} vous invite à collaborer`;
  return {
    subject,
    text: `${ownerName} vous invite à collaborer sur « ${fileName} ».\nPermissions : ${perms.join(', ') || 'consultation du suivi'}.\n\nAccepter l'invitation : ${inviteUrl}`,
    html: shell('Invitation à collaborer', `<p style="font-size:14px"><strong>${esc(ownerName)}</strong> vous invite à collaborer sur le document <strong>« ${esc(fileName)} »</strong>.</p><p style="font-size:13px;color:#4a4639">Permissions accordées : ${esc(perms.join(', ') || 'consultation du suivi')}.</p><p style="margin:24px 0"><a href="${esc(inviteUrl)}" style="background:#c9a24a;color:#14130f;padding:12px 22px;text-decoration:none;font-weight:bold;font-size:13px;letter-spacing:.1em">ACCEPTER L'INVITATION</a></p><p style="font-size:11px;color:#8a8372;word-break:break-all">${esc(inviteUrl)}</p>`),
  };
}
export function accessCodeMail({ fileName, code, purpose, link }) {
  const subject = 'REVONE — votre code d\'autorisation';
  return {
    subject,
    text: `Votre demande concernant « ${fileName} » (${purpose}) a été approuvée.\n\nCode : ${code}\n\n${link ? `Document : ${link}\n` : ''}Ce code est à usage limité. Ne le partagez pas.`,
    html: shell('Demande approuvée', `<p style="font-size:14px">Votre demande concernant <strong>« ${esc(fileName)} »</strong> (${esc(purpose)}) a été approuvée.</p><p style="font-size:30px;letter-spacing:.3em;font-weight:bold;margin:20px 0">${esc(code)}</p>${link ? `<p style="font-size:12px"><a href="${esc(link)}">Ouvrir le document</a></p>` : ''}<p style="font-size:12px;color:#6b6556">Ce code est à usage limité. Ne le partagez pas.</p>`),
  };
}
export function shareMail({ ownerName, fileName, url, code, message }) {
  const subject = `REVONE — ${ownerName} partage « ${fileName} » avec vous`;
  return {
    subject,
    text: `${ownerName} partage un document protégé avec vous : « ${fileName} ».\n${message ? `\n${message}\n` : ''}\nLien : ${url}\n${code ? `Code d'accès : ${code}\n` : ''}`,
    html: shell('Document protégé partagé', `<p style="font-size:14px"><strong>${esc(ownerName)}</strong> partage avec vous le document protégé <strong>« ${esc(fileName)} »</strong>.</p>${message ? `<p style="font-size:13px;color:#4a4639">${esc(message)}</p>` : ''}<p style="margin:24px 0"><a href="${esc(url)}" style="background:#c9a24a;color:#14130f;padding:12px 22px;text-decoration:none;font-weight:bold;font-size:13px;letter-spacing:.1em">OUVRIR LE DOCUMENT</a></p>${code ? `<p style="font-size:13px">Code d'accès : <strong style="letter-spacing:.2em">${esc(code)}</strong></p>` : ''}`),
  };
}

const button = (url, label) => `<p style="margin:24px 0"><a href="${esc(url)}" style="background:#c9a24a;color:#14130f;padding:12px 22px;text-decoration:none;font-weight:bold;font-size:13px;letter-spacing:.1em">${esc(label)}</a></p>`;
const row = (label, value) => `<tr><td style="padding:6px 0;color:#8a8372;font-size:12px;width:140px">${esc(label)}</td><td style="padding:6px 0;font-size:13px">${esc(value)}</td></tr>`;

export function resetMail(url) {
  const subject = 'REVONE — réinitialisation du mot de passe';
  return {
    subject,
    text: `Pour définir un nouveau mot de passe, ouvrez ce lien (valable 1 heure) :\n${url}\n\nSi vous n'êtes pas à l'origine de cette demande, ignorez ce message : votre mot de passe actuel reste valable.`,
    html: shell('Réinitialisation du mot de passe', `<p style="font-size:14px">Pour définir un nouveau mot de passe, utilisez le bouton ci-dessous. Le lien est valable 1 heure et ne peut servir qu'une fois.</p>${button(url, 'DÉFINIR UN NOUVEAU MOT DE PASSE')}<p style="font-size:12px;color:#6b6556">Si vous n'êtes pas à l'origine de cette demande, ignorez ce message : votre mot de passe actuel reste valable.</p>`),
  };
}

// Première ouverture d'un document protégé (activée par défaut, désactivable dans Paramètres)
export function firstViewMail({ fileName, viewer, place, device, at, url }) {
  const subject = `REVONE — « ${fileName} » vient d'être ouvert`;
  const when = new Date(at).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short', timeZone: 'UTC' }) + ' UTC';
  return {
    subject,
    text: `Votre document « ${fileName} » a été ouvert pour la première fois.\n\nLecteur : ${viewer}\nLieu : ${place || 'non déterminé'}\nAppareil : ${device || 'non déterminé'}\nDate : ${when}\n\nSuivre l'activité : ${url}`,
    html: shell('Première consultation', `<p style="font-size:14px">Votre document <strong>« ${esc(fileName)} »</strong> vient d'être ouvert pour la première fois.</p><table cellpadding="0" cellspacing="0" style="margin:16px 0;width:100%">${row('Lecteur', viewer)}${row('Lieu', place || 'non déterminé')}${row('Appareil', device || 'non déterminé')}${row('Date', when)}</table>${button(url, 'SUIVRE L\'ACTIVITÉ')}<p style="font-size:11px;color:#8a8372">Vous pouvez désactiver cet e-mail dans Paramètres, rubrique Notifications.</p>`),
  };
}

// Résumé hebdomadaire d'activité (le lundi)
export function weeklyDigestMail({ name, views, incidents, pending, topDocuments, url }) {
  const subject = 'REVONE — votre semaine en un coup d\'œil';
  const lines = topDocuments.map((d) => `  ${d.name} : ${d.views} consultation${d.views > 1 ? 's' : ''}`).join('\n');
  const stat = (v, l) => `<td align="center" style="padding:14px;background:#faf8f3;border:1px solid #ece6d6"><div style="font-size:24px;font-weight:bold;color:#14130f">${esc(v)}</div><div style="font-size:10px;letter-spacing:.15em;color:#8a8372;margin-top:4px">${esc(l)}</div></td>`;
  return {
    subject,
    text: `Bonjour ${name},\n\nVoici l'activité de vos documents protégés sur les 7 derniers jours.\n\nConsultations : ${views}\nIncidents bloqués : ${incidents}\nDemandes en attente : ${pending}\n${lines ? `\nDocuments les plus consultés :\n${lines}\n` : ''}\nTableau de bord : ${url}`,
    html: shell('Votre semaine', `<p style="font-size:14px">Bonjour ${esc(name)}, voici l'activité de vos documents protégés sur les 7 derniers jours.</p><table cellpadding="0" cellspacing="6" style="width:100%;margin:12px 0"><tr>${stat(views, 'CONSULTATIONS')}${stat(incidents, 'INCIDENTS BLOQUÉS')}${stat(pending, 'DEMANDES EN ATTENTE')}</tr></table>${topDocuments.length ? `<p style="font-size:12px;letter-spacing:.12em;color:#8a8372;margin-top:20px">DOCUMENTS LES PLUS CONSULTÉS</p><table cellpadding="0" cellspacing="0" style="width:100%">${topDocuments.map((d) => row(d.name, `${d.views} consultation${d.views > 1 ? 's' : ''}`)).join('')}</table>` : ''}${button(url, 'OUVRIR LE TABLEAU DE BORD')}<p style="font-size:11px;color:#8a8372">Vous pouvez désactiver ce résumé dans Paramètres, rubrique Notifications.</p>`),
  };
}

// Alerte d'exploitation adressée aux administrateurs (espace disque, intégrité, sauvegarde)
export function opsAlertMail({ title, details }) {
  const subject = `REVONE — alerte d'exploitation : ${title}`;
  return {
    subject,
    text: `${title}\n\n${details}\n\nServeur : ${config.appUrl}`,
    html: shell('Alerte d\'exploitation', `<p style="font-size:14px"><strong>${esc(title)}</strong></p><p style="font-size:13px;white-space:pre-line">${esc(details)}</p><p style="font-size:11px;color:#8a8372">Serveur : ${esc(config.appUrl)}</p>`),
  };
}

// Confirmation de suppression de compte (RGPD)
export function accountDeletedMail() {
  const subject = 'REVONE — votre compte a été supprimé';
  return {
    subject,
    text: 'Votre compte REVONE et l\'ensemble des données associées (fichiers, liens, journaux, alertes) ont été supprimés définitivement, conformément à votre demande.\n\nLes sauvegardes chiffrées contenant ces données sont écrasées dans le délai de rotation indiqué dans la politique de confidentialité.',
    html: shell('Compte supprimé', '<p style="font-size:14px">Votre compte REVONE et l\'ensemble des données associées (fichiers, liens, journaux, alertes) ont été supprimés définitivement, conformément à votre demande.</p><p style="font-size:12px;color:#6b6556">Les sauvegardes chiffrées contenant ces données sont écrasées dans le délai de rotation indiqué dans la politique de confidentialité.</p>'),
  };
}
