// Réinitialise le code d'accès administrateur : npm run reset-admin-code [nouveau-code]
// (sans argument : Revone123, insensible à la casse). Le serveur peut rester arrêté ou allumé.
import { kvSet } from '../server/db.js';
import { adminCodeHash } from '../server/routes/admin.js';
const code = (process.argv[2] || 'Revone123').trim();
if (!/^\S{4,64}$/.test(code)) { console.error('✖ Le code doit contenir 4 à 64 caractères sans espace.'); process.exit(1); }
kvSet('admin_code_hash', adminCodeHash(code, false));
kvSet('admin_code_cs', '0');
console.log(`✔ Code administrateur réinitialisé : ${code}  (majuscules/minuscules indifférentes)`);
process.exit(0);
