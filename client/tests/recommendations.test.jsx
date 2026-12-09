// QA-32 (ajustado: «Te puede gustar» pasó a la pestaña «Para ti» de la portada).
// Componente (C-15): cargando (esqueleto en la cuadrícula del catálogo), recomendaciones («Porque te gustó X» /
// «X y Y»), error con «Reintentar», sin lista (enlace a /mi-lista) y 501 (mensaje propio, sin reintentar).
// ExplorePage: pestaña solo con sesión; el visitante con «?vista=para-ti» ve el Catálogo y no pide /api/me/*.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { BrowserRouter, MemoryRouter } from 'react-router'
import App from '../src/App.jsx'
import Recommendations from '../src/components/Recommendations.jsx'
import { LanguageProvider } from '../src/context/LanguageContext.jsx'
import { AuthProvider } from '../src/context/AuthContext.jsx'
import { LANGUAGE_STORAGE_KEY } from '../src/i18n/language.js'
import es from '../src/i18n/es.js'
import en from '../src/i18n/en.js'
import { deferred, response, stubFetch } from './helpers.js'

const BEBOP = { malId: 1, title: 'Cowboy Bebop', titleEnglish: 'Cowboy Bebop' }
const SPIRITED = { malId: 21, title: 'Sen to Chihiro', titleEnglish: 'Spirited Away' }
const REC = (malId, title, because, extra = {}) => ({
  malId,
  title,
  titleEnglish: title,
  imageUrl: null,
  type: 'TV',
  episodes: 24,
  score: 8.1,
  genres: ['Drama'],
  airingStatus: 'finished',
  because,
  ...extra,
})

const ITEMS = [
  REC(9253, 'Steins;Gate', [BEBOP]),
  REC(11061, 'Hunter x Hunter (2011)', [BEBOP, SPIRITED]),
]

function renderReco(ui = <Recommendations />) {
  const user = userEvent.setup()
  render(
    <LanguageProvider>
      <MemoryRouter initialEntries={['/']}>{ui}</MemoryRouter>
    </LanguageProvider>,
  )
  return { user, container: document.body }
}

let fetchMock
beforeEach(() => {
  localStorage.clear()
  // jsdom reporta en-US: fijamos español para que las aserciones usen es.js.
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
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  localStorage.clear()
})

