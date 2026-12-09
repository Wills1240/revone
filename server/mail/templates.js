// Modèles d'e-mails REVONE. Une seule mise en page (tableaux et styles en ligne, compatible avec les messageries),
// symbole REVONE joint au message, et une version texte pour chaque envoi.
// Règle de rédaction : ponctuation courante uniquement, sans tiret long, flèche ni symbole décoratif.
import { config } from '../config.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const LOGO_CID = 'revone-logo';

const INK = '#1A1A1A', SOFT = '#5A5650', MUTED = '#8C877E', GOLD = '#C9A84C', GOLD_DARK = '#8A6F2E', PAGE = '#F4F3EF', FILL = '#F7F6F2', LINE = '#ECEAE4';
const SANS = "'DM Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const MONO = "'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace";

const formatDate = (at) => `${new Date(at || Date.now()).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short', timeZone: 'UTC' })} UTC`;

// Blocs de contenu : chacun fournit son rendu HTML et son équivalent texte
const p = (text, { strong = [] } = {}) => {
  let html = esc(text);
  for (const s of strong) html = html.replace(esc(s), () => `<strong style="color:${INK};font-weight:600">${esc(s)}</strong>`);
  return { html: `<p style="margin:0 0 16px;font:400 15px/1.65 ${SANS};color:${SOFT};white-space:pre-line">${html}</p>`, text };
};
const code = (value, caption) => ({
  html: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 20px"><tr><td align="center" style="background:${FILL};border-radius:12px;padding:22px 12px">
<div style="font:600 34px/1.2 ${MONO};letter-spacing:8px;color:${INK};padding-left:8px">${esc(value)}</div>${caption ? `<div style="margin-top:8px;font:400 12px/1.5 ${SANS};color:${MUTED}">${esc(caption)}</div>` : ''}</td></tr></table>`,
  text: `Code : ${value}${caption ? `\n${caption}` : ''}`,
});
const button = (url, label) => ({
  html: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;margin:8px 0 18px"><tr><td align="center" style="background:${INK};border-radius:10px">
<a href="${esc(url)}" style="display:block;padding:15px 20px;font:600 14px/1.2 ${SANS};color:#FFFFFF;text-align:center;text-decoration:none">${esc(label)}</a></td></tr></table>
${/^https?:/.test(url) ? `<p style="margin:0 0 18px;font:400 12px/1.6 ${SANS};color:${MUTED}">Si le bouton ne fonctionne pas, copiez cette adresse dans votre navigateur :<br><a href="${esc(url)}" style="color:${GOLD_DARK};word-break:break-all">${esc(url)}</a></p>` : ''}`,
  text: `${label} : ${url}`,
});
// Lien Google Maps vers l'endroit de l'action : le point exact quand le journal a des coordonnées, sinon la ville
export const mapsUrl = (geo) => {
  const point = Number.isFinite(geo?.lat) && Number.isFinite(geo?.lng);
  const query = point ? `${geo.lat},${geo.lng}` : geo?.city ? [geo.city, geo.country].filter(Boolean).join(', ') : '';
  return query ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}` : null;
};
const accuracy = (m) => (m >= 1000 ? `${Math.round(m / 1000)} km` : `${Math.max(1, Math.round(m))} m`);
const map = (geo) => {
  const url = mapsUrl(geo);
  if (!url) return null;
  const caption = geo.geo_source === 'gps'
    ? `Position GPS du lecteur${geo.accuracy_m ? `, précise à environ ${accuracy(geo.accuracy_m)}` : ''}.`
    : "Position approximative, estimée par l'adresse IP : elle peut désigner la ville du fournisseur d'accès.";
  return {
    html: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;margin:0 0 8px"><tr><td align="center" style="background:#F7F1DF;border:1px solid #E9DDB5;border-radius:10px">
<a href="${esc(url)}" style="display:block;padding:14px 20px;font:600 14px/1.2 ${SANS};color:${GOLD_DARK};text-align:center;text-decoration:none">Voir la position sur Google Maps</a></td></tr></table>
<p style="margin:0 0 18px;font:400 12px/1.6 ${SANS};color:${MUTED};text-align:center">${esc(caption)}</p>`,
    text: `Voir la position sur Google Maps : ${url}\n${caption}`,
  };
};
const details = (rows, title) => {
  const list = rows.filter(([, v]) => v !== undefined && v !== null && v !== '');
  return {
    html: `${title ? `<p style="margin:6px 0 8px;font:600 13px/1.5 ${SANS};color:${INK}">${esc(title)}</p>` : ''}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;background:${FILL};border-radius:12px"><tr><td style="padding:6px 18px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${list.map(([k, v, mono], i) => `<tr>
<td valign="top" style="padding:10px 12px 10px 0;width:34%;font:400 13px/1.5 ${SANS};color:${MUTED};${i ? `border-top:1px solid ${LINE}` : ''}">${esc(k)}</td>
<td valign="top" style="padding:10px 0;font:${mono ? `400 12px/1.6 ${MONO}` : `500 13px/1.5 ${SANS}`};color:${INK};word-break:${mono ? 'break-all' : 'break-word'};${i ? `border-top:1px solid ${LINE}` : ''}">${esc(v)}</td></tr>`).join('')}</table></td></tr></table>`,
    text: `${title ? `${title}\n` : ''}${list.map(([k, v]) => `${k} : ${v}`).join('\n')}`,
  };
};
const note = (text) => ({ html: `<p style="margin:6px 0 0;padding-top:16px;border-top:1px solid ${LINE};font:400 12px/1.65 ${SANS};color:${MUTED}">${esc(text)}</p>`, text });
const stats = (items) => ({
  html: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 20px"><tr>${items.map(([v, l], i) => `${i ? '<td style="width:8px"></td>' : ''}<td align="center" valign="top" width="32%" style="background:${FILL};border-radius:12px;padding:16px 6px">
<div style="font:600 26px/1.1 ${SANS};color:${INK}">${esc(v)}</div><div style="margin-top:6px;font:400 12px/1.4 ${SANS};color:${MUTED}">${esc(l)}</div></td>`).join('')}</tr></table>`,
  text: items.map(([v, l]) => `${l} : ${v}`).join('\n'),
});

