// Amigos y solicitudes. Cada operación comprueba que req.user sea parte de la pareja.
import { Router } from 'express';
import { pool, withTransaction } from '../db.js';
import { HttpError } from '../errors.js';
import { msg } from '../i18n/index.js';
import { friendRequestLimiter } from '../middleware/rateLimits.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { validate } from '../middleware/validate.js';
import { areFriends, findPair, requireUser } from '../services/friendships.js';
import { compareLists } from '../services/compatibility.js';
import { notifyFriendAccepted, notifyFriendRequest } from '../services/friendMail.js';
import { avatarUrl } from '../services/avatar.js';
import { listEntries } from './list.js';
import { friendRequestBody, requestIdParam, usernameParam } from '../validators/users.js';

export const friendsRouter = Router();
friendsRouter.use(requireAuth);

friendsRouter.get('/', async (req, res) => {
  const me = req.user.id;
  const [rows] = await pool.query(
    `SELECT u.username, u.avatar_updated_at, f.accepted_at
       FROM friendships f
       JOIN users u ON u.id = IF(f.requester_id = ?, f.addressee_id, f.requester_id)
      WHERE f.status = 'accepted' AND (f.requester_id = ? OR f.addressee_id = ?)
      ORDER BY u.username`,
    [me, me, me],
  );
  res.json({ items: rows.map((r) => ({ username: r.username, avatarUrl: avatarUrl(r.username, r.avatar_updated_at), since: r.accepted_at })) });
});

friendsRouter.get('/requests', async (req, res) => {
  const me = req.user.id;
  const [rows] = await pool.query(
    `SELECT f.id, f.requester_id, f.created_at, u.username, u.avatar_updated_at
       FROM friendships f
       JOIN users u ON u.id = IF(f.requester_id = ?, f.addressee_id, f.requester_id)
      WHERE f.status = 'pending' AND (f.requester_id = ? OR f.addressee_id = ?)
      ORDER BY f.created_at DESC, f.id DESC`,
    [me, me, me],
  );
  const toItem = (r) => ({ id: r.id, username: r.username, avatarUrl: avatarUrl(r.username, r.avatar_updated_at), createdAt: r.created_at });
  res.json({
    incoming: rows.filter((r) => r.requester_id !== me).map(toItem),
    outgoing: rows.filter((r) => r.requester_id === me).map(toItem),
  });
});

// Enviar solicitud. Si el otro ya me había enviado una, se acepta directamente.
friendsRouter.post('/requests', friendRequestLimiter, validate(friendRequestBody), async (req, res) => {
  const me = req.user.id;
  const other = await requireUser(req.valid.body.username);
  if (other.id === me) throw new HttpError(400, 'friends.self');

  try {
    const friendship = await withTransaction(async (conn) => {
      const row = await findPair(conn, me, other.id, { lock: true });
      if (row?.status === 'accepted') throw new HttpError(409, msg('friends.already', { username: other.username }));
      if (row && row.requester_id === me) throw new HttpError(409, msg('friends.alreadySent', { username: other.username }));
      if (row) {
        await conn.query("UPDATE friendships SET status = 'accepted', accepted_at = CURRENT_TIMESTAMP WHERE id = ?", [row.id]);
        return { status: 'friends', requestId: null };
      }
      const [inserted] = await conn.query('INSERT INTO friendships (requester_id, addressee_id) VALUES (?, ?)', [me, other.id]);
      return { status: 'pending_sent', requestId: inserted.insertId };
    });
    // Ya confirmada (fuera del callback: un reintento de la transacción no duplica el correo).
    // En el cruce solo sale el de «aceptó», a quien envió la primera.
    if (friendship.status === 'friends') notifyFriendAccepted({ accepterId: me, requesterId: other.id });
    else notifyFriendRequest({ fromId: me, toId: other.id });
    res.status(friendship.status === 'friends' ? 200 : 201).json({ friendship });
  } catch (err) {
    // Dos solicitudes cruzadas a la vez: la segunda choca con el UNIQUE de la pareja.
    if (err.code === 'ER_DUP_ENTRY') throw new HttpError(409, 'friends.pairExists');
    throw err;
  }
});

// Aceptar: solo quien la recibió.
friendsRouter.post('/requests/:id/accept', validate(requestIdParam, 'params'), async (req, res) => {
  const me = req.user.id;
  const requesterId = await withTransaction(async (conn) => {
    // Con lock: se necesita saber quién la envió para avisarle, y nadie la toca mientras tanto.
    const [[row]] = await conn.query(
      "SELECT requester_id FROM friendships WHERE id = ? AND addressee_id = ? AND status = 'pending' FOR UPDATE",
      [req.valid.params.id, me],
    );
    if (!row) throw new HttpError(404, 'friends.requestGone');
    await conn.query("UPDATE friendships SET status = 'accepted', accepted_at = CURRENT_TIMESTAMP WHERE id = ?", [req.valid.params.id]);
    return row.requester_id;
  });
  notifyFriendAccepted({ accepterId: me, requesterId });
  res.json({ friendship: { status: 'friends', requestId: null } });
});

// Rechazar (quien la recibió) o cancelar (quien la envió).
friendsRouter.delete('/requests/:id', validate(requestIdParam, 'params'), async (req, res) => {
  const me = req.user.id;
  const [result] = await pool.query(
    "DELETE FROM friendships WHERE id = ? AND status = 'pending' AND (requester_id = ? OR addressee_id = ?)",
    [req.valid.params.id, me, me],
  );
  if (result.affectedRows === 0) throw new HttpError(404, 'friends.requestGone');
  res.status(204).end();
});

friendsRouter.delete('/:username', validate(usernameParam, 'params'), async (req, res) => {
  const me = req.user.id;
  const other = await requireUser(req.valid.params.username);
  const [result] = await pool.query(
    "DELETE FROM friendships WHERE user_low = LEAST(?, ?) AND user_high = GREATEST(?, ?) AND status = 'accepted'",
    [me, other.id, me, other.id],
  );
  if (result.affectedRows === 0) throw new HttpError(404, msg('friends.notFriend', { username: other.username }));
  res.status(204).end();
});

// Comparación de gustos: solo entre amigos.
friendsRouter.get('/:username/compare', validate(usernameParam, 'params'), async (req, res) => {
  const me = req.user.id;
  const other = await requireUser(req.valid.params.username);
  if (other.id === me) throw new HttpError(400, 'friends.compareSelf');
  if (!(await areFriends(me, other.id))) throw new HttpError(403, 'friends.compareOnlyFriends');
  const [mine, theirs] = await Promise.all([listEntries(me), listEntries(other.id)]);
  res.json({ friend: { username: other.username, avatarUrl: avatarUrl(other.username, other.avatar_updated_at) }, ...compareLists(mine, theirs) });
});
