// QA-32: recomendaciones de AniList (contrato C-15; BACK-27) con fetch simulado. Sin red.
// Consultas con alias fijos m0…m9 por lote de hasta 10 semillas, ids solo en `variables`, descarte de
// adultos / sin idMal / votos <= 0, lote 404 partido hasta aislar el id desconocido ([] en caché),
// 502 propagado y caché por semilla de 24 h.
import { describe, it, expect, vi } from 'vitest'
import { createAniListProvider } from '../src/services/catalog/anilist.js'
import { createCatalog } from '../src/services/catalog/index.js'
import { HttpError } from '../src/errors.js'
import { es } from '../src/i18n/es.js'

const DAY = 24 * 60 * 60 * 1000

const fakeClock = (start = Date.UTC(2026, 11, 8)) => {
  let t = start
  return {
    now: () => t,
    sleep: async (ms) => {
      t += ms
    },
    advance: (ms) => {
      t += ms
    },
  }
}

const jsonResponse = (body, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: () => null },
  json: async () => body,
})

// Nodo de recomendación con la forma que devuelve AniList.
const node = (idMal, rating, extra = {}) => ({
  rating,
  mediaRecommendation: {
    idMal,
    isAdult: false,
    title: { romaji: `Rec ${idMal}`, english: `Rec ${idMal} EN` },
    coverImage: { large: `https://s4.anilist.co/cover-${idMal}.png` },
    format: 'TV',
    episodes: 12,
    averageScore: 80,
    seasonYear: 2010,
    startDate: { year: 2010 },
    status: 'FINISHED',
    genres: ['Drama'],
    ...extra,
  },
})
// Respuesta por alias: m0, m1… (un null para una semilla sin datos).
const dataFor = (perSeed) => ({ data: Object.fromEntries(perSeed.map((v, i) => [`m${i}`, v === null ? null : { recommendations: { nodes: v } }])) })

function setup(handler) {
  const clock = fakeClock()
  const fetchImpl = vi.fn(async (url, init) => handler(JSON.parse(init.body)))
  const provider = createAniListProvider({ fetchImpl, now: clock.now, sleep: clock.sleep })
  const bodies = () => fetchImpl.mock.calls.map(([, init]) => JSON.parse(init.body))
  return { provider, fetchImpl, clock, bodies }
}

// Respuesta que da una recomendación por semilla, con el id de la semilla + 100 como recomendado.
const echo = ({ variables }) => {
  const ids = Object.keys(variables)
    .filter((k) => k.startsWith('id'))
    .sort((a, b) => Number(a.slice(2)) - Number(b.slice(2)))
    .map((k) => variables[k])
  return jsonResponse(dataFor(ids.map((id) => [node(id + 100, 50)])))
}