function render({ type, subject, title, preview, blocks, reason }) {
  const content = blocks.filter(Boolean);
  const why = reason || 'Message automatique de REVONE, merci de ne pas y répondre.';
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:${PAGE};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preview || title)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PAGE}"><tr><td align="center" style="padding:36px 14px">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="width:100%;max-width:560px">
<tr><td align="center" style="padding:0 0 24px"><table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td valign="middle" style="padding-right:10px"><img src="cid:${LOGO_CID}" width="26" height="26" alt="" style="display:block;border:0"></td>
<td valign="middle" style="font:600 19px/1 ${SANS};letter-spacing:3px;color:${INK}">REVONE</td></tr></table></td></tr>
<tr><td style="background:#FFFFFF;border-radius:16px;border-top:3px solid ${GOLD};padding:32px 30px 30px">
<h1 style="margin:0 0 18px;font:600 22px/1.3 ${SANS};letter-spacing:-0.3px;color:${INK}">${esc(title)}</h1>
${content.map((b) => b.html).join('\n')}
</td></tr>
<tr><td align="center" style="padding:22px 20px 0;font:400 12px/1.7 ${SANS};color:${MUTED}">${esc(why)}<br>REVONE, protection et traçabilité de vos documents confidentiels.<br>
<a href="${esc(config.appUrl)}/privacy" style="color:${MUTED}">Confidentialité</a>&nbsp;&nbsp;&nbsp;&nbsp;<a href="${esc(config.appUrl)}/cgu" style="color:${MUTED}">Conditions d'utilisation</a></td></tr>
</table></td></tr></table></body></html>`;
  const text = `${title}\n\n${content.map((b) => b.text).join('\n\n')}\n\n${why}\nREVONE, protection et traçabilité de vos documents confidentiels.`;
  return { type, subject, html, text };
}

const SETTINGS_HINT = 'Vous pouvez régler ces e-mails dans Paramètres, rubrique Notifications.';
const plural = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;

export const otpMail = (otp) => render({
  type: 'otp', subject: 'Votre code de vérification REVONE', title: 'Confirmez votre adresse e-mail',
  preview: 'Votre code est valable 15 minutes.',
  blocks: [p('Saisissez ce code pour activer votre compte REVONE.'), code(otp, 'Valable 15 minutes, à usage unique'),
    note("Personne chez REVONE ne vous demandera ce code. Si vous n'êtes pas à l'origine de cette inscription, ignorez ce message.")],
});

export const welcomeMail = ({ name }) => render({
  type: 'welcome', subject: 'Bienvenue sur REVONE', title: 'Votre compte est activé',
  blocks: [p(`Bonjour ${name}, votre adresse est confirmée. Vous pouvez protéger votre premier document et suivre chacune de ses consultations.`),
    details([['Protéger', 'Déposez un document et choisissez ses protections.'], ['Partager', 'Envoyez un lien au nom de chaque destinataire.'], ['Suivre', 'Consultez le journal des ouvertures et des alertes.']]),
    button(`${config.appUrl}/dashboard`, 'Ouvrir mon espace'),
    note('Pour renforcer la sécurité de votre compte, activez la double authentification dans Paramètres.')],
});

export const resetMail = (url) => render({
  type: 'reset', subject: 'Réinitialisation de votre mot de passe REVONE', title: 'Choisissez un nouveau mot de passe',
  preview: 'Le lien est valable une heure.',
  blocks: [p("Une réinitialisation a été demandée pour votre compte. Le lien ci-dessous est valable une heure et ne peut servir qu'une fois."),
    button(url, 'Définir un nouveau mot de passe'),
    note("Si vous n'êtes pas à l'origine de cette demande, ignorez ce message : votre mot de passe actuel reste valable.")],
});

const SECURITY_EVENTS = {
  password_changed: ['Votre mot de passe a été modifié', 'Le mot de passe de votre compte vient d\'être changé. Vos autres sessions ont été fermées.'],
  google_linked: ['Connexion Google associée à votre compte', 'Votre compte REVONE peut désormais être ouvert avec « Continuer avec Google ».'],
  mfa_enabled: ['Double authentification activée', 'La double authentification protège désormais votre compte. Conservez vos codes de secours en lieu sûr.'],
  mfa_disabled: ['Double authentification désactivée', 'La double authentification n\'est plus active sur votre compte.'],
  locked: ['Compte temporairement verrouillé', 'Plusieurs tentatives de connexion ont échoué. Par sécurité, la connexion est bloquée pendant quelques minutes.'],
};
export const securityMail = (event, { ip, at } = {}) => {
  const [title, intro] = SECURITY_EVENTS[event];
  return render({
    type: `security.${event}`, subject: `REVONE : ${title}`, title,
    blocks: [p(intro), details([['Date', formatDate(at)], ['Adresse IP', ip]]), button(`${config.appUrl}/forgot-password`, 'Sécuriser mon compte'),
      note("Si vous êtes à l'origine de cette action, aucune démarche n'est nécessaire. Sinon, changez immédiatement votre mot de passe.")],
  });
};

export const shareMail = ({ ownerName, fileName, url, code: accessCode, message }) => render({
  type: 'share', subject: `${ownerName} partage « ${fileName} » avec vous`, title: 'Un document protégé vous attend',
  blocks: [p(`${ownerName} partage avec vous le document « ${fileName} » dans un lecteur sécurisé.`, { strong: [ownerName, fileName] }),
    message ? details([['Message', message]]) : null,
    button(url, 'Ouvrir le document'),
    accessCode ? code(accessCode, "Code d'accès à saisir à l'ouverture") : null,
    note('Ce document est confidentiel. Sa consultation est tracée et un filigrane peut porter votre identité. Ne transférez ni ce lien ni ce code.')],
});

export const accessCodeMail = ({ fileName, code: accessCode, purpose, link }) => render({
  type: 'access_code', subject: "Votre code d'autorisation REVONE", title: 'Votre demande est approuvée',
  blocks: [p(`Votre demande concernant « ${fileName} » (${purpose}) a été acceptée.`, { strong: [fileName] }), code(accessCode, 'Usage limité'),
    link ? button(link, 'Ouvrir le document') : null, note('Ne partagez pas ce code : son utilisation est enregistrée à votre nom.')],
});

export const accessRejectedMail = ({ fileName }) => render({
  type: 'access_rejected', subject: `Votre demande concernant « ${fileName} »`, title: "Votre demande n'a pas été acceptée",
  blocks: [p(`Le propriétaire du document « ${fileName} » n'a pas donné une suite favorable à votre demande.`, { strong: [fileName] }),
    note('Pour plus de précisions, contactez directement la personne qui vous a transmis le document.')],
});

