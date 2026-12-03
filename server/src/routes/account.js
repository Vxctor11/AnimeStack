// Mi cuenta: cambiar el nombre de usuario (con contraseña) y el avatar.
// Todo usa solo req.user.id.
import { Router } from 'express';
import express from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { pool } from '../db.js';
import { config } from '../config.js';
import { HttpError } from '../errors.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { validate } from '../middleware/validate.js';
import { setSessionCookie } from '../services/session.js';
import { AVATAR_MAX_BYTES, AVATAR_TYPES, detectImageType } from '../services/avatar.js';
import { publicUser, USER_COLUMNS } from './auth.js';
import { changeUsernameSchema } from '../validators/auth.js';

// Pide la contraseña: se limita igual que el login para que no sirva para adivinarla.
const accountLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skip: () => config.isTest,
  message: { error: 'Demasiados intentos. Espera unos minutos y vuelve a probar.' },
});

async function loadUser(id) {
  const [[user]] = await pool.query(`SELECT ${USER_COLUMNS} FROM users WHERE id = ?`, [id]);
  if (!user) throw new HttpError(401, 'Necesitas iniciar sesión');
  return user;
}

export const accountRouter = Router();
accountRouter.use(requireAuth);

accountRouter.patch('/account/username', accountLimiter, validate(changeUsernameSchema), async (req, res) => {
  const { username, password } = req.valid.body;
  const [[row]] = await pool.query('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
  if (!row) throw new HttpError(401, 'Necesitas iniciar sesión');
  if (!(await bcrypt.compare(password, row.password_hash))) {
    throw new HttpError(400, 'Revisa los datos enviados', { password: 'La contraseña no es correcta' });
  }

  const [[taken]] = await pool.query('SELECT id FROM users WHERE username = ? AND id <> ?', [username, req.user.id]);
  if (taken) throw new HttpError(409, 'Revisa los datos enviados', { username: 'Ese nombre de usuario ya está en uso' });

  try {
    await pool.query('UPDATE users SET username = ? WHERE id = ?', [username, req.user.id]);
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') throw new HttpError(409, 'Revisa los datos enviados', { username: 'Ese nombre de usuario ya está en uso' });
    throw err;
  }
  const user = await loadUser(req.user.id);
  // El token lleva el nombre: se emite uno nuevo.
  setSessionCookie(res, user);
  res.json({ user: publicUser(user) });
});

// El cuerpo es la imagen tal cual (Content-Type image/*), no JSON.
accountRouter.put(
  '/avatar',
  express.raw({ type: AVATAR_TYPES, limit: AVATAR_MAX_BYTES }),
  async (req, res) => {
    // Sin cuerpo es un 400; un cuerpo que no es una imagen admitida, un 415.
    const empty = Buffer.isBuffer(req.body)
      ? req.body.length === 0
      : !req.headers['transfer-encoding'] && !Number(req.headers['content-length']);
    if (empty) throw new HttpError(400, 'No llegó ninguna imagen');
    if (!Buffer.isBuffer(req.body)) throw new HttpError(415, 'Sube una imagen JPG, PNG o WebP');
    const type = detectImageType(req.body);
    if (!type) throw new HttpError(415, 'El archivo no es una imagen JPG, PNG o WebP válida');
    await pool.query('UPDATE users SET avatar = ?, avatar_type = ?, avatar_updated_at = CURRENT_TIMESTAMP WHERE id = ?', [
      req.body,
      type,
      req.user.id,
    ]);
    res.json({ user: publicUser(await loadUser(req.user.id)) });
  },
);

accountRouter.delete('/avatar', async (req, res) => {
  await pool.query('UPDATE users SET avatar = NULL, avatar_type = NULL, avatar_updated_at = NULL WHERE id = ?', [req.user.id]);
  res.json({ user: publicUser(await loadUser(req.user.id)) });
});