describe('lotes y consultas (C-15)', () => {
  it('12 semillas → 2 peticiones (10 y 2)', async () => {
    const { provider, fetchImpl } = setup(echo)
    const ids = Array.from({ length: 12 }, (_, i) => i + 1)
    const out = await provider.recommendations(ids)
    expect(fetchImpl).toHaveBeenCalledTimes(2)
    expect(out.size).toBe(12)
  })

  it('cada lote usa alias m0…mN y los ids van en variables, nunca en el texto', async () => {
    const { provider, bodies } = setup(echo)
    await provider.recommendations([9253, 11061, 1535])
    const [body] = bodies()
    expect(body.query).toContain('m0: Media(idMal: $id0, type: ANIME)')
    expect(body.query).toContain('m2: Media(idMal: $id2, type: ANIME)')
    expect(body.query).not.toContain('m3:')
    expect(body.variables).toEqual({ id0: 9253, id1: 11061, id2: 1535 })
    for (const id of ['9253', '11061', '1535']) expect(body.query).not.toContain(id)
  })

  it('el texto de la consulta es fijo para el mismo tamaño de lote, sean cuales sean los ids', async () => {
    const { provider, bodies } = setup(echo)
    await provider.recommendations([1, 2])
    await provider.recommendations([3, 4])
    const [a, b] = bodies()
    expect(a.query).toBe(b.query)
  })

  it('pide solo recomendaciones con los votos, el orden y el máximo de la especificación', async () => {
    const { provider, bodies } = setup(echo)
    await provider.recommendations([1])
    const q = bodies()[0].query
    expect(q).toContain('recommendations(sort: RATING_DESC, perPage: 10)')
    expect(q).toContain('isAdult')
    expect(q).toContain('idMal')
  })

  it('sin semillas no hace ninguna petición', async () => {
    const { provider, fetchImpl } = setup(echo)
    expect((await provider.recommendations([])).size).toBe(0)
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('ids que no son enteros se descartan', async () => {
    const { provider, bodies } = setup(echo)
    await provider.recommendations([1, 'x', 1.5, null, 2])
    expect(bodies()[0].variables).toEqual({ id0: 1, id1: 2 })
  })

  it('un id repetido se pide una vez', async () => {
    const { provider, bodies } = setup(echo)
    await provider.recommendations([5, 5, 5])
    expect(bodies()[0].variables).toEqual({ id0: 5 })
  })
})

describe('descarte de recomendaciones', () => {
  it('quita adultos, sin idMal, sin votos netos positivos (0 o negativos) y deja los buenos', async () => {
    const { provider } = setup(() =>
      jsonResponse(
        dataFor([
          [
            node(10, 40),
            node(11, 40, { isAdult: true }),
            node(null, 40),
            node(undefined, 40),
            node(13, 0),
            node(14, -3),
            node(15, 1),
          ],
        ]),
      ),
    )
    const out = await provider.recommendations([1])
    expect(out.get(1).map((r) => r.anime.malId)).toEqual([10, 15])
  })

  it('normaliza el anime como el resto del catálogo, con los géneros y los votos', async () => {
    const { provider } = setup(() => jsonResponse(dataFor([[node(10, 42, { averageScore: 85, genres: ['Drama', 'Mystery'] })]])))
    const [item] = (await provider.recommendations([1])).get(1)
    expect(item.rating).toBe(42)
    expect(item.anime).toMatchObject({
      malId: 10,
      title: 'Rec 10',
      titleEnglish: 'Rec 10 EN',
      imageUrl: 'https://s4.anilist.co/cover-10.png',
      type: 'TV',
      episodes: 12,
      score: 8.5,
      year: 2010,
      airing: false,
      airingStatus: 'finished',
      genres: ['Drama', 'Mystery'],
    })
  })
})

describe('id desconocido (404 de AniList) y errores', () => {
  // AniList responde HTTP 404 si un id del lote no existe y deja null TODOS los alias del lote.
  // El provider parte el lote en mitades hasta aislar el id: ese id queda como [] y los demás pintan.
  const notFoundFor = (unknown) => ({ variables }) => {
    if (Object.values(variables).includes(unknown)) return jsonResponse({ errors: [{ message: 'Not Found' }] }, 404)
    return echo({ variables })
  }

  it('lote [1, 999, 21] con 999 desconocido: 1 y 21 traen recomendaciones, 999 queda [] sin lanzar', async () => {
    const { provider } = setup(notFoundFor(999))
    const out = await provider.recommendations([1, 999, 21])
    expect(out.get(1).map((r) => r.anime.malId)).toEqual([101])
    expect(out.get(21).map((r) => r.anime.malId)).toEqual([121])
    expect(out.get(999)).toEqual([])
    expect(out.size).toBe(3)
  })

  it('la segunda llamada con 999 no hace ningún fetch (queda en caché como [])', async () => {
    const { provider, fetchImpl } = setup(notFoundFor(999))
    await provider.recommendations([1, 999, 21])
    fetchImpl.mockClear()
    const again = await provider.recommendations([999])
    expect(again.get(999)).toEqual([])
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('un 502 en un lote se sigue propagando (no se parte ni se cachea)', async () => {
    const { provider } = setup(() => jsonResponse({ errors: [{ message: 'upstream' }] }, 502))
    await expect(provider.recommendations([1, 21])).rejects.toMatchObject({ status: 502 })
  })

  it('otro error de GraphQL → 502 catalog.unavailable (sin el mensaje de AniList)', async () => {
    const { provider } = setup(() => jsonResponse({ data: { m0: null }, errors: [{ message: 'Internal server error at line 3' }] }))
    const err = await provider.recommendations([1]).catch((e) => e)
    expect(err).toBeInstanceOf(HttpError)
    expect(err.status).toBe(502)
    expect(err.i18n.message).toBe('catalog.unavailable')
    expect(err.message).toBe(es['catalog.unavailable'])
    expect(JSON.stringify(err)).not.toContain('line 3')
  })

  it('una respuesta sin data → 502', async () => {
    const { provider } = setup(() => jsonResponse({ errors: [{ message: 'boom' }] }))
    const err = await provider.recommendations([1]).catch((e) => e)
    expect(err.status).toBe(502)
    expect(err.i18n.message).toBe('catalog.unavailable')
  })

  it('un error de red → 502', async () => {
    const provider = createAniListProvider({
      fetchImpl: vi.fn(async () => {
        throw new Error('ECONNRESET');
      }),
      now: fakeClock().now,
      sleep: fakeClock().sleep,
    })
    await expect(provider.recommendations([1])).rejects.toMatchObject({ status: 502 })
  })

  it('los fallos no se cachean: la siguiente llamada vuelve a pedir', async () => {
    let fail = true
    const { provider, fetchImpl } = setup(({ variables }) => {
      if (fail) return jsonResponse({ errors: [{ message: 'boom' }] })
      return echo({ variables })
    })
    await expect(provider.recommendations([1])).rejects.toBeDefined()
    fail = false
    const out = await provider.recommendations([1])
    expect(out.get(1)).toHaveLength(1)
    expect(fetchImpl).toHaveBeenCalledTimes(2)
  })
})

describe('caché por semilla (24 h, compartida)', () => {
  it('la segunda llamada con las mismas semillas no hace fetch', async () => {
    const { provider, fetchImpl } = setup(echo)
    await provider.recommendations([1, 2])
    await provider.recommendations([1, 2])
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('solo pide las semillas que no están en caché', async () => {
    const { provider, bodies } = setup(echo)
    await provider.recommendations([1, 2])
    const out = await provider.recommendations([1, 3])
    expect(bodies()[1].variables).toEqual({ id0: 3 })
    expect(out.get(1)).toHaveLength(1)
    expect(out.get(3)).toHaveLength(1)
  })

  it('una semilla sin recomendaciones también se cachea (no vuelve a pedirse)', async () => {
    const { provider, fetchImpl } = setup(() => jsonResponse(dataFor([[]])))
    await provider.recommendations([7])
    await provider.recommendations([7])
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('pasadas 24 h, se vuelve a pedir', async () => {
    const { provider, fetchImpl, clock } = setup(echo)
    await provider.recommendations([1])
    clock.advance(DAY - 1000)
    await provider.recommendations([1])
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    clock.advance(2000)
    await provider.recommendations([1])
    expect(fetchImpl).toHaveBeenCalledTimes(2)
  })

  it('clearCache vacía las semillas en caché', async () => {
    const { provider, fetchImpl } = setup(echo)
    await provider.recommendations([1])
    provider.clearCache()
    await provider.recommendations([1])
    expect(fetchImpl).toHaveBeenCalledTimes(2)
  })
})

describe('qué proveedores tienen recomendaciones', () => {
  it('anilist sí tiene el método', () => {
    expect(typeof createCatalog({ provider: 'anilist' }).recommendations).toBe('function')
  })

  it('jikan no lo tiene (la ruta responde 501)', () => {
    expect(createCatalog({ provider: 'jikan' }).recommendations).toBeUndefined()
  })

  it('fixture sí lo tiene', () => {
    expect(typeof createCatalog({ provider: 'fixture' }).recommendations).toBe('function')
  })
})
