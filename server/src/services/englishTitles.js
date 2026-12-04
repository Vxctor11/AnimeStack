// Título en inglés (user_anime.title_english): NULL = sin consultar, '' = no tiene.
const MAX_FAILURES_IN_A_ROW = 3;

// El valor que se guarda a partir de la ficha del catálogo.
export const englishTitle = (anime) => anime.titleEnglish?.slice(0, 255) ?? '';

// Rellena las filas sin consultar, con una consulta como mucho por mal_id (la cuota es
// escasa). Se puede repetir: lo ya guardado no se vuelve a pedir.
export async function backfillTitles({ pool, catalog, log = console.log }) {
  // "known": lo que ya tenga otra fila del mismo anime, que se copia sin consultar.
  const [pending] = await pool.query(
    `SELECT mal_id, MAX(title_english) AS known FROM user_anime
      GROUP BY mal_id HAVING SUM(title_english IS NULL) > 0 ORDER BY mal_id`,
  );
  const result = { pending: pending.length, requested: 0, saved: 0, failed: 0, aborted: false };
  let failuresInARow = 0;

  for (const { mal_id: malId, known } of pending) {
    let titleEnglish = known;
    if (titleEnglish == null) {
      result.requested += 1;
      try {
        titleEnglish = englishTitle(await catalog.detail(malId));
        failuresInARow = 0;
      } catch (err) {
        // Se queda en NULL, también con un 404: así no se da por consultado algo que falló.
        result.failed += 1;
        log(`mal_id ${malId}: ${err.message}`);
        failuresInARow = err.status === 404 ? 0 : failuresInARow + 1;
        // 503 = cuota agotada. Seguir con el catálogo caído solo gastaría peticiones.
        if (err.status === 503 || failuresInARow >= MAX_FAILURES_IN_A_ROW) {
          result.aborted = true;
          break;
        }
        continue;
      }
    }
    // updated_at = updated_at: rellenar un dato no debe reordenar las listas.
    await pool.query('UPDATE user_anime SET title_english = ?, updated_at = updated_at WHERE mal_id = ? AND title_english IS NULL', [
      titleEnglish,
      malId,
    ]);
    result.saved += 1;
  }
  return result;
}
