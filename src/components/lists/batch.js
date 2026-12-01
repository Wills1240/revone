// Traitement par lots des listes (suppressions, marquages) : quelques requêtes à la fois, jamais d'échec silencieux.
// Renvoie les éléments traités, le nombre d'échecs et la première erreur rencontrée.
export async function runBatch(items, fn, concurrency = 6) {
  const list = [...items];
  const done = [];
  const errors = [];
  let index = 0;
  async function worker() {
    while (index < list.length) {
      const item = list[index++];
      try { await fn(item); done.push(item); } catch (err) { errors.push(err); }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, list.length) }, worker));
  return { done, failed: errors.length, error: errors[0] || null };
}

// Pluriel simple : plural(3, "incident") donne « 3 incidents »
export const plural = (n, word, many = `${word}s`) => `${n} ${n > 1 ? many : word}`;
