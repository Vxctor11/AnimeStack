// Límites de peticiones de la API, en memoria (un solo proceso).
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { config } from '../config.js';
import { translate } from '../i18n/index.js';

// IP del visitante para los cupos (C-14): la que firma el Worker, o req.ip. Ver middleware/clientIp.js.
const byIp = (req) => ipKeyGenerator(req.clientIp ?? req.ip);

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

// En las pruebas no limitan, salvo que la prueba lo pida: app.set('enableRateLimits', true).
const skip = (req) => config.isTest && !req.app.get('enableRateLimits');

// Para rutas con sesión: cada usuario tiene su cupo. Van después de requireAuth.
const byUser = (req) => `user:${req.user.id}`;

// `error` es la clave del mensaje: se traduce en cada petición.
function limiter({ windowMs, limit, error, keyGenerator }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip,
    message: (req) => ({ error: translate(req.lang, error) }),
    keyGenerator: keyGenerator ?? byIp, // sin otra clave, el cupo es por IP
  });
}

export const authLimiter = limiter({ windowMs: 15 * MINUTE, limit: 20, error: 'limit.attempts' });

// Recuperar la contraseña: por IP, y además por email para que nadie llene de correos una
// bandeja ajena. El de email va después de validate() (usa el email ya normalizado) y cuenta
// igual exista o no la cuenta.
export const forgotIpLimiter = limiter({ windowMs: 15 * MINUTE, limit: 10, error: 'limit.reset' });
export const forgotEmailLimiter = limiter({
  windowMs: 15 * MINUTE,
  limit: 3,
  keyGenerator: (req) => `email:${req.valid.body.email}`,
  error: 'limit.reset',
});
export const resetLimiter = limiter({ windowMs: 15 * MINUTE, limit: 10, error: 'limit.reset' });

// Pide la contraseña: se limita para que no sirva para adivinarla.
export const accountLimiter = limiter({ windowMs: 15 * MINUTE, limit: 10, error: 'limit.attempts' });

// Cada búsqueda distinta gasta cuota del proveedor del catálogo.
export const catalogLimiter = limiter({
  windowMs: MINUTE,
  limit: 60,
  keyGenerator: byUser,
  error: 'limit.catalog',
});

// Visitantes (sin sesión) en las rutas abiertas del catálogo y las noticias: un solo cupo por IP,
// compartido entre todas ellas, con una clave distinta de la de los usuarios.
const visitorLimiter = limiter({
  windowMs: HOUR,
  limit: 60,
  keyGenerator: (req) => `ip:${byIp(req)}`,
  error: 'limit.catalog',
});

// Rutas abiertas del catálogo: con sesión, el cupo del usuario; sin ella, el de la IP.
// Van después de optionalAuth.
export const openCatalogLimiter = (req, res, next) =>
  (req.user ? catalogLimiter : visitorLimiter)(req, res, next);

// Noticias: con sesión no hay límite (como hasta ahora); el visitante usa el cupo de su IP.
export const visitorOnlyLimiter = (req, res, next) => (req.user ? next() : visitorLimiter(req, res, next));

export const friendRequestLimiter = limiter({
  windowMs: HOUR,
  limit: 30,
  keyGenerator: byUser,
  error: 'limit.friendRequests',
});

export const avatarLimiter = limiter({
  windowMs: HOUR,
  limit: 10,
  keyGenerator: byUser,
  error: 'limit.avatar',
});

// Enlaces compartidos: sin sesión, así que por IP.
export const publicLimiter = limiter({
  windowMs: MINUTE,
  limit: 60,
  error: 'limit.public',
});
