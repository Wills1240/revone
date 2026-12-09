// Lance l'API (../api, port 3001) et le front Vite (port 5173) ensemble, sans dépendance supplémentaire.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const API = path.resolve(WEB, '..', 'api');
const procs = [];
function run(name, cmd, args, cwd) {
  const p = spawn(cmd, args, { stdio: 'inherit', shell: false, cwd });
  p.on('exit', (code) => { if (code) console.log(`[${name}] arrêté (code ${code})`); procs.forEach((x) => x.kill()); process.exit(code || 0); });
  procs.push(p);
}
for (const [dir, nom] of [[WEB, 'web'], [API, 'api']]) {
  if (!fs.existsSync(path.join(dir, 'node_modules'))) { console.error(`Dépendances manquantes : lancez d'abord « npm install » dans le dossier ${nom}.`); process.exit(1); }
}
run('api', process.execPath, ['--watch', 'src/index.js'], API);
const require = createRequire(import.meta.url);
const viteBin = path.join(path.dirname(require.resolve('vite/package.json')), 'bin', 'vite.js');
run('web', process.execPath, [viteBin], WEB);
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { procs.forEach((x) => x.kill()); process.exit(0); });
