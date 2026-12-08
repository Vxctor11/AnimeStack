import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { pool } from '../db.js';
import { config } from '../config.js';
import { HttpError } from '../errors.js';
import { authLimiter, forgotEmailLimiter, forgotIpLimiter, resetLimiter } from '../middleware/rateLimits.js';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { registerSchema, loginSchema, forgotPasswordSchema, resetPasswordSchema } from '../validators/auth.js';
import { requestPasswordReset, resetPassword, runInBackground } from '../services/passwordReset.js';
import { setSessionCookie, clearSessionCookie } from '../services/session.js';
import { avatarUrl } from '../services/avatar.js';

const BCRYPT_ROUNDS = config.isTest ? 4 : 12;
// Hash de relleno para que el login tarde lo mismo exista o no el email.
const DUMMY_HASH = bcrypt.hashSync('animestack-dummy-password', BCRYPT_ROUNDS);

export const USER_COLUMNS = 'id, username, email, avatar_updated_at, created_at, token_version, lang, email_notifications';
export const publicUser = (u) => ({
  id: u.id,
  username: u.username,
  email: u.email,
  avatarUrl: avatarUrl(u.username, u.avatar_updated_at),
  createdAt: u.created_at,
  lang: u.lang === 'en' ? 'en' : 'es',
  emailNotifications: Boolean(u.email_notifications),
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
    if (row.username.toLowerCase() === username.toLowerCase()) fields.username = 'auth.usernameTaken';
    if (row.email.toLowerCase() === email) fields.email = 'auth.emailTaken';
  }
  if (Object.keys(fields).length) throw new HttpError(409, 'auth.registerFailed', fields);

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  let result;
  try {
    [result] = await pool.query(
      'INSERT INTO users (username, email, password_hash, lang) VALUES (?, ?, ?, ?)',
      [username, email, passwordHash, req.lang],
    );
  } catch (err) {
    // Dos registros simultáneos con los mismos datos
    if (err.code === 'ER_DUP_ENTRY') throw new HttpError(409, 'auth.duplicate');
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
  if (!user || !ok) throw new HttpError(401, 'auth.badCredentials');

  // El idioma del dispositivo con el que se entra pasa a ser el de los correos (gana el último).
  if (user.lang !== req.lang) {
    await pool.query('UPDATE users SET lang = ? WHERE id = ?', [req.lang, user.id]);
    user.lang = req.lang;
  }

  setSessionCookie(res, user);
  res.json({ user: publicUser(user) });
});

// Pedir el enlace para recuperar la contraseña. Siempre 204 si el email es válido, exista o no
// la cuenta. El trabajo (buscar la cuenta, guardar el token, enviar el correo) corre después de
// responder, para que la respuesta tarde igual en los dos casos.
authRouter.post('/forgot-password', forgotIpLimiter, validate(forgotPasswordSchema), forgotEmailLimiter, (req, res) => {
  runInBackground(requestPasswordReset({ email: req.valid.body.email, lang: req.lang }));
  res.status(204).end();
});

// Poner la contraseña nueva con el token del correo. No inicia sesión: va al login.
authRouter.post('/reset-password', resetLimiter, validate(resetPasswordSchema), async (req, res) => {
  const { token, password } = req.valid.body;
  // Se calcula siempre, sirva o no el token, para que la respuesta tarde parecido.
  await resetPassword({ token, passwordHash: await bcrypt.hash(password, BCRYPT_ROUNDS) });
  res.status(204).end();
});

// Solo cierra la sesión de este dispositivo: no sube token_version, así que las demás siguen.
authRouter.post('/logout', (req, res) => {
  clearSessionCookie(res);
  res.status(204).end();
});

authRouter.get('/me', requireAuth, async (req, res) => {
  const [[user]] = await pool.query(`SELECT ${USER_COLUMNS} FROM users WHERE id = ?`, [req.user.id]);
  if (!user) {
    // El usuario del token ya no existe
    clearSessionCookie(res);
    throw new HttpError(401, 'auth.loginRequired');
  }
  res.json({ user: publicUser(user) });
});
