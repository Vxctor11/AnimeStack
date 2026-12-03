// Mis enlaces públicos. Todas las consultas filtran por req.user.id.
import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import { pool, withTransaction } from '../db.js';
import { HttpError } from '../errors.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { validate } from '../middleware/validate.js';
import { SHARE_ID_RE, shareLinkBody } from '../validators/export.js';

const MAX_ACTIVE_LINKS = 10;
const COLUMNS = 'id, token, status_filter, created_at, revoked_at';
const NOT_FOUND = 'Ese enlace no existe o ya estaba revocado';

const toShareLink = (row) => ({
  id: row.id,
  token: row.token,
  url: `/compartida/${row.token}`,
  statusFilter: row.status_filter,
  createdAt: row.created_at,
  revokedAt: row.revoked_at,
});

export const shareLinksRouter = Router();
shareLinksRouter.use(requireAuth);

shareLinksRouter.get('/', async (req, res) => {
  const [rows] = await pool.query(`SELECT ${COLUMNS} FROM share_links WHERE user_id = ? ORDER BY created_at DESC, id DESC`, [req.user.id]);
  res.json({ items: rows.map(toShareLink) });
});

shareLinksRouter.post('/', validate(shareLinkBody), async (req, res) => {
  const me = req.user.id;
  const link = await withTransaction(async (conn) => {
    // Bloquear al usuario pone en fila dos creaciones simultáneas: no se pasa del máximo.
    const [[user]] = await conn.query('SELECT id FROM users WHERE id = ? FOR UPDATE', [me]);
    if (!user) throw new HttpError(401, 'Necesitas iniciar sesión');
    // También con lock: en TiDB una lectura normal usaría el snapshot del inicio de la transacción
    // y no contaría los enlaces creados mientras esperaba el bloqueo del usuario.
    const [active] = await conn.query('SELECT id FROM share_links WHERE user_id = ? AND revoked_at IS NULL FOR UPDATE', [me]);
    if (active.length >= MAX_ACTIVE_LINKS) {
      throw new HttpError(409, `Ya tienes ${MAX_ACTIVE_LINKS} enlaces activos. Revoca alguno para crear otro.`);
    }
    const [inserted] = await conn.query('INSERT INTO share_links (user_id, token, status_filter) VALUES (?, ?, ?)', [
      me,
      randomBytes(32).toString('base64url'),
      req.valid.body.status,
    ]);
    const [[row]] = await conn.query(`SELECT ${COLUMNS} FROM share_links WHERE id = ?`, [inserted.insertId]);
    return toShareLink(row);
  });
  res.status(201).json({ link });
});

// Revocar: la fila se conserva con la fecha.
shareLinksRouter.delete('/:id', async (req, res) => {
  const { id } = req.params;
  if (!SHARE_ID_RE.test(id)) throw new HttpError(404, NOT_FOUND);
  const [result] = await pool.query(
    'UPDATE share_links SET revoked_at = CURRENT_TIMESTAMP WHERE id = ? AND user_id = ? AND revoked_at IS NULL',
    [Number(id), req.user.id],
  );
  if (result.affectedRows === 0) throw new HttpError(404, NOT_FOUND);
  res.status(204).end();
});