describe('Recommendations: estados', () => {
  it('muestra el esqueleto con role=status mientras carga', async () => {
    const pending = deferred()
    fetchMock = stubFetch(() => pending.promise)
    renderReco()

    const status = await screen.findByRole('status')
    expect(status.textContent).toContain(es['recommendations.loading'])
    expect(document.querySelectorAll('.anime-grid .anime-card').length).toBe(12)

    pending.resolve(response({ items: [], seeds: 0, reason: 'needsList' }))
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull())
  })

  it('pide /api/me/recommendations una vez y muestra la cuadrícula con «Porque te gustó», sin paginación', async () => {
    fetchMock = stubFetch(() => response({ items: ITEMS, seeds: 3 }))
    renderReco()

    const section = await screen.findByTestId('recommendations')
    expect(section.querySelector('ul.anime-grid')).toBeTruthy()
    expect(screen.queryByRole('navigation', { name: es['pagination.label'] })).toBeNull()
    const cards = within(section).getAllByRole('link').filter((a) => a.className.includes('anime-card'))
    expect(cards.map((a) => a.getAttribute('href'))).toEqual(['/anime/9253', '/anime/11061'])

    // Una sola referencia (uno) → «Porque te gustó X»; dos → «Porque te gustaron X y Y».
    expect(section.textContent).toContain('Porque te gustó Cowboy Bebop')
    expect(section.textContent).toContain('Porque te gustaron Cowboy Bebop y Spirited Away')
    expect(fetchMock.mock.calls.map(([u]) => u)).toEqual(['/api/me/recommendations'])
  })

  it('en inglés usa las frases de en.js', async () => {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'en')
    fetchMock = stubFetch(() => response({ items: ITEMS, seeds: 3 }))
    renderReco()

    const section = await screen.findByTestId('recommendations')
    expect(section.textContent).toContain(en['recommendations.because'].replace('{title}', 'Cowboy Bebop'))
    expect(section.textContent).not.toContain('Porque')
  })

  it('error: muestra el mensaje y «Reintentar» vuelve a pedir y pinta los datos', async () => {
    let calls = 0
    fetchMock = stubFetch(() => {
      calls += 1
      return calls === 1
        ? response({ error: 'Error del catálogo' }, { status: 502 })
        : response({ items: ITEMS, seeds: 3 })
    })
    const { user } = renderReco()

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('Error del catálogo')
    expect(screen.queryByTestId('recommendations')?.querySelectorAll('.anime-card').length ?? 0).toBe(0)

    await user.click(within(alert).getByRole('button', { name: es['common.retry'] }))
    await screen.findByText('Porque te gustó Cowboy Bebop')
    expect(calls).toBe(2)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('needsList: mensaje con enlace a /mi-lista', async () => {
    fetchMock = stubFetch(() => response({ items: [], seeds: 0, reason: 'needsList' }))
    renderReco()

    const section = await screen.findByTestId('recommendations')
    expect(section.textContent).toContain(es['recommendations.needsList'])
    const link = within(section).getByRole('link', { name: es['recommendations.goToList'] })
    expect(link.getAttribute('href')).toBe('/mi-lista')
  })

  it('lista sin resultados (sin reason): mensaje vacío con enlace a /mi-lista', async () => {
    fetchMock = stubFetch(() => response({ items: [], seeds: 2 }))
    renderReco()

    const section = await screen.findByTestId('recommendations')
    expect(section.textContent).toContain(es['recommendations.empty'])
    expect(within(section).getByRole('link', { name: es['recommendations.goToList'] }).getAttribute('href')).toBe('/mi-lista')
  })

  it('501 (proveedor sin recomendaciones): mensaje propio y sin «Reintentar»', async () => {
    fetchMock = stubFetch(() => response({ error: 'No disponible' }, { status: 501 }))
    renderReco()

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain(es['recommendations.unavailable'])
    expect(alert.textContent).not.toContain('No disponible')
    expect(within(alert).queryByRole('button')).toBeNull()
    expect(screen.queryByRole('status')).toBeNull()
  })
})

// Integración: la pestaña «Para ti» de la portada (ExplorePage).
const USER = { id: 1, username: 'otaku', email: 'otaku@example.com', hasAvatar: false, avatarUrl: null }
function renderHome({ session, path = '/' }) {
  localStorage.setItem(LANGUAGE_STORAGE_KEY, 'es')
  window.history.replaceState(null, '', path)
  fetchMock = stubFetch((url) => {
    const p = url.replace(/^\/api/, '')
    if (p === '/auth/me') return session ? response({ user: USER }) : response({ error: 'Necesitas iniciar sesión' }, { status: 401 })
    if (p.startsWith('/me/recommendations')) return response({ items: ITEMS, seeds: 3 })
    if (p.startsWith('/me/')) return response({ items: [], counts: { watching: 0, plan_to_watch: 0, watched: 0, dropped: 0 } })
    if (p.startsWith('/news')) return response({ items: [], pagination: { page: 1, lastPage: 1, hasNextPage: false } })
    return response({ items: [], pagination: { page: 1, lastPage: 1, hasNextPage: false } })
  })
  render(
    <LanguageProvider>
      <BrowserRouter>
        <AuthProvider>
          <App />
        </AuthProvider>
      </BrowserRouter>
    </LanguageProvider>,
  )
}
const apiUrls = () => fetchMock.mock.calls.map(([u]) => u)
const tabs = () => within(screen.getByRole('navigation', { name: es['explore.sections'] }))
const meUrls = () => apiUrls().filter((u) => u.startsWith('/api/me/'))

