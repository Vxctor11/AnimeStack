import { config } from '../config.js';
import { pool } from '../db.js';
import { clearSessionCookie, verifySession } from '../services/session.js';
import { HttpError } from '../errors.js';

const LOGIN_REQUIRED = 'Necesitas iniciar sesión';

// Exige una sesión válida y vigente y deja el usuario en req.user = { id }.
export async function requireAuth(req, res, next) {
  const token = req.cookies?.[config.cookieName];
  const session = token ? verifySession(token) : null;
  if (!session) throw new HttpError(401, LOGIN_REQUIRED);

  const [[user]] = await pool.query('SELECT token_version FROM users WHERE id = ?', [session.id]);
  if (!user) clearSessionCookie(res); // el usuario ya no existe
  // Cambiar el nombre sube la versión (cerrar sesión no). Aquí no se borra la cookie: una
  // petición que iba en camino podría llevarse por delante la cookie nueva.
  if (!user || user.token_version !== session.tokenVersion) throw new HttpError(401, LOGIN_REQUIRED);

  req.user = { id: session.id };
  next();
}
