// QA-26: ver sin cuenta en el front (contrato C-10, PLAN-R11 §1; FRONT-22).
// QA-27: desde FRONT-23 (C-11) /buscar también es abierta y el visitante recibe sugerencias.
// Abiertas: /, /buscar, /anime/:malId y /noticias. Lo personal pide cuenta. El visitante ve una
// barra con «Iniciar sesión» y «Crear cuenta», en la ficha una tarjeta en lugar de «Mi lista», y no
// hace ninguna petición a /api/me/*. Login y registro vuelven a `from` solo si es una ruta interna.
// Se monta con BrowserRouter sobre el history de jsdom, como en main.jsx.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { BrowserRouter } from 'react-router'
import App from '../src/App.jsx'
import { AuthProvider } from '../src/context/AuthContext.jsx'
import { LanguageProvider } from '../src/context/LanguageContext.jsx'
import { LANGUAGE_STORAGE_KEY } from '../src/i18n/language.js'
import es from '../src/i18n/es.js'
import en from '../src/i18n/en.js'
import { response, stubFetch } from './helpers.js'
// El archivo tal cual lo sirve Vite (en jsdom import.meta.url no es file:, así que nada de fs).
import robots from '../public/robots.txt?raw'

const USER = { id: 1, username: 'otaku', email: 'otaku@example.com', hasAvatar: false, avatarUrl: null }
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
const PAGE = { items: [ANIME], pagination: { page: 1, lastPage: 1, hasNextPage: false } }
const NEWS = { items: [{ title: 'Noticia general', url: 'https://www.animenewsnetwork.com/n/1', date: '2026-12-01T10:00:00.000Z' }], pagination: { page: 1, lastPage: 1, hasNextPage: false } }

// Textos fijados por C-10 en español; el inglés sale de la misma clave del diccionario en.
const CARD_ES = 'Crea una cuenta para guardar este anime en tu lista y puntuarlo'
const NOTICE_ES = 'Inicia sesión o crea una cuenta para continuar'
function keyOf(text) {
  const key = Object.keys(es).find((k) => es[k] === text || es[k] === `${text}.`)
  if (!key) throw new Error(`No hay ninguna clave en es.js con el texto «${text}»`)
  return key
}
const inLang = (lang, text) => (lang === 'es' ? es[keyOf(text)] : en[keyOf(text)])

// session: null = visitante; un usuario = sesión abierta. api: respuestas por URL (sin /api).
function setup({ path, state, lang = 'es', session = null, api = {} }) {
  localStorage.setItem(LANGUAGE_STORAGE_KEY, lang)
  window.history.replaceState(state ? { usr: state, key: 'qa', idx: 0 } : null, '', path)
  let current = session
  const fetchMock = stubFetch((url, init) => {
    const path = url.replace(/^\/api/, '')
    if (path === '/auth/me') return current ? response({ user: current }) : response({ error: 'Necesitas iniciar sesión' }, { status: 401 })
    if (path === '/auth/logout') {
      current = null
      return response(null, { status: 204 })
    }
    if (path === '/auth/login' || path === '/auth/register') {
      current = USER
      return response({ user: USER }, { status: path === '/auth/login' ? 200 : 201 })
    }
    for (const [prefix, handler] of Object.entries(api)) {
      if (path === prefix || path.startsWith(`${prefix}?`)) return handler(init)
    }
    if (path.startsWith('/anime/season') || path.startsWith('/anime/top') || path.startsWith('/anime/browse')) return response(PAGE)
    if (path === '/anime/1') return response({ anime: ANIME })
    if (path === '/anime/1/news') return response({ items: [] })
    if (path.startsWith('/news')) return response(NEWS)
    if (path.startsWith('/anime/search')) return response(PAGE) // abierta desde BACK-23 (C-11)
    if (path.startsWith('/me/')) {
      if (!current) return response({ error: 'Necesitas iniciar sesión' }, { status: 401 })
      if (path === '/me/list/1') return response({ error: 'No está en tu lista' }, { status: 404 })
      return response({ items: [], counts: { watching: 0, plan_to_watch: 0, watched: 0, dropped: 0 } })
    }
    return response({ error: `sin simular: ${url}` }, { status: 500 })
  })
  const user = userEvent.setup()
  render(
    <LanguageProvider>
      <BrowserRouter>
        <AuthProvider>
          <App />
        </AuthProvider>
      </BrowserRouter>
    </LanguageProvider>,
  )
  return { fetchMock, user }
}

