// @vitest-environment node
// QA-30 (parte 1): pruebas unitarias de la función de Cloudflare Pages que reenvía /api a Render
// (contrato C-13, PLAN-R14). Sin red: fetch se simula y se revisa lo que la función le pide.
import { describe, it, expect, vi } from 'vitest'
import { proxyRequest, buildTarget, buildUpstreamHeaders, onRequest } from '../functions/api/[[path]].js'

const SITE = 'https://animestack.online'
const DEFAULT_ORIGIN = 'https://animestack-api.onrender.com'

// fetch simulado: responde `reply` (un Response) o lanza `fail`. Guarda cada llamada.
function fakeFetch(reply) {
  return vi.fn(async () => {
    if (reply instanceof Error) throw reply
    return reply
  })
}
const ok = (body = '{"ok":true}', init = {}) => new Response(body, { status: 200, headers: { 'content-type': 'application/json' }, ...init })
const decoder = new TextDecoder()

// Llamada registrada: [url, init] del primer argumento de fetch.
const firstCall = (f) => f.mock.calls[0]

describe('destino: solo API_ORIGIN, con el mismo pathname y query', () => {
  it('reenvía al origen por defecto con la misma ruta y la misma query', async () => {
    const f = fakeFetch(ok())
    await proxyRequest(new Request(`${SITE}/api/anime/search?q=bebop&page=2`), {}, f)
    expect(firstCall(f)[0]).toBe(`${DEFAULT_ORIGIN}/api/anime/search?q=bebop&page=2`)
  })

  it('env.API_ORIGIN cambia el origen', async () => {
    const f = fakeFetch(ok())
    await proxyRequest(new Request(`${SITE}/api/me/list`), { API_ORIGIN: 'https://api.example.test' }, f)
    expect(firstCall(f)[0]).toBe('https://api.example.test/api/me/list')
  })

  it('una ruta en API_ORIGIN se ignora: solo cuenta el origen', async () => {
    const f = fakeFetch(ok())
    await proxyRequest(new Request(`${SITE}/api/auth/me`), { API_ORIGIN: 'https://api.example.test/otra/ruta?x=1' }, f)
    expect(firstCall(f)[0]).toBe('https://api.example.test/api/auth/me')
  })

  it('sin env ni API_ORIGIN usa el de Render por defecto', async () => {
    const f = fakeFetch(ok())
    await proxyRequest(new Request(`${SITE}/api/health`), undefined, f)
    expect(firstCall(f)[0]).toBe(`${DEFAULT_ORIGIN}/api/health`)
  })

  it('buildTarget: mismo pathname y search, origen del configurado', () => {
    expect(buildTarget(`${SITE}/api/x/y?a=1#frag`, 'https://api.example.test/ruta').toString()).toBe('https://api.example.test/api/x/y?a=1')
  })
})

describe('sin proxy abierto', () => {
  it.each([
    ['/api', '/api'],
    ['/no-api/x', '/no-api/x'],
    ['/apiario/x', '/apiario/x'],
    ['//otro-host/api/x', '//otro-host/api/x'],
    ['/api/../x', '/api/../x'],
  ])('%s no se reenvía (404) y fetch no se llama', async (_, path) => {
    const f = fakeFetch(ok())
    const res = await proxyRequest(new Request(`${SITE}${path}`), {}, f)
    expect(res.status).toBe(404)
    expect(f).not.toHaveBeenCalled()
  })

  it('buildTarget devuelve null para lo que no empieza por /api/', () => {
    expect(buildTarget(`${SITE}/no-api/x`, DEFAULT_ORIGIN)).toBeNull()
    expect(buildTarget(`${SITE}//otro-host/api/x`, DEFAULT_ORIGIN)).toBeNull()
  })

  it('nunca cambia de host, aunque la ruta lo intente', async () => {
    const f = fakeFetch(ok())
    await proxyRequest(new Request(`${SITE}/api//evil.example/x`), {}, f)
    const target = new URL(firstCall(f)[0])
    expect(target.origin).toBe(DEFAULT_ORIGIN)
  })
})

