// QA-33 / QA-34: filtro por géneros (contrato C-16; FRONT-27 y FRONT-28). Desde FRONT-28 el filtro es
// una fila de chips debajo de la barra («Todos» + 18 géneros). El estado vive en la URL: cada toque
// navega a /buscar?q=…&generos=…. Pruebas de la fila (GenreChips), de la barra con la URL, de la página
// de resultados (subtítulos, 501) y del saneado de la URL. Textos desde es.js; idioma fijado en español.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import SearchBar from '../src/components/SearchBar.jsx'
import SearchPage from '../src/pages/SearchPage.jsx'
import { LanguageProvider } from '../src/context/LanguageContext.jsx'
import { LANGUAGE_STORAGE_KEY } from '../src/i18n/language.js'
import es from '../src/i18n/es.js'
import { GENRES, MAX_GENRES, parseGenres, searchPath } from '../src/lib/genres.js'
import { response, stubFetch } from './helpers.js'

const ANIME = (malId, title) => ({
  malId,
  title,
  titleEnglish: title,
  imageUrl: null,
  type: 'TV',
  episodes: 12,
  score: 8,
  year: 2000,
  airingStatus: 'finished',
  genres: ['Action'],
})
const PAGE = (items) => ({ items, pagination: { page: 1, lastPage: 1, hasNextPage: false } })

// Muestra la ruta actual (pathname y search) para comprobar la URL que generan los chips.
function LocationProbe() {
  const loc = useLocation()
  return (
    <output data-testid="loc" data-path={loc.pathname} data-search={loc.search}>
      {loc.pathname}
      {loc.search}
    </output>
  )
}

// Una sola ruta: la barra y la fila leen la URL que cambia al tocar.
function renderAt(path) {
  const user = userEvent.setup()
  render(
    <LanguageProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route
            path="*"
            element={
              <>
                <SearchBar />
                <LocationProbe />
              </>
            }
          />
        </Routes>
      </MemoryRouter>
    </LanguageProvider>,
  )
  return { user }
}

const loc = () => screen.getByTestId('loc').getAttribute('data-search')
const locPath = () => screen.getByTestId('loc').getAttribute('data-path')
const row = () => screen.getByRole('group', { name: es['search.genres'] })
const chip = (name) => within(row()).getByRole('button', { name, exact: true })
const pressedNames = () =>
  within(row())
    .getAllByRole('button')
    .filter((b) => b.getAttribute('aria-pressed') === 'true')
    .map((b) => b.textContent)
const maxStatus = () => screen.getByText(es['search.genresMax'].replace('{count}', String(MAX_GENRES)))

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem(LANGUAGE_STORAGE_KEY, 'es')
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
  stubFetch(() => response(PAGE([])))
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  localStorage.clear()
})

describe('lib/genres: lista fija y saneado (C-16)', () => {
  it('son 18 géneros, sin Hentai, con el máximo de 3', () => {
    expect(GENRES).toHaveLength(18)
    expect(GENRES).not.toContain('Hentai')
    expect(MAX_GENRES).toBe(3)
  })

  it('parseGenres: mayúsculas al nombre exacto, sin repetir, sin desconocidos y máximo 3', () => {
    expect(parseGenres('action,DRAMA,sci-fi')).toEqual(['Action', 'Drama', 'Sci-Fi'])
    expect(parseGenres('Action,action,Foo,Hentai')).toEqual(['Action'])
    expect(parseGenres('Action,Drama,Comedy,Romance')).toEqual(['Action', 'Drama', 'Comedy'])
    expect(parseGenres('Slice of Life')).toEqual(['Slice of Life'])
    expect(parseGenres('')).toEqual([])
    expect(parseGenres(undefined)).toEqual([])
  })

  it('searchPath: cada parámetro solo si tiene valor y las comas van tal cual', () => {
    expect(searchPath('', [])).toBe('/buscar')
    expect(searchPath('bebop', [])).toBe('/buscar?q=bebop')
    expect(searchPath('', ['Action', 'Drama'])).toBe('/buscar?generos=Action,Drama')
    expect(searchPath('a b', ['Sci-Fi'])).toBe('/buscar?q=a%20b&generos=Sci-Fi')
  })
})

