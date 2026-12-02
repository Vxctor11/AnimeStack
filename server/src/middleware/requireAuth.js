import { config } from '../config.js';
import { verifySession } from '../services/session.js';
import { HttpError } from '../errors.js';

// Exige una sesión válida y deja el usuario en req.user = { id, username }.
export function requireAuth(req, res, next) {
  const token = req.cookies?.[config.cookieName];
  const user = token ? verifySession(token) : null;
  if (!user) return next(new HttpError(401, 'Necesitas iniciar sesión'));
  req.user = user;
  next();
}
