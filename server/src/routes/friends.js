// Amigos y solicitudes. Cada operación comprueba que req.user sea parte de la pareja.
import { Router } from 'express';
import { pool } from '../db.js';
import { HttpError } from '../errors.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { validate } from '../middleware/validate.js';
import { areFriends, findPair, requireUser } from '../services/friendships.js';
import { compareLists } from '../services/compatibility.js';
import { avatarUrl } from '../services/avatar.js';
import { listEntries } from './list.js';
import { friendRequestBody, requestIdParam, usernameParam } from '../validators/users.js';

export const friendsRouter = Router();
friendsRouter.use(requireAuth);

async function inTransaction(fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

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
friendsRouter.post('/requests', validate(friendRequestBody), async (req, res) => {
  const me = req.user.id;
  const other = await requireUser(req.valid.body.username);
  if (other.id === me) throw new HttpError(400, 'No puedes enviarte una solicitud a ti mismo');

  try {
    const friendship = await inTransaction(async (conn) => {
      const row = await findPair(conn, me, other.id, { lock: true });
      if (row?.status === 'accepted') throw new HttpError(409, `Ya eres amigo de ${other.username}`);
      if (row && row.requester_id === me) throw new HttpError(409, `Ya le enviaste una solicitud a ${other.username}`);
      if (row) {
        await conn.query("UPDATE friendships SET status = 'accepted', accepted_at = CURRENT_TIMESTAMP WHERE id = ?", [row.id]);
        return { status: 'friends', requestId: null };
      }
      const [inserted] = await conn.query('INSERT INTO friendships (requester_id, addressee_id) VALUES (?, ?)', [me, other.id]);
      return { status: 'pending_sent', requestId: inserted.insertId };
    });
    res.status(friendship.status === 'friends' ? 200 : 201).json({ friendship });
  } catch (err) {
    // Dos solicitudes cruzadas a la vez: la segunda choca con el UNIQUE de la pareja.
    if (err.code === 'ER_DUP_ENTRY') throw new HttpError(409, 'Ya hay una solicitud entre ustedes. Recarga la página.');
    throw err;
  }
});

// Aceptar: solo quien la recibió.
friendsRouter.post('/requests/:id/accept', validate(requestIdParam, 'params'), async (req, res) => {
  const [result] = await pool.query(
    "UPDATE friendships SET status = 'accepted', accepted_at = CURRENT_TIMESTAMP WHERE id = ? AND addressee_id = ? AND status = 'pending'",
    [req.valid.params.id, req.user.id],
  );
  if (result.affectedRows === 0) throw new HttpError(404, 'Esa solicitud no existe o ya no está pendiente');
  res.json({ friendship: { status: 'friends', requestId: null } });
});

// Rechazar (quien la recibió) o cancelar (quien la envió).
friendsRouter.delete('/requests/:id', validate(requestIdParam, 'params'), async (req, res) => {
  const me = req.user.id;
  const [result] = await pool.query(
    "DELETE FROM friendships WHERE id = ? AND status = 'pending' AND (requester_id = ? OR addressee_id = ?)",
    [req.valid.params.id, me, me],
  );
  if (result.affectedRows === 0) throw new HttpError(404, 'Esa solicitud no existe o ya no está pendiente');
  res.status(204).end();
});

friendsRouter.delete('/:username', validate(usernameParam, 'params'), async (req, res) => {
  const me = req.user.id;
  const other = await requireUser(req.valid.params.username);
  const [result] = await pool.query(
    "DELETE FROM friendships WHERE user_low = LEAST(?, ?) AND user_high = GREATEST(?, ?) AND status = 'accepted'",
    [me, other.id, me, other.id],
  );
  if (result.affectedRows === 0) throw new HttpError(404, `No eres amigo de ${other.username}`);
  res.status(204).end();
});

// Comparación de gustos: solo entre amigos.
friendsRouter.get('/:username/compare', validate(usernameParam, 'params'), async (req, res) => {
  const me = req.user.id;
  const other = await requireUser(req.valid.params.username);
  if (other.id === me) throw new HttpError(400, 'No puedes compararte contigo mismo');
  if (!(await areFriends(me, other.id))) throw new HttpError(403, 'Solo puedes comparar tus gustos con tus amigos');
  const [mine, theirs] = await Promise.all([listEntries(me), listEntries(other.id)]);
  res.json({ friend: { username: other.username, avatarUrl: avatarUrl(other.username, other.avatar_updated_at) }, ...compareLists(mine, theirs) });
});