export const accessRequestMail = ({ fileName, requester, email, kind, message, place, geo }) => render({
  type: 'access_request', subject: `Demande d'autorisation pour « ${fileName} »`, title: 'Une demande attend votre réponse',
  blocks: [p(`Un lecteur demande une autorisation sur « ${fileName} ».`, { strong: [fileName] }),
    details([['Demandeur', requester], ['E-mail', email], ['Demande', kind], ['Message', message], ['Lieu', place], ['Date', formatDate()]]), map(geo),
    button(`${config.appUrl}/requests`, 'Traiter la demande'), note("Aucun accès n'est accordé sans votre approbation.")],
});

export const inviteMail = ({ ownerName, fileName, inviteUrl, permissions = {} }) => {
  const perms = [permissions.can_protect && 'protéger le document', permissions.can_approve_requests && "approuver les demandes d'accès", permissions.can_view_combination && 'consulter la combinaison forensique'].filter(Boolean);
  return render({
    type: 'invite', subject: `${ownerName} vous invite à collaborer sur REVONE`, title: 'Invitation à collaborer',
    blocks: [p(`${ownerName} vous invite à collaborer sur le document « ${fileName} ».`, { strong: [ownerName, fileName] }),
      details([['Document', fileName], ['Autorisations', perms.join(', ') || 'consultation du suivi']]),
      button(inviteUrl, "Accepter l'invitation"), note("L'invitation est réservée à cette adresse e-mail. Connectez-vous ou créez un compte avec elle.")],
  });
};

