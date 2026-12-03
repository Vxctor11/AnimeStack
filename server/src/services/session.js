import jwt from 'jsonwebtoken';
import { config } from '../config.js';

export function signSession(user) {
  return jwt.sign({ sub: String(user.id) }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
    algorithm: 'HS256',
  });
}

// Devuelve { id } o null si el token no es válido o expiró. Los tokens antiguos que
// además traen "username" siguen valiendo: ese dato se ignora.
export function verifySession(token) {
  try {
    const payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
    const id = Number(payload.sub);
    if (!Number.isInteger(id) || id <= 0) return null;
    return { id };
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
