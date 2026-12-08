// QA-32: «Te puede gustar» (contrato C-15; BACK-27), funciones puras y caché del resultado.
// Sin BD ni red: las entradas son filas de la lista ya convertidas (como listEntries) y el proveedor
// es un objeto con recommendations() simulado.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  pickSeeds,
  favoriteGenres,
  buildRecommendations,
  listFingerprint,
  getRecommendations,
  clearRecommendationCaches,
  MAX_SEEDS,
  MAX_ITEMS,
} from '../src/services/recommendations.js'

// Entrada de lista, en el orden de listEntries: lo más reciente primero (la posición es la fecha).
const entry = (malId, status, score = null, genres = ['Action'], title = `Anime ${malId}`) => ({
  malId,
  title,
  titleEnglish: null,
  status,
  score,
  genres,
  episodesWatched: 0,
  episodesTotal: 12,
  imageUrl: null,
  updatedAt: null,
})
const rec = (malId, rating, genres = ['Drama'], score = 7) => ({
  rating,
  anime: { malId, title: `Rec ${malId}`, titleEnglish: null, imageUrl: null, type: 'TV', episodes: 12, score, year: 2020, airing: false, airingStatus: 'finished', genres },
})

describe('pickSeeds: semillas', () => {
  it('solo las de nota 7 o más, de mayor a menor nota', () => {
    const seeds = pickSeeds([entry(1, 'watched', 6), entry(2, 'watched', 9), entry(3, 'watched', 7), entry(4, 'watched', 8)])
    expect(seeds.map((s) => s.entry.malId)).toEqual([2, 4, 3])
  })

  it('a nota igual, la más reciente primero (el orden de la lista)', () => {
    const seeds = pickSeeds([entry(10, 'watched', 8), entry(20, 'watched', 8), entry(30, 'watched', 8), entry(40, 'watched', 8)])
    expect(seeds.map((s) => s.entry.malId)).toEqual([10, 20, 30, 40])
  })

  it('como mucho 10 semillas', () => {
    const many = Array.from({ length: 14 }, (_, i) => entry(i + 1, 'watched', 9))
    expect(pickSeeds(many)).toHaveLength(MAX_SEEDS)
    expect(MAX_SEEDS).toBe(10)
  })

  it('peso = nota / 10 para las puntuadas', () => {
    const [seed] = pickSeeds([entry(1, 'watched', 8)])
    expect(seed.weight).toBe(0.8)
  })

  it('con menos de 3 puntuadas se completa con watched/watching sin nota, peso 0.6', () => {
    const seeds = pickSeeds([entry(1, 'watched', 9), entry(2, 'watching', null), entry(3, 'watched', null)])
    expect(seeds.map((s) => s.entry.malId)).toEqual([1, 2, 3])
    expect(seeds.slice(1).map((s) => s.weight)).toEqual([0.6, 0.6])
  })

  it('el relleno solo usa watched/watching: plan_to_watch y dropped sin nota no son semillas', () => {
    const seeds = pickSeeds([entry(1, 'plan_to_watch'), entry(2, 'dropped'), entry(3, 'watched', null)])
    expect(seeds.map((s) => s.entry.malId)).toEqual([3])
  })

  it('a partir de 3 puntuadas no se añade relleno', () => {
    const seeds = pickSeeds([entry(1, 'watched', 7), entry(2, 'watched', 7), entry(3, 'watched', 7), entry(4, 'watched', null)])
    expect(seeds.map((s) => s.entry.malId)).toEqual([1, 2, 3])
  })

  it('sin semillas, lista vacía', () => {
    expect(pickSeeds([])).toEqual([])
    expect(pickSeeds([entry(1, 'watched', 5)])).toEqual([])
  })
})

describe('favoriteGenres: los 5 géneros que más pesan', () => {
  it('ponderados por nota; sin nota cuenta como 5', () => {
    const favs = favoriteGenres([entry(1, 'watched', 10, ['Action']), entry(2, 'watched', 4, ['Romance']), entry(3, 'watching', null, ['Sci-Fi'])])
    expect([...favs].sort()).toEqual(['Action', 'Romance', 'Sci-Fi'])
    // Sin tope aún: solo se cortan a 5 en total.
    const six = favoriteGenres([
      entry(1, 'watched', 10, ['A', 'B', 'C', 'D', 'E', 'F']),
    ])
    expect(six.size).toBe(5)
  })

  it('empate de peso: orden alfabético, así es determinista', () => {
    const a = favoriteGenres([entry(1, 'watched', 5, ['Zeta', 'Alfa'])])
    const b = favoriteGenres([entry(1, 'watched', 5, ['Alfa', 'Zeta'])])
    expect([...a]).toEqual([...b])
  })
})

