// Rutas sin sesión. Solo devuelven lo que el dueño decidió compartir:
// nunca el email ni ids internos.
import { Router } from 'express';
import { pool } from '../db.js';
import { HttpError } from '../errors.js';
import { publicLimiter } from '../middleware/rateLimits.js';
import { SHARE_TOKEN_RE } from '../validators/export.js';
import { listEntries } from './list.js';

// El mismo 404 para un token mal formado, inexistente o revocado.
const NOT_FOUND = 'Este enlace no existe o ya no está disponible';

const toPublicItem = ({ malId, title, titleEnglish, imageUrl, status, episodesWatched, episodesTotal, score }) => ({
  malId,
  title,
  titleEnglish,
  imageUrl,
  status,
  episodesWatched,
  episodesTotal,
  score,
});

export const publicRouter = Router();

publicRouter.get('/share/:token', publicLimiter, async (req, res) => {
  const { token } = req.params;
  if (!SHARE_TOKEN_RE.test(token)) throw new HttpError(404, NOT_FOUND);
  const [[link]] = await pool.query(
    `SELECT s.user_id, s.token, s.status_filter, u.username
       FROM share_links s
       JOIN users u ON u.id = s.user_id
      WHERE s.token = ? AND s.revoked_at IS NULL`,
    [token],
  );
  // Defensa extra: la columna ya es ascii_bin, pero en una base sin migrar ignora mayúsculas.
  if (!link || link.token !== token) throw new HttpError(404, NOT_FOUND);

  const entries = await listEntries(link.user_id, link.status_filter ?? undefined);
  res.json({ owner: { username: link.username }, statusFilter: link.status_filter, items: entries.map(toPublicItem) });
});

// Un token con %XX roto falla al decodificarlo, antes de entrar en la ruta: también es un 404.
publicRouter.use((err, req, res, next) => next(err instanceof URIError ? new HttpError(404, NOT_FOUND) : err));