const urls = (fetchMock) => fetchMock.mock.calls.map(([u]) => u)
const meCalls = (fetchMock) => urls(fetchMock).filter((u) => u.startsWith('/api/me/'))
const settle = () => new Promise((r) => setTimeout(r, 50))
const navbar = () => within(document.querySelector('header') ?? document.body)

beforeEach(() => {
  localStorage.clear()
  // jsdom no implementa ResizeObserver ni matchMedia, que usa la barra de navegación.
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
  localStorage.clear()
  window.history.replaceState(null, '', '/')
})

describe('rutas abiertas para el visitante (C-10)', () => {
  it.each([
    ['Explorar', '/', () => screen.findAllByText('Cowboy Bebop')],
    ['ficha', '/anime/1', () => screen.findByRole('heading', { level: 1, name: /Cowboy Bebop/ })],
    ['Noticias', '/noticias', () => screen.findByText('Noticia general')],
  ])('%s se ve sin cuenta y no redirige al login', async (_name, path, find) => {
    const { fetchMock } = setup({ path })
    await find()
    expect(window.location.pathname).toBe(path)
    await settle()
    expect(meCalls(fetchMock)).toEqual([])
  })

  it.each([
    ['/mi-lista'],
    ['/amigos'],
    ['/u/beto'],
  ])('%s sigue pidiendo cuenta → /login', async (path) => {
    setup({ path })
    await waitFor(() => expect(window.location.pathname).toBe('/login'))
  })

  it('/buscar sin cuenta (C-11): se queda en /buscar y muestra los resultados, sin el aviso de login ni /api/me/*', async () => {
    const { fetchMock } = setup({ path: '/buscar?q=bebop' })
    const result = await screen.findByRole('link', { name: /Cowboy Bebop/ })
    expect(new URL(result.href).pathname).toBe('/anime/1')
    expect(window.location.pathname + window.location.search).toBe('/buscar?q=bebop')
    expect(screen.queryByText(inLang('es', NOTICE_ES))).toBeNull()
    expect(urls(fetchMock).some((u) => u.startsWith('/api/anime/search?') && u.includes('q=bebop'))).toBe(true)
    await settle()
    expect(meCalls(fetchMock)).toEqual([])
  })

  it('/buscar con la búsqueda fallando (p. ej. 429 del cupo de visitante) muestra el error, no el login', async () => {
    setup({
      path: '/buscar?q=bebop',
      api: { '/anime/search': () => response({ error: 'Demasiadas búsquedas, espera un poco' }, { status: 429 }) },
    })
    expect(await screen.findByText('Demasiadas búsquedas, espera un poco')).toBeTruthy()
    expect(window.location.pathname).toBe('/buscar')
  })
})

