// QA-27: la ficha y el catálogo con datos de AniList (contrato C-11, PLAN-R12; FRONT-23).
// AniList no da votantes (scoredBy null), a veces no da nota ni episodios, y la sinopsis puede traer
// enlaces largos sin espacios. Los textos ya no nombran MyAnimeList: «Puntuación» / «Score»,
// «Sinopsis original (en inglés).» / «Original synopsis.», «Los mejor puntuados.» / «The highest rated.».
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import App from '../src/App.jsx'
import { AuthProvider } from '../src/context/AuthContext.jsx'
import { LanguageProvider } from '../src/context/LanguageContext.jsx'
import { LANGUAGE_STORAGE_KEY } from '../src/i18n/language.js'
import es from '../src/i18n/es.js'
import en from '../src/i18n/en.js'
import { response, stubFetch } from './helpers.js'

const FULL = {
  malId: 1,
  title: 'Cowboy Bebop',
  titleEnglish: 'Cowboy Bebop',
  imageUrl: null,
  type: 'TV',
  episodes: 26,
  score: 8.6,
  scoredBy: null,
  rank: 46,
  year: 1998,
  season: 'spring',
  durationMinutes: 24,
  airing: false,
  airingStatus: 'finished',
  status: 'Finished Airing',
  synopsis: 'Cazarrecompensas a bordo de la nave Bebop.',
  genres: ['Action'],
  trailerYoutubeId: null,
}
// Lo que AniList puede dejar vacío: sin nota, sin votantes, sin episodios, sin puesto.
const SPARSE = { ...FULL, malId: 2, title: 'Anime nuevo', titleEnglish: '', score: null, episodes: null, rank: null, durationMinutes: null }
const LONG_URL = `https://example.com/${'a'.repeat(300)}`
const PAGE = (items) => ({ items, pagination: { page: 1, lastPage: null, hasNextPage: false } })

function setup(path, { lang = 'es', anime = FULL } = {}) {
  localStorage.setItem(LANGUAGE_STORAGE_KEY, lang)
  const fetchMock = stubFetch((url) => {
    const p = url.replace(/^\/api/, '')
    if (p === '/auth/me') return response({ error: 'Necesitas iniciar sesión' }, { status: 401 })
    if (p === `/anime/${anime.malId}`) return response({ anime })
    if (p.startsWith(`/anime/${anime.malId}/news`)) return response({ items: [] })
    if (p.startsWith('/anime/season') || p.startsWith('/anime/top') || p.startsWith('/anime/browse') || p.startsWith('/anime/search')) return response(PAGE([FULL, SPARSE]))
    if (p.startsWith('/news')) return response({ items: [], pagination: { page: 1, lastPage: 1, hasNextPage: false } })
    return response({ error: `sin simular: ${url}` }, { status: 500 })
  })
  render(
    <LanguageProvider>
      <MemoryRouter initialEntries={[path]}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </MemoryRouter>
    </LanguageProvider>,
  )
  return fetchMock
}

beforeEach(() => {
  localStorage.clear()
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  if (!window.matchMedia) {
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  }
})
afterEach(() => localStorage.clear())

describe('textos sin MyAnimeList (C-11)', () => {
  it('los valores acordados en es y en', () => {
    expect(es['detail.onMal']).toBe('Puntuación')
    expect(en['detail.onMal']).toBe('Score')
    expect(es['detail.synopsisSource']).toBe('Sinopsis original (en inglés).')
    expect(en['detail.synopsisSource']).toBe('Original synopsis.')
    expect(es['explore.topSubtitle']).toBe('Los mejor puntuados.')
    expect(en['explore.topSubtitle']).toBe('The highest rated.')
  })

  it('ningún texto de los diccionarios nombra MyAnimeList', () => {
    for (const [name, dict] of [['es', es], ['en', en]]) {
      const hits = Object.entries(dict).filter(([, v]) => typeof v === 'string' && /MyAnimeList|\bMAL\b/.test(v))
      expect(hits, name).toEqual([])
    }
  })

  it.each(['es', 'en'])('%s: ni la ficha ni Explorar muestran «MyAnimeList»', async (lang) => {
    const dict = lang === 'es' ? es : en
    setup('/anime/1', { lang })
    await screen.findByRole('heading', { level: 1, name: /Cowboy Bebop/ })
    expect(screen.getByText(dict['detail.onMal'])).toBeTruthy()
    expect(screen.getByText(dict['detail.synopsisSource'])).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/MyAnimeList/)
  })
})

describe('ficha con datos que AniList deja vacíos (C-11)', () => {
  it.each(['es', 'en'])('%s: sin nota → «Sin puntuación todavía», episodios «Desconocido», sin puesto y sin «null»', async (lang) => {
    const dict = lang === 'es' ? es : en
    setup('/anime/2', { lang, anime: SPARSE })
    await screen.findByRole('heading', { level: 1, name: /Anime nuevo/ })
    expect(screen.getByText(dict['detail.noScore'])).toBeTruthy()
    const facts = document.querySelector('dl.facts')
    const row = [...facts.querySelectorAll('div')].find((d) => d.querySelector('dt')?.textContent === dict['detail.episodes'])
    expect(within(row).getByText(dict['detail.unknown'])).toBeTruthy()
    expect(within(facts).queryByText(dict['detail.rank'])).toBeNull()
    expect(document.body.textContent).not.toMatch(/\bnull\b|\bundefined\b|NaN/)
  })

  it('con nota: se muestra con un decimal y sin votantes (scoredBy null no rompe nada)', async () => {
    setup('/anime/1')
    await screen.findByRole('heading', { level: 1, name: /Cowboy Bebop/ })
    expect(document.querySelector('.anime-mal-score').textContent).toMatch(/8,6/)
    expect(document.body.textContent).not.toMatch(/\bnull\b|\bundefined\b|NaN/)
  })

  // La regla CSS (overflow-wrap: anywhere) se comprueba en synopsisWrap.test.js (entorno node: aquí el
  // CSS llega vacío) y el resultado real a 375 px en el E2E.
  it('una sinopsis con un enlace larguísimo sin espacios se pinta entera, con su clase .synopsis', async () => {
    setup('/anime/1', { anime: { ...FULL, synopsis: `Ver ${LONG_URL}\nSegunda línea.` } })
    const p = await screen.findByText((_, el) => el?.classList?.contains('synopsis'))
    expect(p.tagName).toBe('P')
    expect(p.textContent).toContain(LONG_URL)
  })
})

describe('tarjetas del catálogo con nota o episodios nulos (C-11)', () => {
  it.each([['Explorar', '/'], ['búsqueda (visitante)', '/buscar?q=anime']])('%s: la tarjeta sin datos no muestra «null» ni NaN', async (_name, path) => {
    setup(path)
    expect((await screen.findAllByText('Anime nuevo')).length).toBeGreaterThan(0)
    expect(document.body.textContent).not.toMatch(/\bnull\b|\bundefined\b|NaN/)
  })
})
