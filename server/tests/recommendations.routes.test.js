// QA-32: GET /api/me/recommendations (contrato C-15; BACK-27). Catálogo simulado con los datos
// reales del proveedor fixture (recomendaciones fijas), así que el resultado es predecible.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import request from 'supertest'
import { useTestDb } from './helpers/testDb.js'
import { newUser } from './helpers/users.js'
import { createFixtureProvider } from '../src/services/catalog/fixture.js'
import { clearRecommendationCaches } from '../src/services/recommendations.js'
import { HttpError } from '../src/errors.js'
import { es } from '../src/i18n/es.js'
import { en } from '../src/i18n/en.js'

vi.mock('../src/services/catalog/index.js', () => ({
  catalog: { detail: vi.fn(), recommendations: vi.fn(), clearCache: vi.fn() },
}))

const { app } = await import('../src/app.js')
const { catalog } = await import('../src/services/catalog/index.js')

useTestDb()

const real = createFixtureProvider()

beforeEach(() => {
  clearRecommendationCaches(catalog)
  catalog.detail.mockReset()
  catalog.detail.mockImplementation((id) => real.detail(id))
  catalog.recommendations = vi.fn((ids) => real.recommendations(ids))
})
afterEach(() => {
  clearRecommendationCaches(catalog)
})

const get = (agent, lang) => {
  const req = agent.get('/api/me/recommendations')
  if (lang) req.set('Accept-Language', lang)
  return req
}
const put = (agent, malId, body) => agent.put(`/api/me/list/${malId}`).send(body)

// Lista del usuario de prueba: 1 (9), 21 (8), 5114 (7). Semillas: las tres.
async function userWithThreeSeeds(username = 'ana') {
  const agent = await newUser(app, username)
  expect([200, 201]).toContain((await put(agent, 1, { status: 'watched', score: 9 })).status)
  expect([200, 201]).toContain((await put(agent, 21, { status: 'watched', score: 8 })).status)
  expect([200, 201]).toContain((await put(agent, 5114, { status: 'watched', score: 7 })).status)
  return agent
}

describe('sesión', () => {
  it('sin sesión → 401, y no se pregunta al catálogo', async () => {
    const res = await request(app).get('/api/me/recommendations')
    expect(res.status).toBe(401)
    expect(catalog.recommendations).not.toHaveBeenCalled()
  })
})

describe('sin semillas', () => {
  it('lista vacía → { items: [], seeds: 0, reason: "needsList" } y no se pregunta al catálogo', async () => {
    const agent = await newUser(app, 'vacia')
    const res = await get(agent)
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ items: [], seeds: 0, reason: 'needsList' })
    expect(catalog.recommendations).not.toHaveBeenCalled()
  })

  it('solo planeados y abandonados → needsList', async () => {
    const agent = await newUser(app, 'plan')
    await put(agent, 1, { status: 'plan_to_watch' })
    await put(agent, 21, { status: 'dropped' })
    const res = await get(agent)
    expect(res.body).toEqual({ items: [], seeds: 0, reason: 'needsList' })
    expect(catalog.recommendations).not.toHaveBeenCalled()
  })
})

describe('recomendaciones con tres semillas', () => {
  it('200 con items, semillas y generatedAt; el primero es el 9253', async () => {
    const agent = await userWithThreeSeeds()
    const res = await get(agent)
    expect(res.status).toBe(200)
    expect(res.body.seeds).toBe(3)
    expect(res.body.generatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/)
    expect(res.body.items.length).toBeGreaterThan(0)
    expect(res.body.items.length).toBeLessThanOrEqual(12)
    expect(res.body.items[0].malId).toBe(9253)
  })

  it('no aparece nada de la lista (ni 1, 21 ni 5114), ni el adulto 99001', async () => {
    const agent = await userWithThreeSeeds()
    const ids = (await get(agent)).body.items.map((i) => i.malId)
    for (const forbidden of [1, 21, 5114, 99001]) expect(ids).not.toContain(forbidden)
  })

  it('cada item trae su resumen, sus géneros y hasta 2 semillas en `because`', async () => {
    const agent = await userWithThreeSeeds()
    const items = (await get(agent)).body.items
    for (const item of items) {
      expect(typeof item.malId).toBe('number')
      expect(typeof item.title).toBe('string')
      expect(Array.isArray(item.genres)).toBe(true)
      expect(item.because.length).toBeGreaterThan(0)
      expect(item.because.length).toBeLessThanOrEqual(2)
      for (const b of item.because) expect([1, 21, 5114]).toContain(b.malId)
    }
    // 9253 sale de las tres semillas: sus dos motivos más fuertes son 1 y 21.
    expect(items[0].because.map((b) => b.malId)).toEqual([1, 21])
  })
})