describe('barra de navegación del visitante (C-10)', () => {
  it.each(['es', 'en'])('%s: Explorar y Noticias, «Iniciar sesión» y «Crear cuenta»; sin Mi lista, Amigos ni perfil', async (lang) => {
    const dict = lang === 'es' ? es : en
    setup({ path: '/', lang })
    const nav = navbar()
    expect(await nav.findByRole('link', { name: dict['nav.explore'] })).toBeTruthy()
    expect(nav.getByRole('link', { name: dict['nav.news'] })).toBeTruthy()
    expect(nav.getByRole('link', { name: dict['nav.login'] })).toBeTruthy()
    expect(nav.getByRole('link', { name: dict['nav.register'] })).toBeTruthy()
    expect(nav.queryByRole('link', { name: dict['nav.myList'] })).toBeNull()
    expect(nav.queryByRole('link', { name: dict['nav.friends'] })).toBeNull()
    expect(nav.queryByRole('button', { name: dict['nav.logout'] })).toBeNull()
  })

  it('el buscador (C-11): el visitante recibe sugerencias y Enter lleva a /buscar?q=…, no al login', async () => {
    const { fetchMock, user } = setup({ path: '/' })
    const search = await screen.findByRole('combobox', { name: es['search.label'] })
    await user.type(search, 'bebop')
    expect(await screen.findByRole('option', { name: /Cowboy Bebop/ })).toBeTruthy()
    expect(urls(fetchMock).some((u) => u.startsWith('/api/anime/search?'))).toBe(true)
    await user.keyboard('{Escape}')
    search.focus()
    await user.keyboard('{Enter}')
    await waitFor(() => expect(window.location.pathname + window.location.search).toBe('/buscar?q=bebop'))
    await settle()
    expect(meCalls(fetchMock)).toEqual([])
  })

  it('una sugerencia elegida por el visitante abre la ficha', async () => {
    const { user } = setup({ path: '/' })
    await user.type(await screen.findByRole('combobox', { name: es['search.label'] }), 'bebop')
    await user.click(await screen.findByRole('option', { name: /Cowboy Bebop/ }))
    await waitFor(() => expect(window.location.pathname).toBe('/anime/1'))
  })

  it('con sesión la barra es la de siempre', async () => {
    setup({ path: '/', session: USER })
    const nav = navbar()
    expect(await nav.findByRole('link', { name: es['nav.myList'] })).toBeTruthy()
    expect(nav.queryByRole('link', { name: es['nav.register'] })).toBeNull()
  })
})

describe('ficha del visitante (C-10)', () => {
  it.each(['es', 'en'])('%s: tarjeta «Crea una cuenta…» con «Crear cuenta» e «Iniciar sesión» (from = la ficha), sin controles de lista', async (lang) => {
    const { fetchMock } = setup({ path: '/anime/1', lang })
    const text = await screen.findByText(inLang(lang, CARD_ES))
    const box = within(text.closest('.guest-card, section'))
    const dict = lang === 'es' ? es : en
    const register = box.getAllByRole('link').find((a) => new URL(a.href).pathname === '/registro')
    const login = box.getAllByRole('link').find((a) => new URL(a.href).pathname === '/login')
    expect(register, 'falta «Crear cuenta»').toBeTruthy()
    expect(login, 'falta «Iniciar sesión»').toBeTruthy()
    expect(register.textContent.trim()).not.toBe('')
    expect(login.textContent.trim()).not.toBe('')
    expect(box.getByRole('heading', { level: 2 })).toBeTruthy()
    expect(screen.queryByRole('heading', { level: 2, name: dict['list.title'] })).toBeNull()

    // Sin estado, episodios ni estrellas.
    expect(screen.queryByRole('radiogroup')).toBeNull()
    expect(screen.queryByRole('combobox', { name: /estado|status/i })).toBeNull()
    await settle()
    expect(meCalls(fetchMock)).toEqual([])
  })

  it('«Crear cuenta» en la tarjeta: registro con from = la ficha, aviso, y al registrarse vuelve a la ficha', async () => {
    const { user } = setup({ path: '/anime/1' })
    const text = await screen.findByText(inLang('es', CARD_ES))
    const box = within(text.closest('.guest-card, section'))
    await user.click(box.getAllByRole('link').find((a) => new URL(a.href).pathname === '/registro'))
    await waitFor(() => expect(window.location.pathname).toBe('/registro'))
    expect(window.history.state?.usr?.from).toBe('/anime/1')
    expect(await screen.findByText(inLang('es', NOTICE_ES))).toBeTruthy()

    await user.type(screen.getByLabelText('Nombre de usuario'), 'otaku')
    await user.type(screen.getByLabelText('Email'), 'otaku@example.com')
    await user.type(screen.getByLabelText('Contraseña', { exact: true }), 'contraseña123')
    await user.type(screen.getByLabelText('Repite la contraseña'), 'contraseña123')
    await user.click(document.querySelector('form button[type="submit"]'))
    await waitFor(() => expect(window.location.pathname).toBe('/anime/1'))
  })

  it('con sesión la ficha muestra los controles de «Mi lista» y no la tarjeta', async () => {
    const { fetchMock } = setup({ path: '/anime/1', session: USER })
    await screen.findByRole('heading', { level: 1, name: /Cowboy Bebop/ })
    await waitFor(() => expect(meCalls(fetchMock)).toContain('/api/me/list/1'))
    expect(screen.queryByText(inLang('es', CARD_ES))).toBeNull()
  })

  it('sesión caducada en la ficha (401 en /api/me/*): se queda en la ficha como visitante', async () => {
    const { fetchMock } = setup({
      path: '/anime/1',
      session: USER,
      api: { '/me/list/1': () => response({ error: 'Necesitas iniciar sesión' }, { status: 401 }) },
    })
    await waitFor(() => expect(meCalls(fetchMock)).toContain('/api/me/list/1'))
    await settle()
    expect(window.location.pathname).toBe('/anime/1')
    expect(await screen.findByText(inLang('es', CARD_ES))).toBeTruthy()
  })
})