export const inviteAnswerMail = ({ collaborator, fileName, accepted }) => render({
  type: 'invite_answer', subject: `Invitation ${accepted ? 'acceptée' : 'refusée'} : « ${fileName} »`, title: `Invitation ${accepted ? 'acceptée' : 'refusée'}`,
  blocks: [p(`${collaborator} a ${accepted ? 'accepté' : 'refusé'} votre invitation à collaborer sur « ${fileName} ».`, { strong: [collaborator, fileName] }),
    button(`${config.appUrl}/files`, 'Voir mes fichiers')],
});

export const firstViewMail = ({ fileName, viewer, place, geo, device, at, url }) => render({
  type: 'first_view', subject: `« ${fileName} » vient d'être ouvert`, title: 'Première consultation',
  blocks: [p(`Votre document « ${fileName} » vient d'être ouvert pour la première fois.`, { strong: [fileName] }),
    details([['Lecteur', viewer], ['Lieu', place || 'non déterminé'], ['Appareil', typeof device === 'string' && device ? device : 'non déterminé'], ['Date', formatDate(at)]]), map(geo),
    button(url, "Suivre l'activité"), note(SETTINGS_HINT)],
});

export const incidentMail = ({ fileName, title, detail, place, geo, device, at }) => render({
  type: 'incident', subject: `Alerte : ${title || 'incident de sécurité'}, « ${fileName} »`, title: title || 'Incident de sécurité',
  blocks: [p(`Une action surveillée a été détectée sur votre document « ${fileName} » et consignée dans son journal.`, { strong: [fileName] }),
    details([['Détail', detail], ['Lieu', place || 'Position non communiquée'], ['Appareil', device], ['Adresse IP', geo?.ip_address], ['Date', formatDate(at)]]), map(geo), button(`${config.appUrl}/alerts`, "Voir l'alerte"),
    note(`Surveillance renforcée : un e-mail par action non autorisée, 60 au maximum par document et par heure. Le journal conserve tout. ${SETTINGS_HINT}`)],
});

