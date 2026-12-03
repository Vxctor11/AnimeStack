// Perfiles. Solo para usuarios con sesión; nunca se expone el email.
import { Router } from 'express';
import { pool } from '../db.js';
import { HttpError } from '../errors.js';
import { avatarUrl } from '../services/avatar.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { validate } from '../middleware/validate.js';
import { relation, relationFromRow, requireUser } from '../services/friendships.js';
import { countByStatus, listEntries } from './list.js';
import { listQuery } from '../validators/list.js';
import { userSearchQuery, usernameParam } from '../validators/users.js';

const SEARCH_LIMIT = 20;

export const usersRouter = Router();
usersRouter.use(requireAuth);

// Buscar usuarios por nombre: primero los que empiezan por el texto, luego los que lo contienen.
usersRouter.get('/search', validate(userSearchQuery, 'query'), async (req, res) => {
  const { q } = req.valid.query;
  const escaped = q.replace(/[\\%_]/g, (c) => `\\${c}`);
  const me = req.user.id;
  const [rows] = await pool.query(
    `SELECT u.id, u.username, u.avatar_updated_at, f.id AS f_id, f.requester_id, f.status
       FROM users u
       LEFT JOIN friendships f ON f.user_low = LEAST(u.id, ?) AND f.user_high = GREATEST(u.id, ?)
      WHERE u.username LIKE ? AND u.id <> ?
      ORDER BY (u.username LIKE ?) DESC, u.username
      LIMIT ?`,
    [me, me, `%${escaped}%`, me, `${escaped}%`, SEARCH_LIMIT],
  );
  res.json({
    items: rows.map((r) => ({
      username: r.username,
      avatarUrl: avatarUrl(r.username, r.avatar_updated_at),
      friendship: relationFromRow(me, r.id, r.f_id ? { id: r.f_id, requester_id: r.requester_id, status: r.status } : null),
    })),
  });
});

usersRouter.get('/:username', validate(usernameParam, 'params'), async (req, res) => {
  const user = await requireUser(req.valid.params.username);
  res.json({
    user: { username: user.username, avatarUrl: avatarUrl(user.username, user.avatar_updated_at), createdAt: user.created_at },
    counts: await countByStatus(user.id),
    friendship: await relation(req.user.id, user.id),
  });
});

// Lista de otro usuario, solo lectura.
usersRouter.get('/:username/list', validate(usernameParam, 'params'), validate(listQuery, 'query'), async (req, res) => {
  const user = await requireUser(req.valid.params.username);
  res.json({ items: await listEntries(user.id, req.valid.query.status), counts: await countByStatus(user.id) });
});

// La imagen del avatar. La URL lleva ?v=<fecha de subida>: si cambia, cambia la URL,
// así que se puede guardar en caché mucho tiempo.
usersRouter.get('/:username/avatar', validate(usernameParam, 'params'), async (req, res) => {
  const [[row]] = await pool.query('SELECT avatar, avatar_type FROM users WHERE username = ?', [req.valid.params.username]);
  if (!row?.avatar) throw new HttpError(404, 'Este usuario no tiene avatar');
  res.set({
    'Content-Type': row.avatar_type,
    'Cache-Control': 'private, max-age=604800',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'",
  });
  res.send(row.avatar);
});
