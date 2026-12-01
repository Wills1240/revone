// Métadonnées des fichiers importés (le contenu chiffré est sur disque, voir server/storage.js).
import { db, nowIso } from './connection.js';

export const getUpload = (id) => db.prepare('SELECT * FROM uploads WHERE id = ?').get(String(id));
export function insertUpload({ id, ownerId, name, mime, size, isPublic, encAlg, encKey, sha256 }) {
  db.prepare('INSERT INTO uploads (id, owner_id, name, mime, size, is_public, created_date, enc_alg, enc_key, sha256) VALUES (?,?,?,?,?,?,?,?,?,?)')
    .run(id, ownerId, name, mime, size, isPublic ? 1 : 0, nowIso(), encAlg, encKey, sha256);
  return getUpload(id);
}
export const deleteUploadRow = (id) => db.prepare('DELETE FROM uploads WHERE id = ?').run(String(id)).changes > 0;
export const uploadsOf = (ownerId) => db.prepare('SELECT * FROM uploads WHERE owner_id = ? ORDER BY created_date').all(ownerId);
export const plaintextUploads = () => db.prepare('SELECT * FROM uploads WHERE enc_alg IS NULL').all();
export function markEncrypted(id, { encAlg, encKey, sha256 }) {
  db.prepare('UPDATE uploads SET enc_alg = ?, enc_key = ?, sha256 = ? WHERE id = ?').run(encAlg, encKey, sha256, id);
}
// Espace consommé par un utilisateur (fichiers privés et publics)
export const storageUsedBy = (ownerId) => db.prepare('SELECT COALESCE(SUM(size), 0) AS n FROM uploads WHERE owner_id = ?').get(ownerId).n;
export const storageTotals = () => db.prepare('SELECT COUNT(*) AS files, COALESCE(SUM(size), 0) AS bytes FROM uploads').get();
