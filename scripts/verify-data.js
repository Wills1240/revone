// Vérification complète d'un dossier de données : intégrité SQLite, authentification de chaque fichier chiffré
// (tous les blocs + empreinte SHA-256), intégrité de chaque chaîne de traçabilité et des ancrages.
//   npm run verify            (dossier DATA_DIR courant)
process.env.REVONE_DISABLE_JOBS = '1';
const { db, closeDb, selectEntities } = await import('../server/db/index.js');
const { verifyFile } = await import('../server/storage.js');
const { verifyLinkChain } = await import('../server/events.js');
const { verifyAnchors } = await import('../server/anchor.js');
const { purgedLinkIds } = await import('../server/account.js');

let failures = 0;
const fail = (m) => { failures++; console.error(`  ÉCHEC  ${m}`); };

const integrity = db.pragma('integrity_check', { simple: true });
if (integrity === 'ok') console.log('  OK     Base SQLite intègre'); else fail(`Base SQLite : ${integrity}`);

const uploads = db.prepare('SELECT * FROM uploads').all();
let filesOk = 0;
for (const up of uploads) {
  try { await verifyFile(up); filesOk++; } catch (e) { fail(`Fichier ${up.id} (${up.name}) : ${e.message}`); }
}
console.log(`  ${filesOk === uploads.length ? 'OK    ' : 'ÉCHEC '} Fichiers authentifiés : ${filesOk}/${uploads.length}`);

const linkIds = [...new Set(selectEntities('TrackingEvent', {}).map((e) => e.link_id))];
let chainsOk = 0;
for (const id of linkIds) {
  const r = verifyLinkChain(id);
  if (r.ok) chainsOk++; else fail(`Chaîne du lien ${id} rompue à l'événement ${r.broken_at} : ${r.reason}`);
}
console.log(`  ${chainsOk === linkIds.length ? 'OK    ' : 'ÉCHEC '} Chaînes de traçabilité intègres : ${chainsOk}/${linkIds.length}`);

const anchors = verifyAnchors();
const purged = purgedLinkIds();
const real = anchors.problems.filter((p) => !(p.link_id && purged.has(p.link_id)));
if (real.length) real.forEach((p) => fail(`Ancrage ${p.anchor}${p.link_id ? ` (lien ${p.link_id}, n° ${p.seq})` : ''} : ${p.reason}`));
else console.log(`  OK     Ancrages cohérents : ${anchors.anchors}${anchors.problems.length ? ` (${anchors.problems.length} chaîne(s) effacée(s) par suppression de compte)` : ''}`);

closeDb();
console.log(failures ? `\n${failures} problème(s) détecté(s).` : '\nVérification réussie : données complètes et authentiques.');
process.exit(failures ? 1 : 0);