describe('buildRecommendations: candidatos, orden y límites', () => {
  it('excluye todo lo que ya está en la lista, dropped incluido', () => {
    const entries = [entry(1, 'watched', 9), entry(2, 'dropped'), entry(3, 'plan_to_watch')]
    const recs = new Map([[1, [rec(2, 90), rec(3, 80), rec(4, 70)]]])
    const out = buildRecommendations(entries, recs)
    expect(out.items.map((i) => i.malId)).toEqual([4])
  })

  it('un candidato que sale de varias semillas suma sus puntos y gana', () => {
    const entries = [entry(1, 'watched', 9), entry(2, 'watched', 8)]
    const recs = new Map([
      [1, [rec(50, 60), rec(60, 90)]],
      [2, [rec(50, 60)]],
    ])
    const out = buildRecommendations(entries, recs)
    expect(out.items.map((i) => i.malId)).toEqual([50, 60])
  })

  it('los votos se capan en 100 (min(rating, 100))', () => {
    const entries = [entry(1, 'watched', 10)]
    const recs = new Map([[1, [rec(70, 500), rec(80, 100)]]])
    const out = buildRecommendations(entries, recs)
    // 500 votos cuentan como 100: empatan en puntos. Desempata la nota del catálogo, luego malId.
    expect(out.items.map((i) => i.malId)).toEqual([70, 80])
  })

  it('bono por géneros favoritos: el candidato con géneros del usuario sube', () => {
    const entries = [entry(1, 'watched', 9, ['Action'])]
    const recs = new Map([
      [1, [rec(10, 50, ['Romance']), rec(20, 50, ['Action'])]],
    ])
    const out = buildRecommendations(entries, recs)
    expect(out.items[0].malId).toBe(20)
  })

  it('desempates deterministas: más semillas en común, luego nota del catálogo, luego malId', () => {
    // Misma puntuación total: 300 y 200 sacan lo mismo de una semilla; el de más semillas gana.
    const entries = [entry(1, 'watched', 8, ['X']), entry(2, 'watched', 8, ['X'])]
    const recs = new Map([
      [1, [rec(300, 50, ['Y'], 5), rec(400, 100, ['Y'], 9)]],
      [2, [rec(300, 50, ['Y'], 5)]],
    ])
    const out = buildRecommendations(entries, recs)
    // 300: 0.4×0.5 + 0.8×0.5 = 0.6 (dos semillas). 400: 0.4×1.0 = 0.4. Gana el 300 por puntos.
    expect(out.items.map((i) => i.malId)).toEqual([300, 400])
  })

  it('el mismo resultado con la misma entrada (determinismo)', () => {
    const entries = [entry(1, 'watched', 9), entry(2, 'watched', 9), entry(3, 'watched', 8)]
    const recs = new Map([
      [1, [rec(10, 40), rec(11, 60), rec(12, 60)]],
      [2, [rec(11, 40), rec(13, 50)]],
      [3, [rec(12, 30), rec(14, 80)]],
    ])
    const first = buildRecommendations(entries, recs)
    for (let i = 0; i < 5; i++) expect(buildRecommendations(entries, recs)).toEqual(first)
  })

  it('como mucho 12 items', () => {
    const entries = [entry(1, 'watched', 9)]
    const many = Array.from({ length: 20 }, (_, i) => rec(100 + i, 50))
    const out = buildRecommendations(entries, new Map([[1, many]]))
    expect(out.items).toHaveLength(MAX_ITEMS)
    expect(MAX_ITEMS).toBe(12)
  })

  it('`because`: hasta 2 semillas, las que más aportaron, con título y título en inglés', () => {
    const entries = [entry(1, 'watched', 9, ['A'], 'Uno'), entry(2, 'watched', 8, ['A'], 'Dos'), entry(3, 'watched', 7, ['A'], 'Tres')]
    const recs = new Map([
      [1, [rec(50, 40)]],
      [2, [rec(50, 90)]],
      [3, [rec(50, 10)]],
    ])
    const out = buildRecommendations(entries, recs)
    const item = out.items[0]
    expect(item.because).toHaveLength(2)
    expect(item.because.map((b) => b.malId)).toEqual([2, 1])
    expect(item.because[0]).toEqual({ malId: 2, title: 'Dos', titleEnglish: null })
  })

  it('un candidato con una sola semilla tiene `because` de una entrada', () => {
    const out = buildRecommendations([entry(1, 'watched', 9, ['A'], 'Uno')], new Map([[1, [rec(50, 40)]]]))
    expect(out.items[0].because.map((b) => b.malId)).toEqual([1])
  })

  it('sin semillas → { items: [], seeds: 0, reason: "needsList" }', () => {
    expect(buildRecommendations([entry(1, 'watched', 5)], new Map())).toEqual({ items: [], seeds: 0, reason: 'needsList' })
    expect(buildRecommendations([], new Map())).toEqual({ items: [], seeds: 0, reason: 'needsList' })
  })

  it('devuelve el número de semillas usadas', () => {
    const out = buildRecommendations([entry(1, 'watched', 9), entry(2, 'watched', 8)], new Map())
    expect(out.seeds).toBe(2)
  })
})

