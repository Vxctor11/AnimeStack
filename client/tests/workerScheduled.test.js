// @vitest-environment node
// BACK-33: el Cron Trigger del Worker (cada 14 min) pide /api/health a Render para que no se duerma.
import { describe, it, expect, vi, afterEach } from 'vitest'
import worker, { keepAlive } from '../worker/index.js'

const ORIGIN = 'https://animestack-api.onrender.com'

afterEach(() => vi.unstubAllGlobals())

function run(env) {
  const waiting = []
  const ctx = { waitUntil: vi.fn((p) => waiting.push(p)) }
  worker.scheduled({ cron: '*/14 * * * *' }, env, ctx)
  return { ctx, done: () => Promise.all(waiting) }
}

describe('scheduled (keepalive)', () => {
  it('llama a API_ORIGIN/api/health con su User-Agent, un timeout y dentro de waitUntil', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{"ok":true}'))
    vi.stubGlobal('fetch', fetchMock)
    const { ctx, done } = run({ API_ORIGIN: ORIGIN, PROXY_SECRET: 'secreto' })
    expect(ctx.waitUntil).toHaveBeenCalledTimes(1)
    await done()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe(`${ORIGIN}/api/health`)
    expect(init.headers).toEqual({ 'User-Agent': 'AnimeStack-keepalive/1.0' })
    expect(init.signal).toBeInstanceOf(AbortSignal)
  })

  it('no manda PROXY_SECRET ni la cabecera de IP', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('ok'))
    vi.stubGlobal('fetch', fetchMock)
    await run({ API_ORIGIN: ORIGIN, PROXY_SECRET: 'secreto' }).done()
    const sent = JSON.stringify(fetchMock.mock.calls[0])
    expect(sent).not.toMatch(/secreto|x-animestack/i)
  })

  it('si fetch falla no lanza (solo un aviso sin datos sensibles)', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('https://animestack-api.onrender.com secreto')))
    await expect(run({ API_ORIGIN: ORIGIN }).done()).resolves.toBeDefined()
    expect(warn).toHaveBeenCalledTimes(1)
    expect(String(warn.mock.calls[0][0])).not.toMatch(/onrender|secreto/)
    warn.mockRestore()
  })

  it('un timeout también se traga', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new DOMException('timeout', 'TimeoutError')))
    await expect(run({ API_ORIGIN: ORIGIN }).done()).resolves.toBeDefined()
    warn.mockRestore()
  })

  it('sin API_ORIGIN no hace nada', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    await run({}).done()
    await keepAlive(undefined, fetchMock)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('una API_ORIGIN con barra o ruta apunta igualmente a /api/health del origen', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('ok'))
    await keepAlive({ API_ORIGIN: `${ORIGIN}/ignorada/` }, fetchMock)
    expect(fetchMock.mock.calls[0][0]).toBe(`${ORIGIN}/api/health`)
  })

  it('el fetch del proxy no cambia: el handler sigue reenviando /api', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{"a":1}', { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const res = await worker.fetch(new Request('https://animestack.online/api/news'), { API_ORIGIN: ORIGIN })
    expect(res.status).toBe(200)
    expect(fetchMock.mock.calls[0][0]).toBe(`${ORIGIN}/api/news`)
  })
})
