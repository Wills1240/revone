// Lance l'API (port 3001) et le front Vite (port 5173) ensemble — sans dépendance.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';

const procs = [];
function run(name, cmd, args) {
  const p = spawn(cmd, args, { stdio: 'inherit', shell: false });
  p.on('exit', (code) => { if (code) console.log(`[${name}] arrêté (code ${code})`); procs.forEach((x) => x.kill()); process.exit(code || 0); });
  procs.push(p);
}
if (!fs.existsSync('node_modules')) { console.error('✖ Dépendances manquantes : lancez d\'abord « npm install ».'); process.exit(1); }
run('api', process.execPath, ['--watch', 'server/index.js']);
const require = createRequire(import.meta.url);
const viteBin = path.join(path.dirname(require.resolve('vite/package.json')), 'bin', 'vite.js');
run('web', process.execPath, [viteBin]);
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { procs.forEach((x) => x.kill()); process.exit(0); });
