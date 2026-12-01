// Génère les secrets de production : npm run secret
// À copier dans la configuration de l'hébergement (variables d'environnement), jamais dans le dépôt.
import crypto from 'node:crypto';

const strongCode = () => {
  const sets = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnopqrstuvwxyz', '23456789', '@#%+=?!'];
  const all = sets.join('');
  const chars = sets.map((s) => s[crypto.randomInt(s.length)]);
  while (chars.length < 16) chars.push(all[crypto.randomInt(all.length)]);
  for (let i = chars.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [chars[i], chars[j]] = [chars[j], chars[i]]; }
  return chars.join('');
};

console.log('# Secrets REVONE générés le', new Date().toISOString());
console.log('# Conservez APP_SECRET et BACKUP_KEY dans un coffre : sans eux, fichiers et sauvegardes sont illisibles.');
console.log(`APP_SECRET=${crypto.randomBytes(48).toString('base64url')}`);
console.log(`BACKUP_KEY=${crypto.randomBytes(48).toString('base64url')}`);
console.log(`ADMIN_ACCESS_CODE=${strongCode()}`);
