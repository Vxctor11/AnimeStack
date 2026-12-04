// Descarga de mi lista en CSV o JSON. Solo usa req.user.id.
import { Router } from 'express';
import { pool } from '../db.js';
import { HttpError } from '../errors.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { validate } from '../middleware/validate.js';
import { toCsv } from '../services/csv.js';
import { exportQuery } from '../validators/export.js';
import { listEntries } from './list.js';

const CSV_HEADER = ['mal_id', 'title', 'title_english', 'status', 'episodes_watched', 'episodes_total', 'score', 'genres', 'updated_at'];

const SEPARATORS = { comma: ',', semicolon: ';' };

const toCsvRow = (e) => [
  e.malId,
  e.title,
  e.titleEnglish,
  e.status,
  e.episodesWatched,
  e.episodesTotal,
  e.score,
  e.genres.join('|'),
  e.updatedAt.toISOString(),
];

export const exportRouter = Router();
exportRouter.use(requireAuth);

exportRouter.get('/', validate(exportQuery, 'query'), async (req, res) => {
  const { format, status, sep } = req.valid.query;
  // El nombre se lee de la base: el del token puede ser anterior a un cambio de nombre.
  const [[user]] = await pool.query('SELECT username FROM users WHERE id = ?', [req.user.id]);
  if (!user) throw new HttpError(401, 'Necesitas iniciar sesión');

  const items = await listEntries(req.user.id, status);
  const exportedAt = new Date().toISOString();
  res.set('Content-Disposition', `attachment; filename="animestack-${user.username}-${exportedAt.slice(0, 10)}.${format}"`);

  if (format === 'csv') {
    res.set('Content-Type', 'text/csv; charset=utf-8');
    return res.send(toCsv(CSV_HEADER, items.map(toCsvRow), SEPARATORS[sep]));
  }
  res.json({ exportedAt, user: { username: user.username }, statusFilter: status ?? null, items });
});
