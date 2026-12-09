// FRONT (ronda 18, C-18 con el ajuste «sin desplegables»): «Catálogo» como pestaña principal de la portada,
// por popularidad y filtrable solo por los chips de género. La URL es la fuente de verdad (generos, pagina);
// la API es /anime/browse. Los parámetros viejos (orden, tipo, estado, anio) se ignoran.
import { useEffect } from 'react'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import ExplorePage from '../src/pages/ExplorePage.jsx'
import { AuthProvider } from '../src/context/AuthContext.jsx'
import { LanguageProvider } from '../src/context/LanguageContext.jsx'
import { LANGUAGE_STORAGE_KEY } from '../src/i18n/language.js'
import { browseEndpoint, hasBrowseFilters, parseBrowse, withFilters } from '../src/lib/browse.js'
import es from '../src/i18n/es.js'
import en from '../src/i18n/en.js'
import { response, stubFetch } from './helpers.js'

const ITEM = { malId: 1, title: 'Cowboy Bebop', titleEnglish: null, imageUrl: null, type: 'TV', episodes: 26, score: 8.6, year: 1998, airingStatus: 'finished', airing: false, status: 'Finished', genres: [] }
const PAGE = (items = [ITEM], extra = {}) => ({ items, pagination: { page: 1, lastPage: null, hasNextPage: false, ...extra } })

let fetchMock
const seen = { path: '' }
function Probe() {
  const l = useLocation()
  // Se lee con seen.path en las comprobaciones; la sonda solo anota la ruta actual.
  useEffect(() => {
    seen.path = `${l.pathname}${l.search}`
  })
  return null
}

function setup(path = '/', { handler, lang = 'es' } = {}) {
  localStorage.setItem(LANGUAGE_STORAGE_KEY, lang)
  fetchMock = stubFetch((url) => {
    const p = url.replace(/^\/api/, '')
    if (p === '/auth/me') return response({ error: 'Necesitas iniciar sesión' }, { status: 401 })
    const custom = handler?.(p)
    if (custom) return custom
    if (p.startsWith('/news')) return response({ items: [], pagination: { page: 1, lastPage: 1, hasNextPage: false } })
    return response(PAGE())
  })
  render(
    <LanguageProvider>
      <MemoryRouter initialEntries={[path]}>
        <AuthProvider>
          <ExplorePage />
          <Probe />
        </AuthProvider>
      </MemoryRouter>
    </LanguageProvider>,
  )
}
const apiUrls = () => fetchMock.mock.calls.map(([u]) => u.replace(/^\/api/, ''))
const lastBrowse = () => apiUrls().filter((u) => u.startsWith('/anime/browse')).at(-1)

beforeEach(() => localStorage.clear())
afterEach(() => localStorage.clear())

describe('lib/browse: la URL ↔ la API', () => {
  const P = (s) => new URLSearchParams(s)
  it('sin parámetros: sin géneros y /anime/browse sin query', () => {
    const f = parseBrowse(P(''))
    expect(f).toEqual({ genres: [] })
    expect(hasBrowseFilters(f)).toBe(false)
    expect(browseEndpoint(f)).toBe('/anime/browse')
  })

  it('generos→genres, con los nombres exactos', () => {
    const f = parseBrowse(P('generos=action,Drama'))
    expect(browseEndpoint(f)).toBe('/anime/browse?genres=Action,Drama')
    expect(hasBrowseFilters(f)).toBe(true)
  })

  it('los parámetros viejos (orden, tipo, estado, anio) se ignoran y no llegan a la API', () => {
    const f = parseBrowse(P('orden=score&tipo=tv&estado=airing&anio=2020'))
    expect(f).toEqual({ genres: [] })
    expect(browseEndpoint(f)).toBe('/anime/browse')
    expect(browseEndpoint(parseBrowse(P('orden=score&generos=Action')))).toBe('/anime/browse?genres=Action')
  })

  it('géneros inválidos, repetidos o de más se saneen', () => {
    expect(parseBrowse(P('generos=Foo,Hentai')).genres).toEqual([])
    expect(parseBrowse(P('generos=Action,Drama,Comedy,Mecha')).genres).toEqual(['Action', 'Drama', 'Comedy'])
    expect(parseBrowse(P('generos=Action,action')).genres).toEqual(['Action'])
  })

  it('withFilters: quita lo vacío, limpia los parámetros viejos y vuelve a la página 1', () => {
    expect(withFilters(P('generos=Action&pagina=3'), { generos: [] }).toString()).toBe('')
    expect(withFilters(P('pagina=3'), { generos: ['Action', 'Drama'] }).toString()).toBe('generos=Action%2CDrama')
    expect(withFilters(P('orden=score&tipo=tv&estado=airing&anio=2020&generos=Action'), { generos: ['Drama'] }).toString()).toBe('generos=Drama')
    expect(withFilters(P('vista=temporada'), { vista: null }).toString()).toBe('')
  })
})

