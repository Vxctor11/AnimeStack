// QA-33: filtro por géneros (contrato C-16; FRONT-27). Panel de la barra (SearchBar), URL que genera,
// página de resultados (SearchPage: chips activos, quitar con ×, subtítulos, 501) y saneado de la URL.
// Textos siempre desde es.js; el idioma se fija en español.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, waitFor, within, fireEvent } from '@testing-library/react'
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

// Muestra la ruta actual para comprobar la URL que genera la barra.
function LocationProbe() {
  const loc = useLocation()
  return (
    <output data-testid="loc" data-search={loc.search}>
      {loc.pathname}
      {loc.search}
    </output>
  )
}

function renderAt(path, ui = <SearchBar />) {
  const user = userEvent.setup()
  render(
    <LanguageProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/" element={ui} />
          <Route path="/buscar" element={<><SearchBar /><LocationProbe /></>} />
          <Route path="/buscar-ui" element={ui} />
        </Routes>
      </MemoryRouter>
    </LanguageProvider>,
  )
  return { user }
}

const loc = () => screen.getByTestId('loc').getAttribute('data-search')
const filterBtn = () => screen.getByRole('button', { name: es['search.filter'] })
const chip = (name) => screen.getByRole('button', { name })
const panel = () => screen.queryByRole('group', { name: es['search.genres'] })
const pressedNames = () =>
  screen.queryAllByRole('button').filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent)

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

