// Cliente HTTP compartido por los proveedores del catálogo:
// cola con límite de velocidad, timeout y reintentos con backoff ante 429/503.
import { HttpError } from '../../errors.js';
import { es } from '../../i18n/es.js';
import { createRateLimiter } from '../rateLimiter.js';

const MAX_RETRIES = 3;
const MAX_RETRY_AFTER_MS = 10_000;
const REQUEST_TIMEOUT_MS = 10_000;

// Texto en español de dos errores del catálogo (para comparar err.message).
export const UNAVAILABLE = es['catalog.unavailable'];
export const NOT_FOUND = es['catalog.notFound'];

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

  // Por defecto un GET. Con { method, body } (p. ej. POST con JSON para GraphQL) el cuerpo se manda
  // serializado; sin ellos la petición es idéntica a la de siempre.
  return async function request(path, { method, body } = {}) {
    for (let attempt = 0; ; attempt++) {
      await acquire(); // cada intento (incluidos los reintentos) respeta el límite
      let res;
      try {
        res = await fetchImpl(`${baseUrl}${path}`, {
          ...(method && { method }),
          headers: { Accept: 'application/json', ...(body !== undefined && { 'Content-Type': 'application/json' }), ...headers },
          ...(body !== undefined && { body: JSON.stringify(body) }),
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
      } catch {
        throw new HttpError(502, 'catalog.unavailable');
      }

      if (res.ok) {
        try {
          return await res.json();
        } catch {
          throw new HttpError(502, 'catalog.unavailable'); // el proveedor respondió algo que no es JSON
        }
      }

      if (isQuotaExhausted(res)) {
        throw new HttpError(503, 'catalog.quota');
      }
      if ((res.status === 429 || res.status === 503) && attempt < MAX_RETRIES) {
        const retryAfter = Number(res.headers?.get?.('retry-after'));
        const waitMs = retryAfter > 0 ? Math.min(retryAfter * 1000, MAX_RETRY_AFTER_MS) : 1000 * 2 ** attempt;
        await sleep(waitMs); // 1 s, 2 s, 4 s
        continue;
      }
      if (res.status === 404) throw new HttpError(404, 'catalog.notFound');
      if (res.status === 400) throw new HttpError(400, 'catalog.badSearch');
      throw new HttpError(502, 'catalog.unavailable');
    }
  };
}

// Utilidades de normalización comunes

// Estado de emisión (C-6: 'airing' | 'finished' | 'upcoming' | null) según la tabla de cada
// proveedor. Un estado desconocido o ausente es null.
export const airingStatusFrom = (table, status) => (Object.hasOwn(table, status) ? table[status] : null);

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

// «Dónde verlo» (C-17): [{ site, url, color }] a partir de enlaces { site, url, color }. Solo https, sin
// repetir el sitio (se queda el primero), como mucho 10, `site` de 1 a 60 caracteres y `color` solo
// si es #rrggbb (si no, null). Lo que no sirve se descarta.
const MAX_STREAMING = 10;
const MAX_SITE_LENGTH = 60;
const HEX_COLOR = /^#[0-9a-f]{6}$/i;

export function streamingLinks(links) {
  const out = [];
  const seen = new Set();
  for (const link of Array.isArray(links) ? links : []) {
    const site = typeof link?.site === 'string' ? link.site.trim().slice(0, MAX_SITE_LENGTH).trim() : '';
    const url = safeUrl(link?.url);
    if (!site || !url || !url.startsWith('https:') || seen.has(site.toLowerCase())) continue;
    seen.add(site.toLowerCase());
    out.push({ site, url, color: typeof link.color === 'string' && HEX_COLOR.test(link.color) ? link.color : null });
    if (out.length === MAX_STREAMING) break;
  }
  return out;
}

// externalLinks de AniList: solo los de tipo STREAMING y que no estén desactivados.
export const streamingFromExternalLinks = (links) =>
  streamingLinks((Array.isArray(links) ? links : []).filter((l) => l?.type === 'STREAMING' && l.isDisabled !== true));
