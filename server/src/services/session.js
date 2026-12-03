import jwt from 'jsonwebtoken';
import { config } from '../config.js';

export function signSession(user) {
  return jwt.sign({ sub: String(user.id), tv: user.token_version ?? 0 }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
    algorithm: 'HS256',
  });
}

// Devuelve { id, tokenVersion } o null si el token no es válido o expiró. Solo comprueba
// la firma: si sigue vigente lo decide requireAuth. Los tokens antiguos (con "username"
// y sin "tv") cuentan como versión 0.
export function verifySession(token) {
  try {
    const payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
    const id = Number(payload.sub);
    if (!Number.isInteger(id) || id <= 0) return null;
    return { id, tokenVersion: payload.tv ?? 0 };
  } catch {
    return null;
  }
}

const sessionCookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: config.isProduction,
  path: '/',
};

export function setSessionCookie(res, user) {
  res.cookie(config.cookieName, signSession(user), {
    ...sessionCookieOptions,
    maxAge: config.sessionMaxAgeMs,
  });
}

export function clearSessionCookie(res) {
  res.clearCookie(config.cookieName, sessionCookieOptions);
}