describe('método y cuerpo', () => {
  it('POST con JSON: método, cuerpo y content-type llegan igual', async () => {
    const f = fakeFetch(ok())
    const payload = JSON.stringify({ username: 'ana', password: 'contraseña123' })
    await proxyRequest(
      new Request(`${SITE}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: payload }),
      {},
      f,
    )
    const init = firstCall(f)[1]
    expect(init.method).toBe('POST')
    expect(init.body).toBeInstanceOf(ArrayBuffer)
    expect(decoder.decode(init.body)).toBe(payload)
    expect(init.headers.get('content-type')).toBe('application/json')
  })

  it.each(['PUT', 'PATCH', 'DELETE'])('%s reenvía el cuerpo tal cual', async (method) => {
    const f = fakeFetch(ok())
    await proxyRequest(new Request(`${SITE}/api/me/list/1`, { method, headers: { 'content-type': 'application/json' }, body: '{"status":"watched"}' }), {}, f)
    expect(firstCall(f)[1].method).toBe(method)
    expect(decoder.decode(firstCall(f)[1].body)).toBe('{"status":"watched"}')
  })

  it('GET va sin cuerpo', async () => {
    const f = fakeFetch(ok())
    await proxyRequest(new Request(`${SITE}/api/anime/1`), {}, f)
    expect(firstCall(f)[1].method).toBe('GET')
    expect(firstCall(f)[1].body).toBeUndefined()
  })

  it('HEAD va sin cuerpo', async () => {
    const f = fakeFetch(new Response(null, { status: 200 }))
    await proxyRequest(new Request(`${SITE}/api/anime/1`, { method: 'HEAD' }), {}, f)
    expect(firstCall(f)[1].method).toBe('HEAD')
    expect(firstCall(f)[1].body).toBeUndefined()
  })

  it('redirect: manual y un 302 de arriba se devuelve tal cual, sin seguirlo', async () => {
    const f = fakeFetch(new Response(null, { status: 302, headers: { location: 'https://elsewhere.example/login' } }))
    const res = await proxyRequest(new Request(`${SITE}/api/auth/me`), {}, f)
    expect(firstCall(f)[1].redirect).toBe('manual')
    expect(f).toHaveBeenCalledTimes(1)
    expect(res.status).toBe(302)
    expect(res.headers.get('location')).toBe('https://elsewhere.example/login')
  })
})

describe('cabeceras de la petición', () => {
  it('copia cookie, content-type y accept-language', () => {
    const h = buildUpstreamHeaders(
      new Headers({ cookie: 'animestack_session=abc', 'content-type': 'application/json', 'accept-language': 'en-US,en;q=0.9' }),
    )
    expect(h.get('cookie')).toBe('animestack_session=abc')
    expect(h.get('content-type')).toBe('application/json')
    expect(h.get('accept-language')).toBe('en-US,en;q=0.9')
  })

  it('quita host, connection, content-length, forwarded y proxy-*', () => {
    const h = buildUpstreamHeaders(
      new Headers({
        host: 'animestack.online',
        connection: 'keep-alive',
        'keep-alive': 'timeout=5',
        'transfer-encoding': 'chunked',
        upgrade: 'websocket',
        te: 'trailers',
        trailer: 'x',
        'content-length': '5',
        forwarded: 'for=1.2.3.4',
        'proxy-authorization': 'Basic abc',
        'proxy-connection': 'keep-alive',
        'x-custom-ok': 'sí',
      }),
    )
    for (const name of ['host', 'connection', 'keep-alive', 'transfer-encoding', 'upgrade', 'te', 'trailer', 'content-length', 'forwarded', 'proxy-authorization', 'proxy-connection']) {
      expect(h.has(name), name).toBe(false)
    }
    expect(h.get('x-custom-ok')).toBe('sí')
  })

  it('X-Forwarded-For del navegador se reemplaza por CF-Connecting-IP', () => {
    const h = buildUpstreamHeaders(new Headers({ 'x-forwarded-for': '1.2.3.4', 'cf-connecting-ip': '203.0.113.9' }))
    expect(h.get('x-forwarded-for')).toBe('203.0.113.9')
    expect(h.get('x-forwarded-for')).not.toContain('1.2.3.4')
  })

  it('sin CF-Connecting-IP no queda ningún X-Forwarded-For', () => {
    const h = buildUpstreamHeaders(new Headers({ 'x-forwarded-for': '1.2.3.4' }))
    expect(h.has('x-forwarded-for')).toBe(false)
  })

  it('siempre X-Forwarded-Proto: https', () => {
    expect(buildUpstreamHeaders(new Headers()).get('x-forwarded-proto')).toBe('https')
    expect(buildUpstreamHeaders(new Headers({ 'x-forwarded-proto': 'http' })).get('x-forwarded-proto')).toBe('https')
  })

  it('llega así al backend (fetch recibe las cabeceras ya filtradas)', async () => {
    const f = fakeFetch(ok())
    await proxyRequest(
      new Request(`${SITE}/api/friends`, {
        headers: { cookie: 'animestack_session=s', 'x-forwarded-for': '1.2.3.4', 'cf-connecting-ip': '203.0.113.9', forwarded: 'for=1.2.3.4' },
      }),
      {},
      f,
    )
    const headers = firstCall(f)[1].headers
    expect(headers.get('cookie')).toBe('animestack_session=s')
    expect(headers.get('x-forwarded-for')).toBe('203.0.113.9')
    expect(headers.get('x-forwarded-proto')).toBe('https')
    expect(headers.has('forwarded')).toBe(false)
  })
})

describe('respuesta', () => {
  it('status y cuerpo intactos', async () => {
    const body = '{"user":{"username":"ana"}}'
    const res = await proxyRequest(new Request(`${SITE}/api/auth/register`, { method: 'POST', body: '{}' }), {}, fakeFetch(ok(body, { status: 201 })))
    expect(res.status).toBe(201)
    expect(await res.text()).toBe(body)
  })

  it('dos Set-Cookie llegan separadas', async () => {
    const upstream = new Response('{}', {
      status: 200,
      headers: [
        ['content-type', 'application/json'],
        ['set-cookie', 'animestack_session=abc; Path=/; HttpOnly; SameSite=Lax'],
        ['set-cookie', 'animestack_theme=dark; Path=/'],
      ],
    })
    const res = await proxyRequest(new Request(`${SITE}/api/auth/login`, { method: 'POST', body: '{}' }), {}, fakeFetch(upstream))
    expect(res.headers.getSetCookie()).toEqual(['animestack_session=abc; Path=/; HttpOnly; SameSite=Lax', 'animestack_theme=dark; Path=/'])
  })

  it('sin Cache-Control del back, pone no-store', async () => {
    const res = await proxyRequest(new Request(`${SITE}/api/anime/1`), {}, fakeFetch(ok()))
    expect(res.headers.get('cache-control')).toBe('no-store')
  })

  it('si el back manda Cache-Control, se respeta', async () => {
    const res = await proxyRequest(new Request(`${SITE}/api/anime/1`), {}, fakeFetch(ok('{}', { headers: { 'cache-control': 'private, max-age=60' } })))
    expect(res.headers.get('cache-control')).toBe('private, max-age=60')
  })

  it('onRequest delega en proxyRequest con el origen de env', async () => {
    // onRequest usa el fetch global: se sustituye por uno simulado solo para esta prueba.
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(ok())
    try {
      const res = await onRequest({ request: new Request(`${SITE}/api/health`), env: { API_ORIGIN: 'https://api.example.test' } })
      expect(res.status).toBe(200)
      expect(spy.mock.calls[0][0]).toBe('https://api.example.test/api/health')
    } finally {
      spy.mockRestore()
    }
  })
})

describe('errores: 502 en JSON, sin detalles del fallo', () => {
  it('si fetch lanza, 502 con { error } en español por defecto, sin trazas', async () => {
    const res = await proxyRequest(new Request(`${SITE}/api/anime/1`), {}, fakeFetch(new Error('connect ECONNREFUSED 10.0.0.7:443 secreto-interno')))
    expect(res.status).toBe(502)
    expect(res.headers.get('content-type')).toContain('application/json')
    const json = await res.json()
    expect(Object.keys(json)).toEqual(['error'])
    expect(json.error).toBe('El servidor no responde ahora mismo. Prueba de nuevo en un momento.')
    expect(JSON.stringify(json)).not.toMatch(/ECONNREFUSED|secreto|at |Error/)
    expect(res.headers.get('content-language')).toBe('es')
  })

  it('es-MX → español', async () => {
    const res = await proxyRequest(new Request(`${SITE}/api/x`, { headers: { 'accept-language': 'es-MX' } }), {}, fakeFetch(new Error('x')))
    expect((await res.json()).error).toBe('El servidor no responde ahora mismo. Prueba de nuevo en un momento.')
  })

  it('en-US → inglés', async () => {
    const res = await proxyRequest(new Request(`${SITE}/api/x`, { headers: { 'accept-language': 'en-US' } }), {}, fakeFetch(new Error('x')))
    expect(res.status).toBe(502)
    expect((await res.json()).error).toBe("The server isn't responding right now. Try again in a moment.")
    expect(res.headers.get('content-language')).toBe('en')
  })

  it('una API_ORIGIN que no es una URL → 502 sin llamar a fetch', async () => {
    const f = fakeFetch(ok())
    const res = await proxyRequest(new Request(`${SITE}/api/x`), { API_ORIGIN: 'no es una url' }, f)
    expect(res.status).toBe(502)
    expect(f).not.toHaveBeenCalled()
    expect((await res.json()).error).toBe('El servidor no responde ahora mismo. Prueba de nuevo en un momento.')
  })
})

// C-14 (BACK-26): la IP del visitante firmada para el back. Las dos cabeceras x-animestack-* que
// manda el navegador se descartan siempre; el Worker pone las suyas solo con PROXY_SECRET y con
// CF-Connecting-IP.
describe('C-14: IP firmada para el back', () => {
  const CLIENT = 'x-animestack-client-ip'
  const SECRET_H = 'x-animestack-proxy-secret'

  it('las cabeceras x-animestack-* del navegador se descartan aunque no haya secreto', () => {
    const h = buildUpstreamHeaders(new Headers({ [CLIENT]: '1.2.3.4', [SECRET_H]: 'lo-que-sea', 'x-custom': 'ok' }), {})
    expect(h.has(CLIENT)).toBe(false)
    expect(h.has(SECRET_H)).toBe(false)
    expect(h.get('x-custom')).toBe('ok')
  })

  it('con env.PROXY_SECRET y CF-Connecting-IP salen las dos cabeceras: la IP y el secreto del Worker', () => {
    const h = buildUpstreamHeaders(
      new Headers({ 'cf-connecting-ip': '203.0.113.9', [CLIENT]: '1.2.3.4', [SECRET_H]: 'falso' }),
      { PROXY_SECRET: 'secreto-del-worker' },
    )
    expect(h.get(CLIENT)).toBe('203.0.113.9')
    expect(h.get(SECRET_H)).toBe('secreto-del-worker')
  })

  it('sin secreto en env no sale ninguna de las dos, aunque haya CF-Connecting-IP', () => {
    const h = buildUpstreamHeaders(new Headers({ 'cf-connecting-ip': '203.0.113.9' }), {})
    expect(h.has(CLIENT)).toBe(false)
    expect(h.has(SECRET_H)).toBe(false)
  })

  it('con secreto pero sin CF-Connecting-IP no sale ninguna, ni la que pudo mandar el navegador', () => {
    const h = buildUpstreamHeaders(new Headers({ [CLIENT]: '1.2.3.4' }), { PROXY_SECRET: 'secreto-del-worker' })
    expect(h.has(CLIENT)).toBe(false)
    expect(h.has(SECRET_H)).toBe(false)
  })

  it('llega así al backend: fetch recibe la IP firmada y ninguna cabecera falsa', async () => {
    const f = fakeFetch(ok())
    await proxyRequest(
      new Request(`${SITE}/api/auth/login`, { method: 'POST', body: '{}', headers: { [CLIENT]: '1.2.3.4', [SECRET_H]: 'falso', 'cf-connecting-ip': '203.0.113.9' } }),
      { PROXY_SECRET: 'secreto-del-worker' },
      f,
    )
    const headers = firstCall(f)[1].headers
    expect(headers.get(CLIENT)).toBe('203.0.113.9')
    expect(headers.get(SECRET_H)).toBe('secreto-del-worker')
  })
})
