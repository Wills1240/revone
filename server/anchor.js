// Ancrage externe du journal de traçabilité.
//
// Périodiquement, le serveur calcule une empreinte globale de l'état de TOUTES les chaînes (tête de chaîne de chaque lien),
// chaînée avec l'ancrage précédent, puis la publie HORS du serveur : fichier sur un autre volume, webhook (coffre,
// horodatage tiers, Slack…) et/ou e-mail. Une modification ultérieure de la base, même par un administrateur disposant
// d'un accès complet au serveur, devient alors détectable par simple comparaison avec la copie externe.
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { sha256 } from './security.js';
import { chainHeads, countAllEvents, lastAnchor, insertAnchor, setAnchorPublished, listAnchors, chainEventAt } from './db/index.js';
import { log } from './logger.js';
import { sendMail } from './mailer.js';

export function computeAnchorDigest({ prevDigest, createdAt, heads }) {
  const body = heads.map((h) => `${h.link_id}:${h.seq}:${h.hash}`).join(',');
  return sha256(`revone-anchor-v1|${prevDigest}|${createdAt}|${body}`);
}

async function publish(anchor) {
  const record = {
    service: 'REVONE', type: 'journal-anchor', id: anchor.id, created_at: anchor.created_at, digest: anchor.digest,
    prev_digest: anchor.prev_digest, links: anchor.links_count, events: anchor.events_count, app_url: config.appUrl,
  };
  const results = {};
  if (config.anchor.file) {
    try {
      fs.mkdirSync(path.dirname(config.anchor.file), { recursive: true });
      fs.appendFileSync(config.anchor.file, `${JSON.stringify(record)}\n`, { mode: 0o600 });
      results.file = 'ok';
    } catch (e) { results.file = `erreur : ${e.message}`; log.error('anchor.file_failed', { error: e }); }
  }
  if (config.anchor.webhookUrl) {
    try {
      const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 10_000);
      const r = await fetch(config.anchor.webhookUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(record), signal: ctrl.signal });
      clearTimeout(t);
      results.webhook = r.ok ? 'ok' : `HTTP ${r.status}`;
      if (!r.ok) log.error('anchor.webhook_rejected', { status: r.status });
    } catch (e) { results.webhook = `erreur : ${e.message}`; log.error('anchor.webhook_failed', { error: e }); }
  }
  if (config.anchor.email) {
    try {
      await sendMail({
        to: config.anchor.email,
        subject: `REVONE, ancrage du journal n° ${anchor.id}`,
        text: `Empreinte d'ancrage du journal de traçabilité REVONE.\n\nAncrage : ${anchor.id}\nDate : ${anchor.created_at}\nEmpreinte : ${anchor.digest}\nPrécédente : ${anchor.prev_digest}\nLiens : ${anchor.links_count}\nÉvénements : ${anchor.events_count}\n\nConservez ce message : il permet de prouver que le journal n'a pas été modifié depuis cette date.`,
      });
      results.email = 'ok';
    } catch (e) { results.email = `erreur : ${e.message}`; log.error('anchor.email_failed', { error: e }); }
  }
  setAnchorPublished(anchor.id, results);
  return results;
}

// Crée un ancrage si de nouveaux événements ont été enregistrés depuis le précédent (ou si « force »).
export async function createAnchor({ force = false } = {}) {
  const heads = chainHeads();
  const events = countAllEvents();
  const prev = lastAnchor();
  if (!force && prev && prev.events_count === events) return { created: false, anchor: prev };
  if (!heads.length && !force) return { created: false, anchor: prev };
  const createdAt = new Date().toISOString();
  const prevDigest = prev?.digest || 'GENESIS';
  const digest = computeAnchorDigest({ prevDigest, createdAt, heads });
  const anchor = insertAnchor({ created_at: createdAt, prev_digest: prevDigest, digest, heads: JSON.stringify(heads), links_count: heads.length, events_count: events });
  const published = await publish(anchor);
  log.info('anchor.created', { id: anchor.id, digest, links: heads.length, events, published });
  return { created: true, anchor: { ...anchor, published: JSON.stringify(published) } };
}

// Vérifie que chaque ancrage est cohérent (chaînage + recalcul de l'empreinte) et que chaque tête ancrée existe
// toujours, inchangée, dans la base.
export function verifyAnchors(limit = 500) {
  const list = listAnchors(limit).reverse();
  const problems = [];
  let prevDigest = null;
  for (const a of list) {
    const heads = JSON.parse(a.heads);
    if (prevDigest !== null && a.prev_digest !== prevDigest) problems.push({ anchor: a.id, reason: 'Chaînage des ancrages rompu.' });
    if (computeAnchorDigest({ prevDigest: a.prev_digest, createdAt: a.created_at, heads }) !== a.digest) problems.push({ anchor: a.id, reason: 'Empreinte d\'ancrage recalculée différente.' });
    for (const h of heads) {
      const ev = chainEventAt(h.link_id, h.seq);
      if (!ev || ev.event_hash !== h.hash) problems.push({ anchor: a.id, link_id: h.link_id, seq: h.seq, reason: 'Événement ancré absent ou modifié.' });
    }
    prevDigest = a.digest;
  }
  return { ok: problems.length === 0, anchors: list.length, problems: problems.slice(0, 100) };
}

export const anchorTargets = () => ({ file: !!config.anchor.file, webhook: !!config.anchor.webhookUrl, email: !!config.anchor.email });
