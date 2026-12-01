// Compilation des filtres de type Mongo (sous-ensemble) en SQL, sur la table générique « entities ».
// Sémantique identique au filtrage JS (matchQuery) : égalité stricte, appartenance pour les champs tableaux,
// « null » = champ absent ou nul. Un filtre non compilable est signalé (residual) et appliqué ensuite en JS.
const META_COLUMNS = new Set(['id', 'created_by_id', 'created_by', 'created_date', 'updated_date']);
const FIELD_RE = /^[a-z_][a-z0-9_]*$/i;

export const isValidField = (f) => FIELD_RE.test(f);
const fieldName = (k) => (k.startsWith('data.') ? k.slice(5) : k);

// Expression SQL donnant la valeur d'un champ.
export function fieldExpr(field) {
  if (META_COLUMNS.has(field)) return field;
  if (!FIELD_RE.test(field)) throw new Error(`Champ invalide : ${field}`);
  return `json_extract(data, '$.${field}')`;
}
const typeExpr = (field) => `json_type(data, '$.${field}')`;
const isScalar = (v) => typeof v === 'string' || typeof v === 'number';

// Égalité d'un champ avec une valeur scalaire (y compris appartenance si le champ est un tableau).
function eqSql(field, value, args) {
  if (META_COLUMNS.has(field)) {
    if (value === null) return `${field} IS NULL`;
    if (!isScalar(value)) return null;
    args.push(String(value)); return `${field} = ?`;
  }
  if (value === null) return `${fieldExpr(field)} IS NULL`;
  if (value === true) return `${typeExpr(field)} = 'true'`;
  if (value === false) return `${typeExpr(field)} = 'false'`;
  if (!isScalar(value)) return null;
  if (typeof value === 'number' && !Number.isFinite(value)) return null;
  args.push(value, value);
  const scalarType = typeof value === 'number' ? `${typeExpr(field)} IN ('integer','real')` : `${typeExpr(field)} = 'text'`;
  return `((${scalarType} AND ${fieldExpr(field)} = ?) OR (${typeExpr(field)} = 'array' AND EXISTS (SELECT 1 FROM json_each(data, '$.${field}') je WHERE je.value = ? AND je.type NOT IN ('true','false'))))`;
}

function inSql(field, list, args) {
  if (!Array.isArray(list)) return null;
  if (!list.length) return '0';
  if (!list.every(isScalar)) return null;
  const ph = list.map(() => '?').join(',');
  if (META_COLUMNS.has(field)) { args.push(...list.map(String)); return `${field} IN (${ph})`; }
  args.push(...list, ...list);
  return `((${typeExpr(field)} IN ('text','integer','real') AND ${fieldExpr(field)} IN (${ph})) OR (${typeExpr(field)} = 'array' AND EXISTS (SELECT 1 FROM json_each(data, '$.${field}') je WHERE je.value IN (${ph}) AND je.type NOT IN ('true','false'))))`;
}

function cmpSql(field, op, value, args) {
  if (!isScalar(value)) return null;
  args.push(value);
  const guard = META_COLUMNS.has(field) ? '' : `${typeExpr(field)} IN ('${typeof value === 'number' ? "integer','real" : 'text'}') AND `;
  return `(${guard}${fieldExpr(field)} ${op} ?)`;
}