describe('SearchBar: panel de géneros', () => {
  it('el icono es un botón con nombre, aria-expanded false y el panel cerrado', () => {
    renderAt('/')
    const btn = filterBtn()
    expect(btn.tagName).toBe('BUTTON')
    expect(btn.getAttribute('aria-expanded')).toBe('false')
    expect(btn.getAttribute('aria-controls')).toBeNull()
    expect(panel()).toBeNull()
  })

  it('al pulsar el icono se abre el panel con los 18 chips, aria-pressed false y aria-controls apuntando a él', async () => {
    const { user } = renderAt('/')
    await user.click(filterBtn())
    expect(filterBtn().getAttribute('aria-expanded')).toBe('true')
    const p = panel()
    expect(p).not.toBeNull()
    expect(filterBtn().getAttribute('aria-controls')).toBe(p.id)
    const chips = within(p).getAllByRole('button').filter((b) => GENRES.includes(b.textContent))
    expect(chips.map((c) => c.textContent)).toEqual(GENRES)
    expect(chips.every((c) => c.getAttribute('aria-pressed') === 'false')).toBe(true)
  })

  it('un chip elegido pasa a aria-pressed true y se puede quitar con otro clic', async () => {
    const { user } = renderAt('/')
    await user.click(filterBtn())
    await user.click(chip('Action'))
    expect(chip('Action').getAttribute('aria-pressed')).toBe('true')
    await user.click(chip('Action'))
    expect(chip('Action').getAttribute('aria-pressed')).toBe('false')
  })

  it('con 3 elegidos, los demás quedan deshabilitados, aparece el aviso y los elegidos siguen activos', async () => {
    const { user } = renderAt('/')
    await user.click(filterBtn())
    await user.click(chip('Action'))
    await user.click(chip('Drama'))
    await user.click(chip('Comedy'))
    // En el orden de la lista (no de elección): Action, Comedy, Drama.
    expect(pressedNames()).toEqual(['Action', 'Comedy', 'Drama'])
    expect(chip('Adventure').disabled).toBe(true)
    expect(chip('Sci-Fi').disabled).toBe(true)
    expect(chip('Action').disabled).toBe(false)
    expect(within(panel()).getByRole('status').textContent).toBe(es['search.genresMax'].replace('{count}', '3'))
    // Un chip deshabilitado no se elige aunque se pulse.
    await user.click(chip('Adventure')).catch(() => {})
    expect(pressedNames()).not.toContain('Adventure')
  })

  it('el contador en el icono y su texto oculto indican cuántos géneros hay elegidos', async () => {
    const { user } = renderAt('/')
    await user.click(filterBtn())
    expect(filterBtn().querySelector('.search-filter-count')).toBeNull()
    await user.click(chip('Action'))
    await user.click(chip('Drama'))
    expect(filterBtn().querySelector('.search-filter-count').textContent).toBe('2')
    const hidden = document.getElementById(filterBtn().getAttribute('aria-describedby'))
    expect(hidden.textContent).toBe(es['search.filterCount'].replace('{count}', '2'))
  })

  it('Escape cierra el panel y el foco vuelve al icono', async () => {
    const { user } = renderAt('/')
    await user.click(filterBtn())
    await user.click(chip('Action'))
    chip('Drama').focus()
    await user.keyboard('{Escape}')
    expect(panel()).toBeNull()
    expect(filterBtn().getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(filterBtn())
  })

  it('clic fuera cierra el panel y el foco vuelve al icono', async () => {
    const { user } = renderAt('/')
    await user.click(filterBtn())
    await user.click(document.body)
    await waitFor(() => expect(panel()).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(filterBtn()))
  })

  it('Limpiar vacía la selección (sin cerrar el panel)', async () => {
    const { user } = renderAt('/')
    await user.click(filterBtn())
    await user.click(chip('Action'))
    await user.click(screen.getByRole('button', { name: es['search.genresClear'] }))
    expect(pressedNames()).toEqual([])
    expect(panel()).not.toBeNull()
  })

  it('Ver resultados aplica: navega a /buscar?generos=… y cierra el panel', async () => {
    const { user } = renderAt('/')
    await user.click(filterBtn())
    await user.click(chip('Action'))
    await user.click(chip('Drama'))
    await user.click(screen.getByRole('button', { name: es['search.genresApply'] }))
    await waitFor(() => expect(screen.getByTestId('loc')).toBeTruthy())
    expect(loc()).toBe('?generos=Action,Drama')
    expect(panel()).toBeNull()
    // Al aplicar desde el panel, la barra se vuelve a montar y el foco vuelve al icono.
    await waitFor(() => expect(document.activeElement).toBe(filterBtn()))
  })

  it('solo con géneros, sin texto, sí se puede buscar (no sale el aviso de «Escribe…»)', async () => {
    const { user } = renderAt('/')
    await user.click(filterBtn())
    await user.click(chip('Mecha'))
    await user.click(screen.getByRole('button', { name: es['search.genresApply'] }))
    expect(loc()).toBe('?generos=Mecha')
    expect(screen.queryByText(es['search.required'])).toBeNull()
  })

  it('texto + géneros: la URL lleva q y generos', async () => {
    const { user } = renderAt('/')
    await user.type(screen.getByRole('combobox'), 'bebop')
    await user.click(filterBtn())
    await user.click(chip('Action'))
    await user.click(screen.getByRole('button', { name: es['search.genresApply'] }))
    expect(loc()).toBe('?q=bebop&generos=Action')
  })

  it('sin texto ni géneros, buscar muestra «Escribe el nombre de un anime» y no navega', async () => {
    const { user } = renderAt('/')
    await user.click(screen.getByRole('button', { name: es['search.submit'] }))
    expect(screen.getByText(es['search.required'])).toBeTruthy()
    expect(screen.queryByTestId('loc')).toBeNull()
  })

  it('con el panel abierto, Escape desde el campo de texto también lo cierra', async () => {
    const { user } = renderAt('/')
    await user.click(filterBtn())
    await user.click(screen.getByRole('combobox'))
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Escape' })
    expect(panel()).toBeNull()
  })
})

describe('SearchPage: chips activos, subtítulos y 501', () => {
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

  it('muestra los chips activos en su lista con un × accesible por cada género', async () => {
    renderPage('/buscar?generos=Action,Drama')
    const list = await screen.findByRole('list', { name: es['search.activeGenres'] })
    const items = within(list).getAllByRole('listitem')
    expect(items.map((li) => li.querySelector('span').textContent)).toEqual(['Action', 'Drama'])
    expect(within(list).getByRole('link', { name: es['search.removeGenre'].replace('{genre}', 'Drama') })).toBeTruthy()
  })

  it('quitar un chip con × lleva a la URL sin ese género, conservando el texto', async () => {
    renderPage('/buscar?q=bebop&generos=Action,Drama')
    const list = await screen.findByRole('list', { name: es['search.activeGenres'] })
    const x = within(list).getByRole('link', { name: es['search.removeGenre'].replace('{genre}', 'Action') })
    expect(x.getAttribute('href')).toBe('/buscar?q=bebop&generos=Drama')
  })

  it('quitar el último género deja solo el texto', async () => {
    renderPage('/buscar?q=bebop&generos=Drama')
    const list = await screen.findByRole('list', { name: es['search.activeGenres'] })
    const x = within(list).getByRole('link', { name: es['search.removeGenre'].replace('{genre}', 'Drama') })
    expect(x.getAttribute('href')).toBe('/buscar?q=bebop')
  })

  it('una URL con géneros inventados o repetidos se sanea: solo sale lo válido', async () => {
    const { searches } = renderPage('/buscar?generos=Foo,action,Action,Hentai')
    await screen.findByText('Cowboy Bebop')
    expect(searches()).toEqual(['/api/anime/search?genres=Action&page=1'])
    const list = screen.getByRole('list', { name: es['search.activeGenres'] })
    expect(within(list).getAllByRole('listitem')).toHaveLength(1)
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
