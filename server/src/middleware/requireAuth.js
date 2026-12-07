import { config } from '../config.js';
import { pool } from '../db.js';
import { clearSessionCookie, verifySession } from '../services/session.js';
import { HttpError } from '../errors.js';

const LOGIN_REQUIRED = 'auth.loginRequired';

// Lee la cookie de sesión y la comprueba igual en requireAuth y optionalAuth: firma, caducidad y
// token_version contra la base. Devuelve { id } si vale; si no, { id: null, userGone } (userGone: el
// token era bueno pero el usuario ya no existe). No toca la respuesta.
export async function resolveSession(req) {
  const token = req.cookies?.[config.cookieName];
  const session = token ? verifySession(token) : null;
  if (!session) return { id: null, userGone: false };

  const [[user]] = await pool.query('SELECT token_version FROM users WHERE id = ?', [session.id]);
  if (!user) return { id: null, userGone: true };
  // Cambiar el nombre sube la versión (cerrar sesión no).
  if (user.token_version !== session.tokenVersion) return { id: null, userGone: false };
  return { id: session.id, userGone: false };
}

// Exige una sesión válida y vigente y deja el usuario en req.user = { id }.
export async function requireAuth(req, res, next) {
  const { id, userGone } = await resolveSession(req);
  if (userGone) clearSessionCookie(res); // el usuario ya no existe
  // Con una versión vieja no se borra la cookie: una petición que iba en camino podría llevarse
  // por delante la cookie nueva.
  if (id === null) throw new HttpError(401, LOGIN_REQUIRED);

  req.user = { id };
  next();
}
