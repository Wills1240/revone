// Sauvegarde chiffrée immédiate : npm run backup
// Nécessite BACKUP_KEY (32 caractères minimum). L'archive est écrite dans BACKUP_DIR (par défaut : backups/).
process.env.REVONE_DISABLE_JOBS = '1';
const { runBackup, backupConfigured } = await import('../server/backup.js');
const { closeDb } = await import('../server/db/index.js');
if (!backupConfigured()) {
  console.error('BACKUP_KEY absent ou trop court (32 caractères minimum). Générez-en un avec « npm run secret ».');
  process.exit(1);
}
try {
  const r = await runBackup({ reason: 'cli' });
  console.log(`Sauvegarde créée : ${r.file} (${(r.size / 1048576).toFixed(1)} Mo, ${r.uploads} fichier(s), ${r.duration_ms} ms)`);
  if (r.copied_to) console.log(`Copie hors serveur : ${r.copied_to}`);
  if (r.missing_uploads) console.warn(`Attention : ${r.missing_uploads} fichier(s) référencé(s) introuvable(s) sur le disque.`);
  closeDb();
  process.exit(0);
} catch (e) {
  console.error(`Échec de la sauvegarde : ${e.message}`);
  process.exit(1);
}