describe('caché del resultado', () => {
  it('dos GET seguidos con la misma lista: el catálogo se pregunta una sola vez', async () => {
    const agent = await userWithThreeSeeds()
    const first = await get(agent)
    const second = await get(agent)
    expect(catalog.recommendations).toHaveBeenCalledTimes(1)
    expect(second.body).toEqual(first.body)
  })

  it('si cambia la lista, se recalcula: al puntuar 9253 deja de salir y el primero pasa a ser el 11061', async () => {
    const agent = await userWithThreeSeeds()
    expect((await get(agent)).body.items[0].malId).toBe(9253)
    expect(catalog.recommendations).toHaveBeenCalledTimes(1)

    await put(agent, 9253, { status: 'watched', score: 9 })
    const after = await get(agent)
    expect(catalog.recommendations).toHaveBeenCalledTimes(2)
    expect(after.body.items.map((i) => i.malId)).not.toContain(9253)
    expect(after.body.items[0].malId).toBe(11061)
  })

  it('marcar un anime como abandonado también lo excluye', async () => {
    const agent = await userWithThreeSeeds()
    await put(agent, 9253, { status: 'dropped' })
    const ids = (await get(agent)).body.items.map((i) => i.malId)
    expect(ids).not.toContain(9253)
  })

  it('la caché es por usuario: otra cuenta con la misma lista sí pregunta', async () => {
    const a = await userWithThreeSeeds('uno')
    const b = await userWithThreeSeeds('dos')
    await get(a)
    await get(b)
    expect(catalog.recommendations).toHaveBeenCalledTimes(2)
  })
})

describe('errores', () => {
  it('si el proveedor falla → 502 con el mensaje del catálogo en español', async () => {
    const agent = await userWithThreeSeeds()
    catalog.recommendations.mockRejectedValueOnce(new HttpError(502, 'catalog.unavailable'))
    const res = await get(agent)
    expect(res.status).toBe(502)
    expect(res.body.error).toBe(es['catalog.unavailable'])
  })

  it('tras un 502, el siguiente GET vuelve a intentarlo (el error no se cachea)', async () => {
    const agent = await userWithThreeSeeds()
    catalog.recommendations.mockRejectedValueOnce(new HttpError(502, 'catalog.unavailable'))
    expect((await get(agent)).status).toBe(502)
    const ok = await get(agent)
    expect(ok.status).toBe(200)
    expect(ok.body.items[0].malId).toBe(9253)
  })

  it('con otro proveedor sin el método → 501 recommendations.unavailable, y la sección se oculta en el front', async () => {
    const agent = await userWithThreeSeeds()
    const saved = catalog.recommendations
    catalog.recommendations = undefined
    try {
      const res = await get(agent)
      expect(res.status).toBe(501)
      expect(res.body.error).toBe(es['recommendations.unavailable'])
    } finally {
      catalog.recommendations = saved
    }
  })

  it('el 501 respeta el idioma: en inglés sale en inglés', async () => {
    const agent = await userWithThreeSeeds()
    const saved = catalog.recommendations
    catalog.recommendations = undefined
    try {
      const res = await get(agent, 'en-US')
      expect(res.status).toBe(501)
      expect(res.body.error).toBe(en['recommendations.unavailable'])
    } finally {
      catalog.recommendations = saved
    }
  })
})