describe('ExplorePage: pestaña «Para ti»', () => {
  it('con sesión: Catálogo · Para ti · De temporada · Top de siempre, y en «/» no se pide nada a /api/me/*', async () => {
    renderHome({ session: true })
    await screen.findByRole('link', { name: 'Para ti' })
    expect(tabs().getAllByRole('link').map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['Catálogo', '/'],
      ['Para ti', '/?vista=para-ti'],
      ['De temporada', '/?vista=temporada'],
      ['Top de siempre', '/?vista=top'],
    ])
    expect(screen.queryByTestId('recommendations')).toBeNull()
    expect(meUrls().filter((u) => u.includes('recommendations'))).toEqual([])
  })

  it('con sesión, «?vista=para-ti»: h1 «Para ti», subtítulo, cuadrícula con «Porque te gustó» y sin catálogo', async () => {
    renderHome({ session: true, path: '/?vista=para-ti' })
    expect(await screen.findByRole('heading', { level: 1, name: 'Para ti' })).toBeTruthy()
    expect(screen.getByText(es['explore.forYouSubtitle'])).toBeTruthy()
    expect(await screen.findByText('Porque te gustó Cowboy Bebop')).toBeTruthy()
    expect(screen.getByTestId('recommendations').querySelector('ul.anime-grid')).toBeTruthy()
    expect(tabs().getByRole('link', { name: 'Para ti' }).getAttribute('aria-current')).toBe('page')
    expect(apiUrls()).toContain('/api/me/recommendations')
    expect(apiUrls().some((u) => u.startsWith('/api/anime/browse'))).toBe(false)
  })

  it('un clic en la pestaña pide las recomendaciones', async () => {
    const user = userEvent.setup()
    renderHome({ session: true })
    await user.click(await screen.findByRole('link', { name: 'Para ti' }))
    expect(await screen.findByText('Porque te gustó Cowboy Bebop')).toBeTruthy()
    expect(window.location.search).toBe('?vista=para-ti')
  })

  it('visitante: no hay pestaña «Para ti», «?vista=para-ti» muestra el Catálogo y no pide nada a /api/me/*', async () => {
    renderHome({ session: false, path: '/?vista=para-ti' })
    await screen.findByRole('heading', { level: 1, name: es['explore.catalogTitle'] })
    await waitFor(() => expect(apiUrls().some((u) => u.startsWith('/api/anime/browse'))).toBe(true))
    await new Promise((r) => setTimeout(r, 30))
    expect(screen.queryByRole('link', { name: 'Para ti' })).toBeNull()
    expect(tabs().getByRole('link', { name: 'Catálogo' }).getAttribute('aria-current')).toBe('page')
    expect(screen.queryByTestId('recommendations')).toBeNull()
    expect(meUrls()).toEqual([])
  })

  it('un chip de género desde «Para ti» salta al Catálogo', async () => {
    const user = userEvent.setup()
    renderHome({ session: true, path: '/?vista=para-ti' })
    await screen.findByText('Porque te gustó Cowboy Bebop')
    await user.click(within(screen.getByRole('group', { name: es['search.genres'] })).getByRole('button', { name: 'Action' }))
    await waitFor(() => expect(window.location.search).toBe('?generos=Action'))
    expect(await screen.findByRole('heading', { level: 1, name: es['explore.catalogTitle'] })).toBeTruthy()
    await waitFor(() => expect(apiUrls()).toContain('/api/anime/browse?genres=Action&page=1'))
    expect(screen.queryByTestId('recommendations')).toBeNull()
  })

  it('textos: es y en con las mismas claves', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(es).sort())
    expect(en['explore.forYou']).toBe('For you')
    expect(en['explore.forYouSubtitle']).toBe('Recommendations based on your top-rated anime.')
    expect(es['recommendations.title']).toBeUndefined()
  })
})
