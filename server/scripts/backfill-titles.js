// Rellena los títulos en inglés que faltan en la base DB_NAME. Uso:
//   npm run db:backfill-titles
// Gasta una petición al catálogo por anime distinto sin consultar. Se puede repetir.
import { config } from '../src/config.js';
import { pool } from '../src/db.js';
import { catalog } from '../src/services/catalog/index.js';
import { backfillTitles } from '../src/services/englishTitles.js';

try {
  console.log(`Base "${config.db.database}", catálogo "${catalog.name}"`);
  const r = await backfillTitles({ pool, catalog });
  console.log(`Animes pendientes: ${r.pending} · consultas: ${r.requested} · guardados: ${r.saved} · fallidos: ${r.failed}`);
  if (r.aborted) console.log('Se detuvo antes de terminar. Vuelve a ejecutarlo más tarde.');
  if (r.failed) process.exitCode = 1;
} catch (err) {
  console.error('Error al rellenar los títulos:', err.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
