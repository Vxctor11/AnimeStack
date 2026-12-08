// Cloudflare Pages Function (C-13): proxy de /api hacia el backend de Render.
// El navegador sigue viendo un solo origen (https://animestack.online): la cookie de sesión es
// SameSite=Lax y con dominios distintos Safari la bloquea.
// JS estándar de Workers, sin dependencias. No puede importar nada de server/src: los textos de
// error están copiados aquí.

const DEFAULT_API_ORIGIN = 'https://animestack-api.onrender.com';

// Cabeceras que no se reenvían: host (lo pone fetch) y las hop-by-hop. content-length lo recalcula
// fetch con el cuerpo ya leído. forwarded se quita para que Express no vea una IP que puso el navegador.
const DROPPED_REQUEST_HEADERS = new Set([
  'host',
  'connection',
  'keep-alive',
  'transfer-encoding',
  'upgrade',
  'te',
  'trailer',
  'content-length',
  'forwarded',
  // Las firma solo este proxy (C-14): las del navegador se descartan siempre.
  'x-animestack-client-ip',
  'x-animestack-proxy-secret',
]);

const UNAVAILABLE = {
  es: 'El servidor no responde ahora mismo. Prueba de nuevo en un momento.',
  en: "The server isn't responding right now. Try again in a moment.",
};

// Igual que server/src/middleware/language.js: sin cabecera o que empiece por es → es; si no → en.
function pickLang(request) {
  const header = request.headers.get('accept-language')?.trim();
  return !header || /^es/i.test(header) ? 'es' : 'en';
}

function jsonError(status, request) {
  const lang = pickLang(request);
  return new Response(JSON.stringify({ error: UNAVAILABLE[lang] }), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Content-Language': lang, 'Cache-Control': 'no-store' },
  });
}

// Solo el origen configurado, nunca otro host: la ruta se asigna al pathname de una URL ya hecha
// (así un "//otro-host/..." no cambia el destino) y debe empezar por /api/.
export function buildTarget(requestUrl, apiOrigin) {
  const incoming = new URL(requestUrl);
  if (!incoming.pathname.startsWith('/api/')) return null;
  const target = new URL(new URL(apiOrigin).origin);
  target.pathname = incoming.pathname;
  target.search = incoming.search;
  return target;
}

export function buildUpstreamHeaders(headers, env = {}) {
  const out = new Headers();
  for (const [name, value] of headers) {
    const lower = name.toLowerCase();
    if (DROPPED_REQUEST_HEADERS.has(lower) || lower.startsWith('proxy-')) continue;
    out.append(name, value);
  }
  // Se reemplaza, no se añade: un X-Forwarded-For del navegador no debe llegar al backend.
  out.delete('x-forwarded-for');
  const clientIp = headers.get('cf-connecting-ip');
  if (clientIp) out.set('x-forwarded-for', clientIp);
  out.set('x-forwarded-proto', 'https');
  // C-14: con PROXY_SECRET, el back toma la IP de esta cabecera para sus límites (la cadena de
  // proxies hasta Render no permite contar saltos con TRUST_PROXY).
  if (env.PROXY_SECRET && clientIp) {
    out.set('x-animestack-client-ip', clientIp);
    out.set('x-animestack-proxy-secret', env.PROXY_SECRET);
  }
  return out;
}

// Versión pura, para probarla con un fetch simulado.
export async function proxyRequest(request, env = {}, fetchImpl = (...args) => fetch(...args)) {
  let target;
  try {
    target = buildTarget(request.url, env.API_ORIGIN || DEFAULT_API_ORIGIN);
  } catch {
    return jsonError(502, request); // API_ORIGIN mal escrito
  }
  if (!target) return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });

  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  let upstream;
  try {
    upstream = await fetchImpl(target.toString(), {
      method: request.method,
      headers: buildUpstreamHeaders(request.headers, env),
      body: hasBody ? await request.arrayBuffer() : undefined,
      redirect: 'manual',
      // Nada de /api se guarda en la caché de Cloudflare.
      cf: { cacheTtl: 0, cacheEverything: false },
    });
  } catch {
    return jsonError(502, request); // sin trazas ni detalles del fallo
  }

  // Status y cabeceras tal cual (varias Set-Cookie incluidas, porque Headers las conserva por separado).
  const response = new Response(upstream.body, upstream);
  if (!response.headers.has('cache-control')) response.headers.set('Cache-Control', 'no-store');
  return response;
}

export function onRequest({ request, env }) {
  return proxyRequest(request, env);
}