describe('volver a donde estaba: `from` solo interno (C-10)', () => {
  async function loginWith(user) {
    // El login se carga en diferido: esperar al campo.
    const field = await waitFor(() => {
      const el = document.querySelector('#login')
      if (!el) throw new Error('sin #login')
      return el
    })
    await user.type(field, 'otaku')
    await user.type(document.querySelector('#password'), 'contraseña123')
    await user.click(document.querySelector('form button[type="submit"]'))
  }

  it.each([
    ['/anime/1', '/anime/1'],
    ['/buscar?q=one%20piece', '/buscar?q=one%20piece'],
    ['/noticias', '/noticias'],
  ])('login con from %s → %s', async (from, expected) => {
    const { user } = setup({ path: '/login', state: { from } })
    await loginWith(user)
    await waitFor(() => expect(window.location.pathname + window.location.search).toBe(expected))
  })

  it.each([
    ['//evil.com'],
    ['//evil.com/anime/1'],
    ['https://evil.com'],
    ['http://localhost.evil.com/'],
    ['javascript:alert(1)'],
    ['evil.com'],
    ['/\\evil.com'],
    [''],
    [42],
    [{ pathname: '//evil.com' }],
  ])('login con from %j → / (nunca fuera)', async (from) => {
    const origin = window.location.origin
    const { user } = setup({ path: '/login', state: { from } })
    await loginWith(user)
    await waitFor(() => expect(window.location.pathname).toBe('/'))
    expect(window.location.origin).toBe(origin)
  })

  it.each([['/login'], ['/registro'], ['/recuperar'], ['/restablecer']])('login con from %s (páginas de cuenta) → /', async (from) => {
    const { user } = setup({ path: '/login', state: { from } })
    await loginWith(user)
    await waitFor(() => expect(window.location.pathname).toBe('/'))
  })

  // Regresión (FRONT-22): PublicOnlyRoute mandaba siempre a / y le ganaba al navigate(from).
  it.each([
    ['/login', '/anime/1', '/anime/1'],
    ['/registro', '/noticias', '/noticias'],
    ['/login', '//evil.com', '/'],
  ])('con sesión ya abierta, %s con from %s → %s', async (path, from, expected) => {
    setup({ path, state: { from }, session: USER })
    await waitFor(() => expect(window.location.pathname).toBe(expected))
  })

  it.each([['//evil.com'], ['https://evil.com/x']])('registro con from %j → /', async (from) => {
    const { user } = setup({ path: '/registro', state: { from } })
    await user.type(await screen.findByLabelText('Nombre de usuario'), 'otaku')
    await user.type(screen.getByLabelText('Email'), 'otaku@example.com')
    await user.type(screen.getByLabelText('Contraseña', { exact: true }), 'contraseña123')
    await user.type(screen.getByLabelText('Repite la contraseña'), 'contraseña123')
    await user.click(document.querySelector('form button[type="submit"]'))
    await waitFor(() => expect(window.location.pathname).toBe('/'))
  })

  it('el enlace login ↔ registro conserva from', async () => {
    const { user } = setup({ path: '/login', state: { from: '/anime/1' } })
    const card = within(
      await waitFor(() => {
        const el = document.querySelector('.auth-card')
        if (!el) throw new Error('sin .auth-card')
        return el
      }),
    )
    await user.click(card.getAllByRole('link').find((a) => new URL(a.href).pathname === '/registro'))
    await waitFor(() => expect(window.location.pathname).toBe('/registro'))
    expect(window.history.state?.usr?.from).toBe('/anime/1')
    const card2 = within(document.querySelector('.auth-card'))
    await user.click(card2.getAllByRole('link').find((a) => new URL(a.href).pathname === '/login'))
    await waitFor(() => expect(window.location.pathname).toBe('/login'))
    expect(window.history.state?.usr?.from).toBe('/anime/1')
  })

  it.each(['es', 'en'])('%s: sin from no hay aviso en el login', async (lang) => {
    setup({ path: '/login', lang })
    await waitFor(() => expect(document.querySelector('.auth-card')).not.toBeNull())
    expect(screen.queryByText(inLang(lang, NOTICE_ES))).toBeNull()
  })

  it.each([
    ['es', '/login'],
    ['en', '/login'],
    ['es', '/registro'],
    ['en', '/registro'],
  ])('%s: %s con from muestra el aviso', async (lang, path) => {
    setup({ path, lang, state: { from: '/anime/1' } })
    expect(await screen.findByText(inLang(lang, NOTICE_ES))).toBeTruthy()
  })
})