describe('GenreChips: la fila', () => {
  it('«Todos» aparece activo al inicio y el grupo «Géneros» tiene 19 botones (Todos + 18)', () => {
    renderAt('/buscar')
    expect(row()).toBeTruthy()
    const buttons = within(row()).getAllByRole('button')
    expect(buttons).toHaveLength(19)
    expect(buttons.map((b) => b.textContent)).toEqual([es['search.genresAll'], ...GENRES])
    expect(pressedNames()).toEqual([es['search.genresAll']])
  })

  it('el chip elegido usa aria-pressed=true; los demás false', async () => {
    const { user } = renderAt('/buscar?generos=Action')
    expect(chip('Action').getAttribute('aria-pressed')).toBe('true')
    expect(chip('Drama').getAttribute('aria-pressed')).toBe('false')
    expect(chip(es['search.genresAll']).getAttribute('aria-pressed')).toBe('false')
    await user.click(chip('Drama'))
    expect(chip('Drama').getAttribute('aria-pressed')).toBe('true')
  })

  it('un toque en un género navega a /buscar?generos=X', async () => {
    const { user } = renderAt('/buscar')
    await user.click(chip('Action'))
    expect(locPath()).toBe('/buscar')
    expect(loc()).toBe('?generos=Action')
    expect(chip('Action').getAttribute('aria-pressed')).toBe('true')
    expect(chip(es['search.genresAll']).getAttribute('aria-pressed')).toBe('false')
  })

  it('con q en la URL, un toque conserva q: /buscar?q=…&generos=X', async () => {
    const { user } = renderAt('/buscar?q=bebop')
    await user.click(chip('Action'))
    expect(loc()).toBe('?q=bebop&generos=Action')
  })

  it('tocar otro género agrega con lógica Y; tocarlo de nuevo lo quita', async () => {
    const { user } = renderAt('/buscar?generos=Action')
    await user.click(chip('Drama'))
    expect(loc()).toBe('?generos=Action,Drama')
    expect(pressedNames()).toEqual(['Action', 'Drama'])
    await user.click(chip('Action'))
    expect(loc()).toBe('?generos=Drama')
    expect(pressedNames()).toEqual(['Drama'])
  })

  it('quitar el último género con q va a /buscar?q=…', async () => {
    const { user } = renderAt('/buscar?q=bebop&generos=Drama')
    await user.click(chip('Drama'))
    expect(locPath()).toBe('/buscar')
    expect(loc()).toBe('?q=bebop')
  })

  it('quitar el último género sin q va a /buscar sin parámetros', async () => {
    const { user } = renderAt('/buscar?generos=Drama')
    await user.click(chip('Drama'))
    expect(locPath()).toBe('/buscar')
    expect(loc()).toBe('')
    expect(pressedNames()).toEqual([es['search.genresAll']])
  })

  it('con 3 elegidos, los demás quedan disabled, los elegidos siguen activos y sale «Máximo 3 géneros»', async () => {
    const { user } = renderAt('/buscar?generos=Action,Drama,Comedy')
    expect(pressedNames()).toEqual(['Action', 'Comedy', 'Drama'])
    expect(chip('Adventure').disabled).toBe(true)
    expect(chip('Sci-Fi').disabled).toBe(true)
    expect(chip('Action').disabled).toBe(false)
    expect(chip('Drama').disabled).toBe(false)
    expect(maxStatus().getAttribute('role')).toBe('status')
    // Quitar uno vuelve a habilitar la fila y quita el aviso.
    await user.click(chip('Comedy'))
    expect(chip('Adventure').disabled).toBe(false)
    expect(screen.queryByText(es['search.genresMax'].replace('{count}', '3'))).toBeNull()
  })

  it('con menos de 3 no hay aviso y ningún chip está deshabilitado', () => {
    renderAt('/buscar?generos=Action,Drama')
    expect(screen.queryByText(es['search.genresMax'].replace('{count}', '3'))).toBeNull()
    expect(within(row()).getAllByRole('button').some((b) => b.disabled)).toBe(false)
  })

  it('«Todos» limpia la selección y conserva q', async () => {
    const { user } = renderAt('/buscar?q=bebop&generos=Action,Drama')
    await user.click(chip(es['search.genresAll']))
    expect(loc()).toBe('?q=bebop')
    expect(pressedNames()).toEqual([es['search.genresAll']])
  })

  it('«Todos» sin q y sin géneros va a /buscar sin parámetros', async () => {
    const { user } = renderAt('/buscar?generos=Action')
    await user.click(chip(es['search.genresAll']))
    expect(locPath()).toBe('/buscar')
    expect(loc()).toBe('')
  })

  it('en inglés el chip de «Todos» dice «All» y el grupo «Genres»', () => {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'en')
    renderAt('/buscar')
    expect(screen.getByRole('group', { name: 'Genres' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'All', exact: true }).getAttribute('aria-pressed')).toBe('true')
  })
})

