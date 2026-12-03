import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { pool } from '../db.js';
import { config } from '../config.js';
import { HttpError } from '../errors.js';
import { authLimiter } from '../middleware/rateLimits.js';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { registerSchema, loginSchema } from '../validators/auth.js';
import { setSessionCookie, clearSessionCookie, verifySession } from '../services/session.js';
import { avatarUrl } from '../services/avatar.js';

const BCRYPT_ROUNDS = config.isTest ? 4 : 12;
// Hash de relleno para que el login tarde lo mismo exista o no el email.
const DUMMY_HASH = bcrypt.hashSync('animestack-dummy-password', BCRYPT_ROUNDS);

export const USER_COLUMNS = 'id, username, email, avatar_updated_at, created_at, token_version';
export const publicUser = (u) => ({
  id: u.id,
  username: u.username,
  email: u.email,
  avatarUrl: avatarUrl(u.username, u.avatar_updated_at),
  createdAt: u.created_at,
});

export const authRouter = Router();

authRouter.post('/register', authLimiter, validate(registerSchema), async (req, res) => {
  const { username, email, password } = req.valid.body;

  const [taken] = await pool.query(
    'SELECT username, email FROM users WHERE username = ? OR email = ?',
    [username, email],
  );
  const fields = {};
  for (const row of taken) {
    if (row.username.toLowerCase() === username.toLowerCase()) fields.username = 'Ese nombre de usuario ya está en uso';
    if (row.email.toLowerCase() === email) fields.email = 'Ese email ya está registrado';
  }
  if (Object.keys(fields).length) throw new HttpError(409, 'No se pudo crear la cuenta', fields);

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  let result;
  try {
    [result] = await pool.query(
      'INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)',
      [username, email, passwordHash],
    );
  } catch (err) {
    // Dos registros simultáneos con los mismos datos
    if (err.code === 'ER_DUP_ENTRY') throw new HttpError(409, 'El usuario o el email ya existen');
    throw err;
  }

  const [[user]] = await pool.query(`SELECT ${USER_COLUMNS} FROM users WHERE id = ?`, [result.insertId]);
  setSessionCookie(res, user);
  res.status(201).json({ user: publicUser(user) });
});

authRouter.post('/login', authLimiter, validate(loginSchema), async (req, res) => {
  const { login, password } = req.valid.body;
  // Con "@" es un email; si no, un nombre de usuario (la collation ya ignora mayúsculas).
  const column = login.includes('@') ? 'email' : 'username';
  const [[user]] = await pool.query(
    `SELECT ${USER_COLUMNS}, password_hash FROM users WHERE ${column} = ?`,
    [column === 'email' ? login.toLowerCase() : login],
  );
  const ok = await bcrypt.compare(password, user?.password_hash ?? DUMMY_HASH);
  if (!user || !ok) throw new HttpError(401, 'Usuario, email o contraseña incorrectos');

  setSessionCookie(res, user);
  res.json({ user: publicUser(user) });
});

authRouter.post('/logout', async (req, res) => {
  const token = req.cookies?.[config.cookieName];
  const session = token ? verifySession(token) : null;
  clearSessionCookie(res);
  if (session) {
    // Invalida los tokens emitidos hasta ahora (en todos los dispositivos). Solo desde un
    // token vigente: uno ya revocado no puede cerrar las sesiones nuevas.
    await pool.query('UPDATE users SET token_version = token_version + 1 WHERE id = ? AND token_version = ?', [
      session.id,
      session.tokenVersion,
    ]);
  }
  res.status(204).end();
});

authRouter.get('/me', requireAuth, async (req, res) => {
  const [[user]] = await pool.query(`SELECT ${USER_COLUMNS} FROM users WHERE id = ?`, [req.user.id]);
  if (!user) {
    // El usuario del token ya no existe
    clearSessionCookie(res);
    throw new HttpError(401, 'Necesitas iniciar sesión');
  }
  res.json({ user: publicUser(user) });
});
