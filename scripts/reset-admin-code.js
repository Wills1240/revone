// Réinitialise le code d'accès administrateur : npm run reset-admin-code -- [nouveau-code]
// Sans argument (développement uniquement) : Revone123, insensible à la casse.
// En production, un code robuste est obligatoire (10 caractères minimum, 3 types de caractères).
process.env.REVONE_DISABLE_JOBS = '1';
const { config } = await import('../server/config.js');
const { kvSet, closeDb } = await import('../server/db/index.js');
const { adminCodeHash, adminCodeIssue, DEFAULT_ADMIN_CODE } = await import('../server/routes/admin.js');

const given = (process.argv[2] || '').trim();
const code = given || DEFAULT_ADMIN_CODE;
if (given || config.isProd) {
  const issue = adminCodeIssue(code);
  if (issue) { console.error(issue); process.exit(1); }
}
const caseSensitive = !!given;
kvSet('admin_code_hash', adminCodeHash(code, caseSensitive));
kvSet('admin_code_cs', caseSensitive ? '1' : '0');
kvSet('admin_code_v', given ? '3' : '2');
closeDb();
console.log(`Code administrateur réinitialisé${given ? ' (sensible à la casse)' : ` : ${DEFAULT_ADMIN_CODE} (majuscules et minuscules indifférentes)`}.`);
process.exit(0);