describe('SearchBar con la fila', () => {
  it('buscar texto conserva los géneros de la URL: /buscar?q=naruto&generos=Action', async () => {
    const { user } = renderAt('/buscar?generos=Action')
    await user.type(screen.getByRole('combobox'), 'naruto')
    await user.click(screen.getByRole('button', { name: es['search.submit'] }))
    expect(loc()).toBe('?q=naruto&generos=Action')
  })

  it('con géneros y sin texto, «Buscar» también busca', async () => {
    const { user } = renderAt('/buscar')
    await user.click(chip('Mecha'))
    await user.click(screen.getByRole('button', { name: es['search.submit'] }))
    expect(loc()).toBe('?generos=Mecha')
    expect(screen.queryByText(es['search.required'])).toBeNull()
  })

  it('sin texto ni géneros, buscar muestra «Escribe el nombre de un anime» y no navega', async () => {
    const { user } = renderAt('/buscar')
    await user.click(screen.getByRole('button', { name: es['search.submit'] }))
    expect(screen.getByText(es['search.required'])).toBeTruthy()
    expect(loc()).toBe('')
  })

  it('no hay botón de filtro con icono ni panel: solo la fila', () => {
    renderAt('/buscar')
    expect(screen.queryByRole('button', { name: 'Filtrar por género' })).toBeNull()
    // Los botones del panel viejo («Ver resultados», «Limpiar») ya no existen.
    expect(screen.queryByRole('button', { name: 'Ver resultados' })).toBeNull()
    expect(screen.queryByRole('group', { name: 'Filtrar por género' })).toBeNull()
  })
})

describe('SearchPage: subtítulos, fila según la URL y 501', () => {
  // Página real con la API simulada: registra las URLs que pide el catálogo.
  function renderPage(path, reply = () => response(PAGE([ANIME(1, 'Cowboy Bebop')]))) {
    const fetchMock = stubFetch((url) => {
      if (url.startsWith('/api/anime/search')) return reply(url)
      return response({ error: 'sin simular' }, { status: 500 })
    })
    window.history.replaceState(null, '', path)
    render(
      <LanguageProvider>
        <MemoryRouter initialEntries={[path]}>
          <SearchPage />
        </MemoryRouter>
      </LanguageProvider>,
    )
    const searches = () => fetchMock.mock.calls.map(([u]) => u).filter((u) => u.startsWith('/api/anime/search'))
    return { searches }
  }

  it('pide /anime/search con genres (sin q) y muestra el subtítulo «Animes de …»', async () => {
    const { searches } = renderPage('/buscar?generos=Action,Drama')
    await screen.findByText('Cowboy Bebop')
    expect(searches()).toEqual(['/api/anime/search?genres=Action,Drama&page=1'])
    expect(screen.getByText(es['search.animesOf'].replace('{genres}', 'Action + Drama'))).toBeTruthy()
  })

  it('q y géneros: subtítulo «Resultados para … en …» y la petición lleva los dos', async () => {
    const { searches } = renderPage('/buscar?q=bebop&generos=Action')
    await screen.findByText('Cowboy Bebop')
    expect(searches()).toEqual(['/api/anime/search?q=bebop&genres=Action&page=1'])
    expect(screen.getByText(es['search.resultsForWithGenres'].replace('{query}', 'bebop').replace('{genres}', 'Action'))).toBeTruthy()
  })

  it('la fila refleja los géneros de la URL (solo Action pulsado)', async () => {
    renderPage('/buscar?generos=Action')
    await screen.findByText('Cowboy Bebop')
    expect(within(row()).getByRole('button', { name: 'Action', exact: true }).getAttribute('aria-pressed')).toBe('true')
    expect(within(row()).getByRole('button', { name: 'Drama', exact: true }).getAttribute('aria-pressed')).toBe('false')
  })

  it('una URL con géneros inventados o repetidos se sanea: la fila solo marca Action', async () => {
    const { searches } = renderPage('/buscar?generos=Foo,action,Action,Hentai')
    await screen.findByText('Cowboy Bebop')
    expect(searches()).toEqual(['/api/anime/search?genres=Action&page=1'])
    expect(pressedNames()).toEqual(['Action'])
  })

  it('más de 3 géneros en la URL: se quedan los 3 primeros', async () => {
    const { searches } = renderPage('/buscar?generos=Action,Drama,Comedy,Romance')
    await screen.findByText('Cowboy Bebop')
    expect(searches()).toEqual(['/api/anime/search?genres=Action,Drama,Comedy&page=1'])
  })

  it('501 del proveedor: muestra el aviso de género no disponible (y no «Reintentar»)', async () => {
    renderPage('/buscar?generos=Action', () => response({ error: 'x' }, { status: 501 }))
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain(es['search.genresUnavailable'])
    expect(within(alert).queryByRole('button', { name: es['common.retry'] })).toBeNull()
  })

  it('sin q ni géneros: pide escribir un anime y no llama al catálogo', async () => {
    const { searches } = renderPage('/buscar')
    expect(await screen.findByText(es['search.prompt'])).toBeTruthy()
    expect(searches()).toEqual([])
  })
})
