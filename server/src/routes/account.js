// Mi cuenta: cambiar el nombre de usuario (con contraseña) y el avatar.
// Todo usa solo req.user.id.
import { Router } from 'express';
import express from 'express';
import bcrypt from 'bcryptjs';
import { pool } from '../db.js';
import { HttpError } from '../errors.js';
import { accountLimiter, avatarLimiter } from '../middleware/rateLimits.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { validate } from '../middleware/validate.js';
import { setSessionCookie } from '../services/session.js';
import { AVATAR_MAX_BYTES, AVATAR_TYPES, detectImageType } from '../services/avatar.js';
import { publicUser, USER_COLUMNS } from './auth.js';
import { changeUsernameSchema, preferencesSchema } from '../validators/auth.js';

async function loadUser(id) {
  const [[user]] = await pool.query(`SELECT ${USER_COLUMNS} FROM users WHERE id = ?`, [id]);
  if (!user) throw new HttpError(401, 'auth.loginRequired');
  return user;
}

export const accountRouter = Router();
accountRouter.use(requireAuth);

accountRouter.patch('/account/username', accountLimiter, validate(changeUsernameSchema), async (req, res) => {
  const { username, password } = req.valid.body;
  const [[row]] = await pool.query('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
  if (!row) throw new HttpError(401, 'auth.loginRequired');
  if (!(await bcrypt.compare(password, row.password_hash))) {
    throw new HttpError(400, 'common.checkData', { password: 'auth.wrongPassword' });
  }

  const [[taken]] = await pool.query('SELECT id FROM users WHERE username = ? AND id <> ?', [username, req.user.id]);
  if (taken) throw new HttpError(409, 'common.checkData', { username: 'auth.usernameTaken' });

  try {
    await pool.query('UPDATE users SET username = ?, token_version = token_version + 1 WHERE id = ?', [username, req.user.id]);
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') throw new HttpError(409, 'common.checkData', { username: 'auth.usernameTaken' });
    throw err;
  }
  const user = await loadUser(req.user.id);
  // Las demás sesiones quedan invalidadas; esta recibe un token con la versión nueva.
  setSessionCookie(res, user);
  res.json({ user: publicUser(user) });
});

// El cuerpo es la imagen tal cual (Content-Type image/*), no JSON.
accountRouter.put(
  '/avatar',
  avatarLimiter,
  express.raw({ type: AVATAR_TYPES, limit: AVATAR_MAX_BYTES }),
  async (req, res) => {
    // Sin cuerpo es un 400; un cuerpo que no es una imagen admitida, un 415.
    const empty = Buffer.isBuffer(req.body)
      ? req.body.length === 0
      : !req.headers['transfer-encoding'] && !Number(req.headers['content-length']);
    if (empty) throw new HttpError(400, 'avatar.empty');
    if (!Buffer.isBuffer(req.body)) throw new HttpError(415, 'avatar.type');
    const type = detectImageType(req.body);
    if (!type) throw new HttpError(415, 'avatar.invalid');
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

// Preferencias (C-12): idioma de los correos y avisos de amistad (/api/me/account/preferences).
accountRouter.patch('/account/preferences', accountLimiter, validate(preferencesSchema), async (req, res) => {
  const { lang, emailNotifications } = req.valid.body;
  const sets = [];
  const values = [];
  if (lang !== undefined) {
    sets.push('lang = ?');
    values.push(lang);
  }
  if (emailNotifications !== undefined) {
    sets.push('email_notifications = ?');
    values.push(emailNotifications ? 1 : 0);
  }
  await pool.query(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`, [...values, req.user.id]);
  res.json({ user: publicUser(await loadUser(req.user.id)) });
});
