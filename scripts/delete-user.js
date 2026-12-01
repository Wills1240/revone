// Supprime définitivement un compte et toutes ses données : npm run delete-user -- <email> --confirm
// Usage typique : retirer les comptes de test avant la mise en production.
process.env.REVONE_DISABLE_JOBS = '1';
const { userByEmail, countAdmins, closeDb } = await import('../server/db/index.js');
const { purgeUser } = await import('../server/account.js');

const email = (process.argv[2] || '').trim().toLowerCase();
if (!email || !process.argv.includes('--confirm')) {
  console.error('Usage : npm run delete-user -- <email> --confirm');
  process.exit(1);
}
const user = userByEmail(email);
if (!user) { console.error(`Aucun compte pour ${email}.`); process.exit(1); }
if (user.role === 'admin' && countAdmins() <= 1) { console.error('Impossible : c\'est le dernier administrateur.'); process.exit(1); }
const summary = await purgeUser(user.id);
closeDb();
console.log(`Compte ${email} supprimé :`, summary);
process.exit(0);