describe('cerrar sesión (C-10)', () => {
  async function logout(user) {
    const nav = navbar()
    const menu = nav.queryByRole('button', { name: /^(menú|menu)$/i })
    if (menu && menu.getAttribute('aria-expanded') !== 'true') await user.click(menu)
    await user.click(await nav.findByRole('button', { name: es['nav.logout'] }))
  }

  it('en una página abierta (ficha) se queda en ella como visitante', async () => {
    const { user } = setup({ path: '/anime/1', session: USER })
    await screen.findByRole('heading', { level: 1, name: /Cowboy Bebop/ })
    await logout(user)
    expect(await screen.findByText(inLang('es', CARD_ES))).toBeTruthy()
    expect(window.location.pathname).toBe('/anime/1')
    expect(await navbar().findByRole('link', { name: es['nav.register'] })).toBeTruthy()
  })

  it('en una página privada (Mi lista) va al login como antes', async () => {
    const { user } = setup({ path: '/mi-lista', session: USER })
    await logout(user)
    await waitFor(() => expect(window.location.pathname).toBe('/login'))
  })
})

describe('robots.txt y diccionarios (C-10)', () => {
  it('robots.txt bloquea /api/ y /anime/, y deja Explorar y Noticias', () => {
    const lines = robots.split(/\r?\n/).map((l) => l.trim())
    expect(lines).toContain('User-agent: *')
    expect(lines).toContain('Disallow: /api/')
    expect(lines).toContain('Disallow: /anime/')
    expect(lines).not.toContain('Disallow: /')
    expect(lines.some((l) => /^Disallow:\s*\/noticias/.test(l))).toBe(false)
  })

  it('los textos nuevos de C-10 tienen clave en es y en', () => {
    for (const text of [CARD_ES, NOTICE_ES]) {
      const key = keyOf(text)
      expect(en[key], key).toBeTruthy()
      expect(en[key]).not.toBe(es[key])
    }
  })
})
