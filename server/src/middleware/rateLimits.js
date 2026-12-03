// Límites de peticiones de la API, en memoria (un solo proceso).
import rateLimit from 'express-rate-limit';
import { config } from '../config.js';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const TOO_MANY_ATTEMPTS = 'Demasiados intentos. Espera unos minutos y vuelve a probar.';

// En las pruebas no limitan, salvo que la prueba lo pida: app.set('enableRateLimits', true).
const skip = (req) => config.isTest && !req.app.get('enableRateLimits');

// Para rutas con sesión: cada usuario tiene su cupo. Van después de requireAuth.
const byUser = (req) => `user:${req.user.id}`;

function limiter({ windowMs, limit, error, keyGenerator }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip,
    message: { error },
    ...(keyGenerator && { keyGenerator }), // sin esto, el cupo es por IP
  });
}

export const authLimiter = limiter({ windowMs: 15 * MINUTE, limit: 20, error: TOO_MANY_ATTEMPTS });

// Pide la contraseña: se limita para que no sirva para adivinarla.
export const accountLimiter = limiter({ windowMs: 15 * MINUTE, limit: 10, error: TOO_MANY_ATTEMPTS });

// Cada búsqueda distinta gasta cuota del proveedor del catálogo.
export const catalogLimiter = limiter({
  windowMs: MINUTE,
  limit: 60,
  keyGenerator: byUser,
  error: 'Demasiadas consultas seguidas. Espera un minuto y vuelve a probar.',
});

export const friendRequestLimiter = limiter({
  windowMs: HOUR,
  limit: 30,
  keyGenerator: byUser,
  error: 'Enviaste demasiadas solicitudes. Vuelve a intentarlo más tarde.',
});

export const avatarLimiter = limiter({
  windowMs: HOUR,
  limit: 10,
  keyGenerator: byUser,
  error: 'Subiste demasiadas imágenes. Vuelve a intentarlo más tarde.',
});

// Enlaces compartidos: sin sesión, así que por IP.
export const publicLimiter = limiter({
  windowMs: MINUTE,
  limit: 60,
  error: 'Demasiadas visitas seguidas. Espera un minuto y vuelve a probar.',
});
