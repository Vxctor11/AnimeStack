// Cliente HTTP compartido por los proveedores del catálogo:
// cola con límite de velocidad, timeout y reintentos con backoff ante 429/503.
import { HttpError } from '../../errors.js';
import { createRateLimiter } from '../rateLimiter.js';

const MAX_RETRIES = 3;
const MAX_RETRY_AFTER_MS = 10_000;
const REQUEST_TIMEOUT_MS = 10_000;

export const UNAVAILABLE = 'El catálogo de anime no responde ahora mismo. Prueba de nuevo en un momento.';
export const NOT_FOUND = 'No encontramos ese anime';

export function createHttpClient({
  baseUrl,
  headers = {},
  minIntervalMs,
  maxPerWindow,
  windowMs = 60_000,
  // Si devuelve true, no tiene sentido reintentar (p. ej. cuota mensual agotada).
  isQuotaExhausted = () => false,
  fetchImpl = (...args) => fetch(...args),
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  now = Date.now,
}) {
  const acquire = createRateLimiter({ minIntervalMs, maxPerWindow, windowMs, now, sleep });

  return async function request(path) {
    for (let attempt = 0; ; attempt++) {
      await acquire(); // cada intento (incluidos los reintentos) respeta el límite
      let res;
      try {
        res = await fetchImpl(`${baseUrl}${path}`, {
          headers: { Accept: 'application/json', ...headers },
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
      } catch {
        throw new HttpError(502, UNAVAILABLE);
      }

      if (res.ok) {
        try {
          return await res.json();
        } catch {
          throw new HttpError(502, UNAVAILABLE); // el proveedor respondió algo que no es JSON
        }
      }

      if (isQuotaExhausted(res)) {
        throw new HttpError(503, 'Se agotó la cuota mensual del catálogo de anime. Vuelve a intentarlo más adelante.');
      }
      if ((res.status === 429 || res.status === 503) && attempt < MAX_RETRIES) {
        const retryAfter = Number(res.headers?.get?.('retry-after'));
        const waitMs = retryAfter > 0 ? Math.min(retryAfter * 1000, MAX_RETRY_AFTER_MS) : 1000 * 2 ** attempt;
        await sleep(waitMs); // 1 s, 2 s, 4 s
        continue;
      }
      if (res.status === 404) throw new HttpError(404, NOT_FOUND);
      if (res.status === 400) throw new HttpError(400, 'La búsqueda no es válida');
      throw new HttpError(502, UNAVAILABLE);
    }
  };
}

// Utilidades de normalización comunes

// Solo enlaces http(s): evita "javascript:" y similares en el href.
export function safeUrl(value) {
  try {
    const url = new URL(String(value).trim());
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null;
  } catch {
    return null;
  }
}

export function youtubeIdFromUrl(url) {
  const match = /(?:embed\/|v=|youtu\.be\/)([\w-]{11})/.exec(url || '');
  return match ? match[1] : null;
}

export function dedupeById(items) {
  const seen = new Set();
  return items.filter((item) => {
    if (seen.has(item.malId)) return false;
    seen.add(item.malId);
    return true;
  });
}