export const weeklyDigestMail = ({ name, views, incidents, pending, topDocuments, url }) => render({
  type: 'digest', subject: 'Votre semaine sur REVONE', title: 'Votre semaine en bref',
  blocks: [p(`Bonjour ${name}, voici l'activité de vos documents protégés sur les 7 derniers jours.`),
    stats([[views, 'Consultations'], [incidents, 'Incidents bloqués'], [pending, 'Demandes en attente']]),
    topDocuments.length ? details(topDocuments.map((d) => [d.name, plural(d.views, 'consultation')]), 'Documents les plus consultés') : null,
    button(url, 'Ouvrir le tableau de bord'), note(SETTINGS_HINT)],
});

export const contactMail = ({ name, email, subject, message }) => render({
  type: 'contact', subject: `Nouveau message du site : ${subject || name}`, title: 'Nouveau message de contact',
  blocks: [details([['Nom', name], ['E-mail', email], ['Sujet', subject || 'sans objet']]), p(message), button(`mailto:${email}`, 'Répondre'),
    note('Message envoyé depuis le formulaire de contact du site. Vérifiez l\'expéditeur avant de répondre.')],
});

export const opsAlertMail = ({ title, details: info }) => render({
  type: 'ops', subject: `REVONE, alerte d'exploitation : ${title}`, title: "Alerte d'exploitation",
  blocks: [p(title), details([['Détail', info], ['Serveur', config.appUrl], ['Date', formatDate()]]), note('Message réservé aux administrateurs de la plateforme.')],
});

export const anchorMail = (a) => render({
  type: 'anchor', subject: `REVONE, ancrage du journal n° ${a.id}`, title: 'Ancrage du journal de traçabilité',
  blocks: [p("Voici l'empreinte du journal à la date indiquée."),
    details([['Ancrage', String(a.id)], ['Date', formatDate(a.created_at)], ['Empreinte', a.digest, true], ['Précédente', a.prev_digest, true], ['Liens', String(a.links_count)], ['Événements', String(a.events_count)]]),
    note("Conservez ce message : il permet de prouver que le journal n'a pas été modifié depuis cette date.")],
});

export const accountDeletedMail = () => render({
  type: 'account_deleted', subject: 'Votre compte REVONE a été supprimé', title: 'Compte supprimé',
  blocks: [p("Votre compte et l'ensemble des données associées (fichiers, liens, journaux, alertes) ont été supprimés définitivement, conformément à votre demande."),
    note('Les sauvegardes chiffrées contenant ces données sont écrasées dans le délai de rotation indiqué dans la politique de confidentialité.')],
});

export const testMail = () => render({
  type: 'test', subject: 'REVONE, test de votre messagerie', title: 'La configuration fonctionne',
  blocks: [p('Si vous lisez ce message, REVONE peut envoyer ses codes, invitations et alertes avec ce serveur.'), details([['Serveur', config.appUrl], ['Date', formatDate()]])],
});
