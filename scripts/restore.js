// Restauration d'une sauvegarde chiffrée dans un dossier de données VIDE, puis vérification complète.
//
//   npm run restore -- <archive.rvbk> <dossier-cible> [--secret-out <fichier>] [--write-dev-secret] [--no-verify]
//
// BACKUP_KEY doit être défini dans l'environnement. L'APP_SECRET d'origine est contenu dans l'archive :
//   --secret-out <fichier>  l'écrit dans un fichier (droits 600) pour le reporter dans la configuration de production ;
//   --write-dev-secret      l'écrit dans <dossier-cible>/secret.key (usage en développement uniquement).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
const positional = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1] === '--secret-out'));
const [archive, target] = positional;
if (!archive || !target) {
  console.error('Usage : npm run restore -- <archive.rvbk> <dossier-cible> [--secret-out <fichier>] [--write-dev-secret] [--no-verify]');
  process.exit(1);
}
// BACKUP_KEY peut venir du fichier .env : on le lit sans charger la configuration du serveur (qui créerait des dossiers)
for (const f of ['.env', '.env.local']) {
  const file = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', f);
  if (!fs.existsSync(file)) continue;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*BACKUP_KEY\s*=\s*(.*?)\s*$/);
    if (m && process.env.BACKUP_KEY === undefined) process.env.BACKUP_KEY = m[1].replace(/^(['"])(.*)\1$/, '$2');
  }
}
const passphrase = process.env.BACKUP_KEY || '';
if (passphrase.length < 32) { console.error('BACKUP_KEY absent ou trop court.'); process.exit(1); }
const targetDir = path.resolve(target);
if (fs.existsSync(path.join(targetDir, 'revone.db'))) { console.error(`Le dossier cible contient déjà une base (${targetDir}). Choisissez un dossier vide.`); process.exit(1); }
fs.mkdirSync(targetDir, { recursive: true });

// L'import du module de sauvegarde charge la configuration : on l'isole dans un dossier temporaire neutre.
process.env.DATA_DIR = fs.mkdtempSync(path.join(targetDir, '.restore-'));
process.env.REVONE_DISABLE_JOBS = '1';
const { restoreBackup } = await import('../server/backup.js');
const { closeDb } = await import('../server/db/index.js');

const started = Date.now();
try {
  const { manifest, secret, restored } = await restoreBackup(path.resolve(archive), targetDir, passphrase);
  closeDb();
  fs.rmSync(process.env.DATA_DIR, { recursive: true, force: true, maxRetries: 5 });
  console.log(`Archive du ${manifest.created_at} (REVONE ${manifest.app_version}) restaurée : ${restored.length} élément(s) en ${Date.now() - started} ms.`);
  const secretOut = opt('--secret-out');
  if (secretOut) { fs.writeFileSync(path.resolve(secretOut), `${secret}\n`, { mode: 0o600 }); console.log(`APP_SECRET d'origine écrit dans ${path.resolve(secretOut)} (à reporter dans la configuration).`); }
  if (flag('--write-dev-secret')) { fs.writeFileSync(path.join(targetDir, 'secret.key'), secret, { mode: 0o600 }); console.log('Secret écrit dans secret.key (développement).'); }
  if (!flag('--no-verify')) {
    const verifier = path.join(path.dirname(fileURLToPath(import.meta.url)), 'verify-data.js');
    const r = spawnSync(process.execPath, [verifier], { stdio: 'inherit', env: { ...process.env, DATA_DIR: targetDir, APP_SECRET: secret, NODE_ENV: 'development', REVONE_DISABLE_JOBS: '1' } });
    process.exit(r.status ?? 1);
  }
  process.exit(0);
} catch (e) {
  console.error(`Échec de la restauration : ${e.message}`);
  process.exit(1);
}