// Retourne { sql, args, residual } ; residual = vrai si une partie du filtre doit être vérifiée en JS.
export function compileQuery(q) {
  const args = [];
  let residual = false;
  const walk = (node) => {
    if (!node || typeof node !== 'object' || Array.isArray(node)) return '1';
    const parts = [];
    for (const [k, cond] of Object.entries(node)) {
      if (k === '$or' || k === '$and') {
        if (!Array.isArray(cond) || !cond.length) { parts.push(k === '$or' ? '0' : '1'); continue; }
        parts.push(`(${cond.map(walk).join(k === '$or' ? ' OR ' : ' AND ')})`);
        continue;
      }
      const field = fieldName(k);
      if (!FIELD_RE.test(field)) { parts.push('0'); continue; } // champ inconnu : aucun résultat (comme matchQuery)
      if (cond !== null && typeof cond === 'object' && !Array.isArray(cond)) {
        for (const [op, arg] of Object.entries(cond)) {
          let sql = null;
          switch (op) {
            case '$in': sql = inSql(field, arg, args); break;
            case '$nin': { const s = inSql(field, arg, args); sql = s && `NOT COALESCE(${s}, 0)`; break; }
            case '$ne': { const s = eqSql(field, arg, args); sql = s && `NOT COALESCE(${s}, 0)`; break; }
            case '$gt': sql = cmpSql(field, '>', arg, args); break;
            case '$gte': sql = cmpSql(field, '>=', arg, args); break;
            case '$lt': sql = cmpSql(field, '<', arg, args); break;
            case '$lte': sql = cmpSql(field, '<=', arg, args); break;
            case '$exists': sql = arg ? `${fieldExpr(field)} IS NOT NULL` : `${fieldExpr(field)} IS NULL`; break;
            default: sql = '0';
          }
          if (sql === null) { residual = true; sql = '1'; }
          parts.push(sql);
        }
      } else {
        const sql = eqSql(field, cond, args);
        if (sql === null) { residual = true; parts.push('1'); } else parts.push(sql);
      }
    }
    return parts.length ? `(${parts.join(' AND ')})` : '1';
  };
  const sql = walk(q);
  return { sql, args, residual };
}

// Tri « -champ » / « champ » ; les valeurs nulles sont toujours placées en dernier (comme sortRecords).
export function compileSort(sort) {
  const s = typeof sort === 'string' && sort ? sort : '-created_date';
  const desc = s.startsWith('-');
  const field = s.replace(/^[-+]/, '');
  if (!FIELD_RE.test(field)) return 'created_date DESC, rowid ASC';
  const expr = fieldExpr(field);
  return `(${expr} IS NULL) ASC, ${expr} ${desc ? 'DESC' : 'ASC'}, rowid ASC`;
}

// ── Filtrage JS (référence sémantique, utilisé pour les parties non compilables) ──
const eq = (a, b) => (Array.isArray(a) ? a.includes(b) || JSON.stringify(a) === JSON.stringify(b) : a === b || (a == null && b == null));
export function matchQuery(rec, q) {
  if (!q || typeof q !== 'object') return true;
  for (const [k, cond] of Object.entries(q)) {
    if (k === '$or') { if (!Array.isArray(cond) || !cond.some((c) => matchQuery(rec, c))) return false; continue; }
    if (k === '$and') { if (!Array.isArray(cond) || !cond.every((c) => matchQuery(rec, c))) return false; continue; }
    const val = rec[fieldName(k)];
    if (cond !== null && typeof cond === 'object' && !Array.isArray(cond)) {
      for (const [op, arg] of Object.entries(cond)) {
        switch (op) {
          case '$in': if (!Array.isArray(arg) || !(Array.isArray(val) ? val.some((x) => arg.includes(x)) : arg.includes(val))) return false; break;
          case '$nin': if (Array.isArray(arg) && (Array.isArray(val) ? val.some((x) => arg.includes(x)) : arg.includes(val))) return false; break;
          case '$ne': if (eq(val, arg)) return false; break;
          case '$gt': if (!(val > arg)) return false; break;
          case '$gte': if (!(val >= arg)) return false; break;
          case '$lt': if (!(val < arg)) return false; break;
          case '$lte': if (!(val <= arg)) return false; break;
          case '$exists': if ((val !== undefined && val !== null) !== !!arg) return false; break;
          default: return false;
        }
      }
    } else if (!eq(val, cond)) return false;
  }
  return true;
}
export function sortRecords(list, sort) {
  if (!sort || typeof sort !== 'string') return list;
  const desc = sort.startsWith('-'); const f = sort.replace(/^[-+]/, '');
  return [...list].sort((a, b) => {
    const x = a[f], y = b[f];
    if (x === y) return 0; if (x == null) return 1; if (y == null) return -1;
    return (x < y ? -1 : 1) * (desc ? -1 : 1);
  });
}
