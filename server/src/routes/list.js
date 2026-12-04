// Mis listas. Todas las consultas filtran por req.user.id: nadie toca listas ajenas.
import { Router } from 'express';
import { pool, withTransaction } from '../db.js';
import { HttpError } from '../errors.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { validate } from '../middleware/validate.js';
import { catalog } from '../services/catalog/index.js';
import { englishTitle } from '../services/englishTitles.js';
import { resolveEntry } from '../services/listRules.js';
import { LIST_STATUSES, malIdParam } from '../validators/common.js';
import { listQuery, patchEntrySchema, putEntrySchema } from '../validators/list.js';

const COLUMNS = 'mal_id, title, title_english, image_url, genres, episodes_total, status, episodes_watched, score, updated_at';

function toEntry(row) {
  return {
    malId: row.mal_id,
    title: row.title,
    titleEnglish: row.title_english || null,
    imageUrl: row.image_url,
    genres: row.genres ?? [],
    episodesTotal: row.episodes_total,
    status: row.status,
    episodesWatched: row.episodes_watched,
    score: row.score,
    updatedAt: row.updated_at,
  };
}

export async function countByStatus(userId) {
  const [rows] = await pool.query('SELECT status, COUNT(*) AS total FROM user_anime WHERE user_id = ? GROUP BY status', [userId]);
  const counts = Object.fromEntries(LIST_STATUSES.map((s) => [s, 0]));
  for (const r of rows) counts[r.status] = Number(r.total);
  return counts;
}

async function findEntry(conn, userId, malId, { lock = false } = {}) {
  const [[row]] = await conn.query(
    `SELECT ${COLUMNS} FROM user_anime WHERE user_id = ? AND mal_id = ?${lock ? ' FOR UPDATE' : ''}`,
    [userId, malId],
  );
  return row ?? null;
}

// Lee la fila con bloqueo, aplica las reglas y guarda; todo en una transacción
// para que dos clics seguidos en "+1" no se pisen.
async function updateEntry(userId, malId, changes, meta) {
  try {
    return await withTransaction(async (conn) => {
      const row = await findEntry(conn, userId, malId, { lock: true });
      if (!row && !meta) throw new HttpError(404, 'Ese anime no está en tu lista');

      const episodesTotal = meta ? meta.episodesTotal : row.episodes_total;
      const current = row && { status: row.status, episodesWatched: row.episodes_watched, score: row.score };
      const next = resolveEntry(current, changes, episodesTotal);

      if (row) {
        await conn.query(
          `UPDATE user_anime SET status = ?, episodes_watched = ?, score = ?
             ${meta ? ', title = ?, title_english = ?, image_url = ?, genres = ?, episodes_total = ?' : ''}
           WHERE user_id = ? AND mal_id = ?`,
          [
            next.status,
            next.episodesWatched,
            next.score,
            ...(meta ? [meta.title, meta.titleEnglish, meta.imageUrl, JSON.stringify(meta.genres), meta.episodesTotal] : []),
            userId,
            malId,
          ],
        );
      } else {
        await conn.query(
          `INSERT INTO user_anime (user_id, mal_id, title, title_english, image_url, genres, episodes_total, status, episodes_watched, score)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            userId,
            malId,
            meta.title,
            meta.titleEnglish,
            meta.imageUrl,
            JSON.stringify(meta.genres),
            meta.episodesTotal,
            next.status,
            next.episodesWatched,
            next.score,
          ],
        );
      }
      // Con lock para leer lo último confirmado: en TiDB una lectura normal usa el snapshot del
      // inicio de la transacción y no vería una fila que otra insertó mientras tanto.
      return toEntry(await findEntry(conn, userId, malId, { lock: true }));
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') throw new HttpError(409, 'Ese anime se acaba de agregar. Recarga e inténtalo otra vez.');
    throw err;
  }
}

export const listRouter = Router();
listRouter.use(requireAuth);

// Lista de un usuario (la mía o, en modo lectura, la de un perfil), opcionalmente por estado.
export async function listEntries(userId, status) {
  const params = [userId];
  let sql = `SELECT ${COLUMNS} FROM user_anime WHERE user_id = ?`;
  if (status) {
    sql += ' AND status = ?';
    params.push(status);
  }
  sql += ' ORDER BY updated_at DESC, id DESC';
  const [rows] = await pool.query(sql, params);
  return rows.map(toEntry);
}

listRouter.get('/', validate(listQuery, 'query'), async (req, res) => {
  const { status } = req.valid.query;
  res.json({ items: await listEntries(req.user.id, status), counts: await countByStatus(req.user.id) });
});

listRouter.get('/:malId', validate(malIdParam, 'params'), async (req, res) => {
  const row = await findEntry(pool, req.user.id, req.valid.params.malId);
  res.json({ entry: row ? toEntry(row) : null });
});

// Agregar o cambiar de estado. Títulos, imagen, géneros y total salen del catálogo (con caché),
// nunca del cliente. Si ya estaba en la lista y conocemos el total y el título en inglés
// (o que no tiene), no hace falta consultar el catálogo.
listRouter.put('/:malId', validate(malIdParam, 'params'), validate(putEntrySchema), async (req, res) => {
  const { malId } = req.valid.params;
  const existing = await findEntry(pool, req.user.id, malId);
  const required = !existing || existing.episodes_total == null;

  let meta = null;
  if (required || existing.title_english == null) {
    try {
      const anime = await catalog.detail(malId);
      meta = {
        title: anime.title.slice(0, 255),
        titleEnglish: englishTitle(anime),
        imageUrl: anime.imageUrl?.slice(0, 512) ?? null,
        genres: anime.genres,
        // Un total ya conocido no se pisa: podría quedar por debajo de lo visto.
        episodesTotal: existing?.episodes_total ?? anime.episodes,
      };
    } catch (err) {
      // Si solo faltaba el título en inglés, el cambio sigue sin él y se pedirá otra vez.
      if (required) throw err;
    }
  }

  const entry = await updateEntry(req.user.id, malId, req.valid.body, meta);
  res.status(existing ? 200 : 201).json({ entry });
});

listRouter.patch('/:malId', validate(malIdParam, 'params'), validate(patchEntrySchema), async (req, res) => {
  const entry = await updateEntry(req.user.id, req.valid.params.malId, req.valid.body, null);
  res.json({ entry });
});

listRouter.delete('/:malId', validate(malIdParam, 'params'), async (req, res) => {
  const [result] = await pool.query('DELETE FROM user_anime WHERE user_id = ? AND mal_id = ?', [req.user.id, req.valid.params.malId]);
  if (result.affectedRows === 0) throw new HttpError(404, 'Ese anime no está en tu lista');
  res.status(204).end();
});
