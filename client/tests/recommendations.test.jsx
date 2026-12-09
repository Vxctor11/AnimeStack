// QA-32: componente «Te puede gustar» (C-15) y su integración en ExplorePage.
// Estados: cargando (role=status), con recomendaciones («Porque te gustó X» / «X y Y»),
// error con «Reintentar», sin lista (enlace a /mi-lista), 501 (no pinta nada) y visitante
// (no pide /api/me/recommendations).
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
    expect(document.querySelectorAll('.reco-row .anime-card').length).toBe(4)

    pending.resolve(response({ items: [], seeds: 0, reason: 'needsList' }))
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull())
  })

  it('pide /api/me/recommendations una vez y muestra las tarjetas con «Porque te gustó»', async () => {
    fetchMock = stubFetch(() => response({ items: ITEMS, seeds: 3 }))
    renderReco()

    const section = await screen.findByTestId('recommendations')
    expect(within(section).getByRole('heading', { name: es['recommendations.title'] })).toBeTruthy()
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
    expect(section.textContent).toContain(en['recommendations.title'])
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

  it('501 (proveedor sin recomendaciones): no pinta nada y no muestra error', async () => {
    fetchMock = stubFetch(() => response({ error: 'No disponible' }, { status: 501 }))
    const { container } = renderReco()

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    await new Promise((r) => setTimeout(r, 30))
    expect(container.querySelector('[data-testid="recommendations"]')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByRole('status')).toBeNull()
  })
})

// Integración: la portada (ExplorePage) muestra «Te puede gustar» solo con sesión.
const USER = { id: 1, username: 'otaku', email: 'otaku@example.com', hasAvatar: false, avatarUrl: null }
function renderHome({ session }) {
  localStorage.setItem(LANGUAGE_STORAGE_KEY, 'es')
  window.history.replaceState(null, '', '/')
  fetchMock = stubFetch((url) => {
    const path = url.replace(/^\/api/, '')
    if (path === '/auth/me') return session ? response({ user: USER }) : response({ error: 'Necesitas iniciar sesión' }, { status: 401 })
    if (path.startsWith('/me/recommendations')) return response({ items: ITEMS, seeds: 3 })
    if (path.startsWith('/me/')) return response({ items: [], counts: { watching: 0, plan_to_watch: 0, watched: 0, dropped: 0 } })
    if (path.startsWith('/news')) return response({ items: [], pagination: { page: 1, lastPage: 1, hasNextPage: false } })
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

describe('ExplorePage: Te puede gustar', () => {
  it('con sesión aparece y pide /api/me/recommendations', async () => {
    renderHome({ session: true })
    await screen.findByTestId('recommendations')
    await waitFor(() => expect(apiUrls()).toContain('/api/me/recommendations'))
    expect(screen.getByText('Porque te gustó Cowboy Bebop')).toBeTruthy()
  })

  it('visitante: no aparece la sección y no hay ninguna petición a /api/me/*', async () => {
    renderHome({ session: false })
    await screen.findByRole('heading', { name: es['explore.catalogTitle'] })
    await waitFor(() => expect(apiUrls().some((u) => u.startsWith('/api/auth/me'))).toBe(true))
    await new Promise((r) => setTimeout(r, 30))
    expect(screen.queryByTestId('recommendations')).toBeNull()
    expect(apiUrls().filter((u) => u.startsWith('/api/me/'))).toEqual([])
  })
})
