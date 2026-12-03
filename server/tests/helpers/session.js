import { signSession } from '../../src/services/session.js';
import { config } from '../../src/config.js';

// Cookie de sesión válida sin pasar por la base de datos (requireAuth solo verifica el JWT).
export function sessionCookie(user = { id: 1, username: 'otaku' }) {
  return `${config.cookieName}=${signSession(user)}`;
}
