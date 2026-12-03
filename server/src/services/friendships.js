// Consultas de amistad compartidas por /api/users y /api/friends.
// Una fila por pareja (UNIQUE sobre user_low/user_high): pending → accepted.
// Rechazar, cancelar o eliminar una amistad = borrar la fila.
import { pool } from '../db.js';
import { HttpError } from '../errors.js';

export async function requireUser(username) {
  const [[user]] = await pool.query('SELECT id, username, avatar_updated_at, created_at FROM users WHERE username = ?', [username]);
  if (!user) throw new HttpError(404, 'No existe ese usuario');
  return user;
}

export async function findPair(conn, a, b, { lock = false } = {}) {
  const [[row]] = await conn.query(
    `SELECT id, requester_id, addressee_id, status FROM friendships
     WHERE user_low = LEAST(?, ?) AND user_high = GREATEST(?, ?)${lock ? ' FOR UPDATE' : ''}`,
    [a, b, a, b],
  );
  return row ?? null;
}

// Relación de "me" con "other", vista desde "me".
export function relationFromRow(meId, otherId, row) {
  if (meId === otherId) return { status: 'self', requestId: null };
  if (!row) return { status: 'none', requestId: null };
  if (row.status === 'accepted') return { status: 'friends', requestId: null };
  return { status: row.requester_id === meId ? 'pending_sent' : 'pending_received', requestId: row.id };
}

export async function relation(meId, otherId) {
  if (meId === otherId) return relationFromRow(meId, otherId, null);
  return relationFromRow(meId, otherId, await findPair(pool, meId, otherId));
}

export async function areFriends(a, b) {
  const row = await findPair(pool, a, b);
  return row?.status === 'accepted';
}