describe('pestañas', () => {
  it('por defecto: Catálogo activo, título de catálogo y /anime/browse sin parámetros', async () => {
    setup('/')
    expect(await screen.findByRole('heading', { level: 1, name: es['explore.catalogTitle'] })).toBeTruthy()
    const tabs = within(screen.getByRole('navigation', { name: es['explore.sections'] }))
    expect(tabs.getAllByRole('link').map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['Catálogo', '/'],
      ['De temporada', '/?vista=temporada'],
      ['Top de siempre', '/?vista=top'],
    ])
    expect(tabs.getByRole('link', { name: 'Catálogo' }).getAttribute('aria-current')).toBe('page')
    await screen.findByText('Cowboy Bebop')
    expect(apiUrls()).toContain('/anime/browse?page=1')
    expect(apiUrls().some((u) => u.startsWith('/anime/season'))).toBe(false)
  })

  it('en inglés: Catalog · This season · All-time top', async () => {
    setup('/', { lang: 'en' })
    const tabs = within(await screen.findByRole('navigation', { name: en['explore.sections'] }))
    expect(tabs.getAllByRole('link').map((a) => a.textContent)).toEqual(['Catalog', 'This season', 'All-time top'])
    expect(screen.getByRole('heading', { level: 1, name: 'Anime catalog' })).toBeTruthy()
  })

  it('De temporada: con su propio endpoint y sin /anime/browse', async () => {
    setup('/?vista=temporada')
    await screen.findByRole('heading', { level: 1, name: es['explore.seasonTitle'] })
    await waitFor(() => expect(apiUrls()).toContain('/anime/season?page=1'))
    expect(apiUrls().some((u) => u.startsWith('/anime/browse'))).toBe(false)
  })

  it('un clic en De temporada cambia de pestaña', async () => {
    const user = userEvent.setup()
    setup('/')
    await user.click(await screen.findByRole('link', { name: 'De temporada' }))
    await waitFor(() => expect(seen.path).toBe('/?vista=temporada'))
    await waitFor(() => expect(apiUrls()).toContain('/anime/season?page=1'))
  })
})

describe('sin desplegables de filtros', () => {
  it('la portada no tiene comboboxes de filtro ni grupo «Filtros del catálogo»', async () => {
    setup('/')
    await screen.findByText('Cowboy Bebop')
    for (const name of ['Orden', 'Tipo', 'Estado', 'Año']) expect(screen.queryByRole('combobox', { name })).toBeNull()
    expect(screen.queryByRole('group', { name: /filtros del catálogo|catalog filters/i })).toBeNull()
    // el único combobox es el del buscador
    expect(screen.getAllByRole('combobox').map((c) => c.getAttribute('type'))).toEqual(['search'])
  })

  it('«?orden=score&tipo=tv» (URL vieja) se ignora: pide /anime/browse sin parámetros y la URL no cambia', async () => {
    setup('/?orden=score&tipo=tv&estado=airing&anio=2020')
    await screen.findByText('Cowboy Bebop')
    expect(apiUrls().filter((u) => u.startsWith('/anime/browse'))).toEqual(['/anime/browse?page=1'])
    expect(seen.path).toBe('/?orden=score&tipo=tv&estado=airing&anio=2020')
    expect(screen.queryByRole('button', { name: 'Limpiar filtros' })).toBeNull()
  })

  it('subtítulo del catálogo: más populares primero (es y en)', async () => {
    setup('/')
    expect(await screen.findByText(es['explore.catalogSubtitle'])).toBeTruthy()
    expect(es['explore.catalogSubtitle']).toBe('Todos los animes, de los más populares a los menos.')
    expect(en['explore.catalogSubtitle']).toBe('Every anime, most popular first.')
  })
})

