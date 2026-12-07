// QA-24: esqueletos de carga (contrato C-8, PLAN-R9 §1; FRONT-19) y «Ver todas» sin flecha.
// Catálogo, ficha, Mi lista, perfil y lista compartida cargan con un esqueleto en lugar del spinner:
// role="status" con «Cargando…» / «Loading…» oculto a la vista, bloques aria-hidden y sin .spinner.
// Desaparece con datos, con error y con la lista vacía. El spinner se queda en sesión, Suspense, etc.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import App from '../src/App.jsx'
import LatestNews from '../src/components/LatestNews.jsx'
import { AuthProvider } from '../src/context/AuthContext.jsx'
import { LanguageProvider } from '../src/context/LanguageContext.jsx'
import { LANGUAGE_STORAGE_KEY } from '../src/i18n/language.js'
import { translate } from '../src/i18n/translate.js'
import { deferred, response, stubFetch } from './helpers.js'

const USER = { id: 1, username: 'otaku', email: 'otaku@example.com', hasAvatar: false }
const ANIME = {
  malId: 1,
  title: 'Cowboy Bebop',
  titleEnglish: 'Cowboy Bebop',
  imageUrl: null,
  type: 'TV',
  episodes: 26,
  score: 8.75,
  scoredBy: 1000,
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
const ENTRY = {
  malId: 1,
  title: 'Cowboy Bebop',
  titleEnglish: 'Cowboy Bebop',
  imageUrl: null,
  status: 'watching',
  episodesWatched: 3,
  episodesTotal: 26,
  score: 8,
  genres: ['Action'],
  updatedAt: '2026-12-01T10:00:00.000Z',
}
const COUNTS = { watching: 1, plan_to_watch: 0, watched: 0, dropped: 0 }
const ZERO = { watching: 0, plan_to_watch: 0, watched: 0, dropped: 0 }
const PROFILE = { user: { username: 'beto', avatarUrl: null, createdAt: '2026-11-01T10:00:00.000Z' }, counts: COUNTS, friendship: { status: 'none', requestId: null } }
const TOKEN = 'A'.repeat(43)
const PAGINATION = { page: 1, lastPage: 1, hasNextPage: false }

// Pantallas con esqueleto: la petición que lo sostiene, y qué devolver con datos y vacío.
const SCREENS = [
  {
    name: 'catálogo (búsqueda)',
    path: '/buscar?q=bebop',
    waits: (u) => u.startsWith('/api/anime/search?'),
    data: { items: [ANIME], pagination: PAGINATION },
    empty: { items: [], pagination: PAGINATION },
  },
  { name: 'ficha', path: '/anime/1', waits: (u) => u === '/api/anime/1', data: { anime: ANIME } },
  {
    name: 'Mi lista',
    path: '/mi-lista?estado=viendo',
    waits: (u) => u.startsWith('/api/me/list?'),
    data: { items: [ENTRY], counts: COUNTS },
    empty: { items: [], counts: ZERO },
  },
  { name: 'perfil', path: '/u/beto', waits: (u) => u === '/api/users/beto', data: PROFILE },
  {
    name: 'lista del perfil',
    path: '/u/beto?estado=viendo',
    waits: (u) => u.startsWith('/api/users/beto/list?'),
    data: { items: [ENTRY], counts: COUNTS },
    empty: { items: [], counts: ZERO },
  },
  {
    name: 'lista compartida',
    path: `/compartida/${TOKEN}`,
    waits: (u) => u === `/api/public/share/${TOKEN}`,
    data: { owner: { username: 'otaku' }, statusFilter: null, items: [ENTRY] },
    empty: { owner: { username: 'otaku' }, statusFilter: null, items: [] },
  },
]

// Lo demás responde al momento; la petición de la pantalla espera a `pending`.
function backend(screenDef, pending) {
  return stubFetch((url) => {
    if (screenDef.waits(url)) return pending.promise
    if (url === '/api/auth/me') return response({ user: USER })
    if (url === '/api/users/beto') return response(PROFILE)
    if (url.startsWith('/api/users/beto/list?')) return response({ items: [ENTRY], counts: COUNTS })
    if (url === '/api/me/list/1') return response({ entry: null })
    if (url === '/api/anime/1/news') return response({ items: [] })
    if (url === '/api/me/share-links') return response({ items: [], max: 10 })
    if (url.startsWith('/api/news')) return response({ items: [], pagination: PAGINATION })
    return response({ error: 'Ruta no encontrada' }, { status: 404 })
  })
}

function renderAt(path) {
  return render(
    <LanguageProvider>
      <MemoryRouter initialEntries={[path]}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </MemoryRouter>
    </LanguageProvider>,
  )
}

const LOADING = { es: /^Cargando/, en: /^Loading/ }

// Un esqueleto: role=status, anuncia «Cargando…» y no lleva spinner.
const skeletons = (lang) =>
  screen.queryAllByRole('status').filter((s) => LOADING[lang].test(s.textContent.trim()) && !s.querySelector('.spinner'))

async function findSkeleton(lang) {
  await waitFor(() => expect(skeletons(lang).length).toBeGreaterThan(0), { timeout: 5000 })
  return skeletons(lang)[0]
}

beforeEach(() => {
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

describe.each(SCREENS)('esqueleto: $name', (def) => {
  for (const lang of ['es', 'en']) {
    it(`${lang}: al cargar hay un esqueleto (role=status, «${LOADING[lang].source.slice(1)}…» oculto a la vista, bloques aria-hidden, sin spinner)`, async () => {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, lang)
      backend(def, deferred())
      renderAt(def.path)
      const status = await findSkeleton(lang)
      // El texto para el lector va oculto a la vista; lo visible son los bloques, ocultos al lector.
      const hidden = [...status.querySelectorAll('.visually-hidden, .sr-only')].map((el) => el.textContent).join(' ')
      expect(hidden).toMatch(LOADING[lang])
      expect(status.querySelector('[aria-hidden="true"]')).not.toBeNull()
      // Ningún spinner en la pantalla mientras se ve el esqueleto (sí puede haber uno antes, de Suspense).
      expect(document.querySelector('.spinner')).toBeNull()
    })
  }

  it('desaparece al llegar los datos', async () => {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'es')
    const pending = deferred()
    backend(def, pending)
    renderAt(def.path)
    await findSkeleton('es')
    pending.resolve(response(def.data))
    await waitFor(() => expect(skeletons('es')).toHaveLength(0), { timeout: 5000 })
    expect(screen.queryByRole('alert')).toBeNull()
    const shown = def.data.anime ? 'Cowboy Bebop' : def.data.user ? '@beto' : 'Cowboy Bebop'
    expect((await screen.findAllByText(shown, {}, { timeout: 5000 })).length).toBeGreaterThan(0)
  })

  it('desaparece con un error (y se ve el error)', async () => {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'es')
    const pending = deferred()
    backend(def, pending)
    renderAt(def.path)
    await findSkeleton('es')
    pending.resolve(response({ error: 'Fallo del servidor de prueba' }, { status: 500 }))
    const alert = await screen.findByRole('alert', {}, { timeout: 5000 })
    expect(alert.textContent).toContain('Fallo del servidor de prueba')
    expect(skeletons('es')).toHaveLength(0)
  })

  if (def.empty) {
    it('desaparece con la lista vacía (y se ve el estado vacío)', async () => {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, 'es')
      const pending = deferred()
      backend(def, pending)
      renderAt(def.path)
      await findSkeleton('es')
      pending.resolve(response(def.empty))
      await waitFor(() => expect(skeletons('es')).toHaveLength(0), { timeout: 5000 })
      expect(screen.queryByRole('alert')).toBeNull()
      expect(document.querySelector('.feedback-empty, .empty-state')).not.toBeNull()
    })
  }
})

describe('«Ver todas» sin flecha (C-8)', () => {
  it('diccionarios: «Ver todas» / «See all», sin →', () => {
    expect(translate('es', 'news.seeAll')).toBe('Ver todas')
    expect(translate('en', 'news.seeAll')).toBe('See all')
  })

  for (const [lang, name] of [
    ['es', 'Ver todas'],
    ['en', 'See all'],
  ]) {
    it(`${lang}: la columna de noticias enlaza a /noticias con «${name}»`, async () => {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, lang)
      stubFetch(() => response({ items: [], pagination: PAGINATION }))
      render(
        <LanguageProvider>
          <MemoryRouter>
            <LatestNews />
          </MemoryRouter>
        </LanguageProvider>,
      )
      const link = screen.getByRole('link', { name })
      expect(link.getAttribute('href')).toBe('/noticias')
      expect(link.textContent).not.toMatch(/[→›»]/)
    })
  }
})