describe('listFingerprint: cambia si cambia la lista', () => {
  it('igual con el mismo contenido en otro orden', () => {
    const a = listFingerprint([entry(1, 'watched', 9), entry(2, 'watching', null)])
    const b = listFingerprint([entry(2, 'watching', null), entry(1, 'watched', 9)])
    expect(a).toBe(b)
  })

  it('cambia con el estado, con la nota y con un anime nuevo', () => {
    const base = listFingerprint([entry(1, 'watched', 9)])
    expect(listFingerprint([entry(1, 'watching', 9)])).not.toBe(base)
    expect(listFingerprint([entry(1, 'watched', 8)])).not.toBe(base)
    expect(listFingerprint([entry(1, 'watched', null)])).not.toBe(base)
    expect(listFingerprint([entry(1, 'watched', 9), entry(2, 'dropped')])).not.toBe(base)
  })
})

describe('getRecommendations: caché del resultado y del proveedor', () => {
  let provider
  beforeEach(() => {
    clearRecommendationCaches()
    provider = {
      recommendations: vi.fn(async (ids) => new Map(ids.map((id) => [id, [rec(id + 100, 50)]]))),
    }
  })

  it('pide solo las semillas al proveedor, una vez; la segunda llamada con la misma lista no pregunta', async () => {
    const entries = [entry(1, 'watched', 9), entry(2, 'watched', 8), entry(3, 'plan_to_watch')]
    const first = await getRecommendations(7, entries, provider)
    expect(provider.recommendations).toHaveBeenCalledTimes(1)
    expect(provider.recommendations.mock.calls[0][0]).toEqual([1, 2])
    expect(first.generatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/)

    const second = await getRecommendations(7, entries, provider)
    expect(provider.recommendations).toHaveBeenCalledTimes(1)
    expect(second).toEqual(first)
  })

  it('si cambia la lista, se recalcula', async () => {
    await getRecommendations(7, [entry(1, 'watched', 9)], provider)
    await getRecommendations(7, [entry(1, 'watched', 9), entry(5, 'watched', 9)], provider)
    expect(provider.recommendations).toHaveBeenCalledTimes(2)
    expect(provider.recommendations.mock.calls[1][0]).toEqual([1, 5])
  })

  it('caché por usuario: otro usuario con la misma lista sí calcula', async () => {
    const entries = [entry(1, 'watched', 9)]
    await getRecommendations(7, entries, provider)
    await getRecommendations(8, entries, provider)
    expect(provider.recommendations).toHaveBeenCalledTimes(2)
  })

  it('sin semillas no pregunta nada al proveedor y responde needsList', async () => {
    const out = await getRecommendations(9, [entry(1, 'plan_to_watch')], provider)
    expect(provider.recommendations).not.toHaveBeenCalled()
    expect(out).toEqual({ items: [], seeds: 0, reason: 'needsList' })
  })

  it('si el proveedor falla, el error sale y no se cachea: la siguiente llamada vuelve a preguntar', async () => {
    const entries = [entry(1, 'watched', 9)]
    provider.recommendations.mockRejectedValueOnce(new Error('caído'))
    await expect(getRecommendations(7, entries, provider)).rejects.toThrow('caído')
    const out = await getRecommendations(7, entries, provider)
    expect(out.items).toHaveLength(1)
    expect(provider.recommendations).toHaveBeenCalledTimes(2)
  })

  it('clearRecommendationCaches vacía la caché del resultado y la del proveedor', async () => {
    const entries = [entry(1, 'watched', 9)]
    const withClear = { ...provider, clearCache: vi.fn() }
    await getRecommendations(7, entries, withClear)
    clearRecommendationCaches(withClear)
    expect(withClear.clearCache).toHaveBeenCalledTimes(1)
    await getRecommendations(7, entries, withClear)
    expect(withClear.recommendations).toHaveBeenCalledTimes(2)
  })
})
