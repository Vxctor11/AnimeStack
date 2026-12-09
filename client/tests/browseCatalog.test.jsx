// FRONT (ronda 18, C-18): «Catálogo» como pestaña principal de la portada, con filtros y orden.
// La URL es la fuente de verdad (orden, tipo, estado, anio, generos, pagina); la API es /anime/browse.
import { useEffect } from 'react'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import ExplorePage from '../src/pages/ExplorePage.jsx'
import { AuthProvider } from '../src/context/AuthContext.jsx'
import { LanguageProvider } from '../src/context/LanguageContext.jsx'
import { LANGUAGE_STORAGE_KEY } from '../src/i18n/language.js'
import { DEFAULT_SORT, browseEndpoint, hasBrowseFilters, parseBrowse, withFilters, yearOptions } from '../src/lib/browse.js'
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
const select = (name) => screen.getByRole('combobox', { name })

beforeEach(() => localStorage.clear())
afterEach(() => localStorage.clear())

describe('lib/browse: la URL ↔ la API', () => {
  const P = (s) => new URLSearchParams(s)
  it('sin parámetros: todo por defecto y /anime/browse sin query', () => {
    const f = parseBrowse(P(''))
    expect(f).toEqual({ sort: DEFAULT_SORT, format: null, status: null, year: null, genres: [] })
    expect(hasBrowseFilters(f)).toBe(false)
    expect(browseEndpoint(f)).toBe('/anime/browse')
  })

  it('orden→sort, tipo→format, estado→status, anio→year, generos→genres', () => {
    const f = parseBrowse(P('orden=score&tipo=movie&estado=airing&anio=2020&generos=action,Drama'))
    expect(browseEndpoint(f)).toBe('/anime/browse?sort=score&format=movie&status=airing&year=2020&genres=Action,Drama')
    expect(hasBrowseFilters(f)).toBe(true)
  })

  it('valores inválidos se ignoran (nunca llegan a la API)', () => {
    const f = parseBrowse(P('orden=x&tipo=y&estado=z&anio=1800&generos=Foo,Hentai'))
    expect(browseEndpoint(f)).toBe('/anime/browse')
    expect(parseBrowse(P('anio=abc')).year).toBeNull()
    expect(parseBrowse(P('generos=Action,Drama,Comedy,Mecha')).genres).toEqual(['Action', 'Drama', 'Comedy'])
  })

  it('withFilters: quita lo vacío o por defecto y vuelve a la página 1', () => {
    expect(withFilters(P('orden=score&pagina=3'), { orden: 'popularity' }).toString()).toBe('')
    expect(withFilters(P('pagina=3'), { tipo: 'tv' }).toString()).toBe('tipo=tv')
    expect(withFilters(P('generos=Action'), { generos: [] }).toString()).toBe('')
    expect(withFilters(P(''), { generos: ['Action', 'Drama'] }).toString()).toBe('generos=Action%2CDrama')
  })

  it('años: del actual + 1 a 1960', () => {
    const years = yearOptions(new Date('2026-12-09'))
    expect(years[0]).toBe(2027)
    expect(years.at(-1)).toBe(1960)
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

  it('De temporada y Top: sin barra de filtros y con su propio endpoint', async () => {
    setup('/?vista=temporada')
    await screen.findByRole('heading', { level: 1, name: es['explore.seasonTitle'] })
    expect(screen.queryByRole('group', { name: es['filters.label'] })).toBeNull()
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

describe('barra de filtros ↔ URL', () => {
  it('cuatro desplegables con opciones por defecto y sin «Limpiar filtros»', async () => {
    setup('/')
    await screen.findByText('Cowboy Bebop')
    for (const name of ['Orden', 'Tipo', 'Estado', 'Año']) expect(select(name)).toBeTruthy()
    expect(select('Orden').value).toBe('popularity')
    expect(Array.from(select('Orden').options).map((o) => o.textContent)).toEqual(['Popularidad', 'Mejor puntuados', 'Más recientes', 'A–Z'])
    expect(Array.from(select('Tipo').options).map((o) => o.textContent)).toEqual(['Todos', 'TV', 'Película', 'OVA', 'ONA', 'Especial'])
    expect(Array.from(select('Estado').options).map((o) => o.textContent)).toEqual(['Todos', 'En emisión', 'Finalizado', 'Próximamente'])
    const years = Array.from(select('Año').options)
    expect(years[0].textContent).toBe('Todos')
    expect(years.at(-1).textContent).toBe('1960')
    expect(screen.queryByRole('button', { name: 'Limpiar filtros' })).toBeNull()
  })

  it('cada filtro escribe su parámetro y pide la API con el mapeo correcto', async () => {
    const user = userEvent.setup()
    setup('/')
    await screen.findByText('Cowboy Bebop')
    await user.selectOptions(select('Orden'), 'score')
    await waitFor(() => expect(seen.path).toBe('/?orden=score'))
    await waitFor(() => expect(lastBrowse()).toBe('/anime/browse?sort=score&page=1'))
    await user.selectOptions(select('Tipo'), 'movie')
    await user.selectOptions(select('Estado'), 'airing')
    await user.selectOptions(select('Año'), '2020')
    await waitFor(() => expect(seen.path).toBe('/?orden=score&tipo=movie&estado=airing&anio=2020'))
    await waitFor(() => expect(lastBrowse()).toBe('/anime/browse?sort=score&format=movie&status=airing&year=2020&page=1'))
  })

  it('volver al valor por defecto quita el parámetro de la URL', async () => {
    const user = userEvent.setup()
    setup('/?orden=score&tipo=tv')
    await screen.findByText('Cowboy Bebop')
    expect(select('Orden').value).toBe('score')
    expect(select('Tipo').value).toBe('tv')
    await user.selectOptions(select('Orden'), 'popularity')
    await waitFor(() => expect(seen.path).toBe('/?tipo=tv'))
  })

  it('cambiar un filtro vuelve a la página 1', async () => {
    const user = userEvent.setup()
    setup('/?pagina=3&tipo=tv', { handler: (p) => (p.startsWith('/anime/browse') ? response(PAGE([ITEM], { page: 3, hasNextPage: true })) : null) })
    await screen.findByText('Cowboy Bebop')
    await user.selectOptions(select('Estado'), 'finished')
    await waitFor(() => expect(seen.path).toBe('/?tipo=tv&estado=finished'))
  })

  it('«Limpiar filtros» solo aparece con algún filtro y los quita todos (también los géneros)', async () => {
    const user = userEvent.setup()
    setup('/?orden=title&anio=2001&generos=Action')
    await screen.findByText('Cowboy Bebop')
    await user.click(screen.getByRole('button', { name: 'Limpiar filtros' }))
    await waitFor(() => expect(seen.path).toBe('/'))
    expect(screen.queryByRole('button', { name: 'Limpiar filtros' })).toBeNull()
    await waitFor(() => expect(lastBrowse()).toBe('/anime/browse?page=1'))
  })

  it('el valor de la URL se refleja en los desplegables (compartir el enlace)', async () => {
    setup('/?orden=recent&tipo=ova&estado=upcoming&anio=1999')
    await screen.findByText('Cowboy Bebop')
    expect([select('Orden').value, select('Tipo').value, select('Estado').value, select('Año').value]).toEqual(['recent', 'ova', 'upcoming', '1999'])
    expect(lastBrowse()).toBe('/anime/browse?sort=recent&format=ova&status=upcoming&year=1999&page=1')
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

  it('conserva los demás filtros y vuelve a la página 1', async () => {
    const user = userEvent.setup()
    setup('/?tipo=tv&pagina=2')
    await screen.findByText('Cowboy Bebop')
    await user.click(chips().getByRole('button', { name: 'Drama' }))
    await waitFor(() => expect(seen.path).toBe('/?tipo=tv&generos=Drama'))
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
    setup('/?generos=Action&orden=score')
    await screen.findByText('Cowboy Bebop')
    await user.click(chips().getByRole('button', { name: 'Todos' }))
    await waitFor(() => expect(seen.path).toBe('/?orden=score'))
    const before = fetchMock.mock.calls.length
    await user.click(chips().getByRole('button', { name: 'Todos' }))
    expect(seen.path).toBe('/?orden=score')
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
    setup('/?tipo=special', { handler: (p) => (p.startsWith('/anime/browse') && p.includes('format=special') ? response(PAGE([])) : null) })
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
    setup('/?tipo=tv', { handler: (p) => (p.startsWith('/anime/browse') ? response({ error: 'x' }, { status: 501 }) : null) })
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
  it('es y en tienen las mismas claves nuevas', () => {
    for (const key of Object.keys(es).filter((k) => k.startsWith('filters.') || k.startsWith('explore.catalog'))) expect(en[key], key).toBeTruthy()
    expect(Object.keys(en).sort()).toEqual(Object.keys(es).sort())
  })
})
