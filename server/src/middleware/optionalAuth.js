import { resolveSession } from './requireAuth.js';

// Para rutas abiertas: con una sesión válida (firma, caducidad y token_version, como requireAuth)
// deja req.user = { id }; sin cookie, o con una inválida, caducada o revocada, sigue como visitante
// (req.user sin definir). Nunca responde 401 ni toca la cookie.
export async function optionalAuth(req, res, next) {
  const { id } = await resolveSession(req);
  if (id !== null) req.user = { id };
  next();
}