describe('chips de género en la portada (modo filtro)', () => {
  const chips = () => within(screen.getByRole('group', { name: es['search.genres'] }))

  it('un toque pone generos en «/» y no va a /buscar', async () => {
    const user = userEvent.setup()
    setup('/')
    await screen.findByText('Cowboy Bebop')
    await user.click(chips().getByRole('button', { name: 'Action' }))
    await waitFor(() => expect(seen.path).toBe('/?generos=Action'))
    await waitFor(() => expect(lastBrowse()).toBe('/anime/browse?genres=Action&page=1'))
    expect(chips().getByRole('button', { name: 'Action' }).getAttribute('aria-pressed')).toBe('true')
    expect(chips().getByRole('button', { name: 'Todos' }).getAttribute('aria-pressed')).toBe('false')
  })

  it('vuelve a la página 1 y limpia los parámetros viejos de la URL', async () => {
    const user = userEvent.setup()
    setup('/?tipo=tv&orden=score&pagina=2')
    await screen.findByText('Cowboy Bebop')
    await user.click(chips().getByRole('button', { name: 'Drama' }))
    await waitFor(() => expect(seen.path).toBe('/?generos=Drama'))
    await waitFor(() => expect(lastBrowse()).toBe('/anime/browse?genres=Drama&page=1'))
  })

  it('dos géneros: Y, en el orden elegido', async () => {
    const user = userEvent.setup()
    setup('/')
    await screen.findByText('Cowboy Bebop')
    await user.click(chips().getByRole('button', { name: 'Action' }))
    await user.click(chips().getByRole('button', { name: 'Drama' }))
    await waitFor(() => expect(seen.path).toBe('/?generos=Action,Drama'))
    await waitFor(() => expect(lastBrowse()).toBe('/anime/browse?genres=Action,Drama&page=1'))
  })

  it('desde De temporada salta a Catálogo', async () => {
    const user = userEvent.setup()
    setup('/?vista=temporada')
    await screen.findByRole('heading', { level: 1, name: es['explore.seasonTitle'] })
    await user.click(chips().getByRole('button', { name: 'Comedy' }))
    await waitFor(() => expect(seen.path).toBe('/?generos=Comedy'))
    expect(await screen.findByRole('heading', { level: 1, name: es['explore.catalogTitle'] })).toBeTruthy()
  })

  it('máximo 3: los demás quedan deshabilitados y sale el aviso; quitar uno los libera', async () => {
    const user = userEvent.setup()
    setup('/?generos=Action,Drama,Comedy')
    await screen.findByText('Cowboy Bebop')
    expect(chips().getByRole('button', { name: 'Mecha' }).disabled).toBe(true)
    expect(screen.getByText(es['search.genresMax'].replace('{count}', '3'))).toBeTruthy()
    await user.click(chips().getByRole('button', { name: 'Drama' }))
    await waitFor(() => expect(seen.path).toBe('/?generos=Action,Comedy'))
    expect(chips().getByRole('button', { name: 'Mecha' }).disabled).toBe(false)
  })

  it('«Todos» quita los géneros; sin géneros no hace nada', async () => {
    const user = userEvent.setup()
    setup('/?generos=Action')
    await screen.findByText('Cowboy Bebop')
    await user.click(chips().getByRole('button', { name: 'Todos' }))
    await waitFor(() => expect(seen.path).toBe('/'))
    const before = fetchMock.mock.calls.length
    await user.click(chips().getByRole('button', { name: 'Todos' }))
    expect(seen.path).toBe('/')
    expect(fetchMock.mock.calls.length).toBe(before)
  })
})

describe('estados', () => {
  it('carga: esqueleto con el texto de carga', () => {
    setup('/', { handler: (p) => (p.startsWith('/anime/browse') ? new Promise(() => {}) : null) })
    expect(screen.getByText(es['catalog.loading'])).toBeTruthy()
  })

  it('error: mensaje y «Reintentar» que vuelve a pedir', async () => {
    const user = userEvent.setup()
    let fails = true
    setup('/', { handler: (p) => (p.startsWith('/anime/browse') && fails ? response({ error: 'Catálogo caído' }, { status: 502 }) : null) })
    expect(await screen.findByText('Catálogo caído')).toBeTruthy()
    fails = false
    await user.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('Cowboy Bebop')).toBeTruthy()
  })

  it('vacío con filtros: texto propio y «Limpiar filtros» dentro del vacío', async () => {
    const user = userEvent.setup()
    setup('/?generos=Mecha', { handler: (p) => (p.startsWith('/anime/browse') && p.includes('genres=Mecha') ? response(PAGE([])) : null) })
    expect(await screen.findByText(es['filters.empty'])).toBeTruthy()
    const empty = document.querySelector('.feedback-empty')
    await user.click(within(empty).getByRole('button', { name: 'Limpiar filtros' }))
    await waitFor(() => expect(seen.path).toBe('/'))
    expect(await screen.findByText('Cowboy Bebop')).toBeTruthy()
  })

  it('vacío sin filtros: el texto de siempre, sin botón de limpiar en el vacío', async () => {
    setup('/', { handler: (p) => (p.startsWith('/anime/browse') ? response(PAGE([])) : null) })
    expect(await screen.findByText(es['explore.emptyTitle'])).toBeTruthy()
    expect(document.querySelector('.feedback-empty button')).toBeNull()
  })

  it('501: mensaje propio de que el catálogo no está disponible (sin «Reintentar»)', async () => {
    setup('/?generos=Action', { handler: (p) => (p.startsWith('/anime/browse') ? response({ error: 'x' }, { status: 501 }) : null) })
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain(es['filters.unavailable'])
    expect(within(alert).queryByRole('button')).toBeNull()
  })

  it('el visitante ve el catálogo (la API es abierta) y no pide nada a /api/me/*', async () => {
    setup('/')
    await screen.findByText('Cowboy Bebop')
    expect(apiUrls().some((u) => u.startsWith('/me/'))).toBe(false)
  })
})

describe('textos', () => {
  it('es y en tienen las mismas claves y no quedan las de los desplegables', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(es).sort())
    for (const key of ['filters.label', 'filters.sort', 'filters.type', 'filters.status', 'filters.year', 'filters.all', 'filters.sort.score']) expect(es[key], key).toBeUndefined()
  })
})
