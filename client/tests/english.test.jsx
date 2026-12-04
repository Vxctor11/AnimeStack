// QA-20: vistas reales en inglés sin restos en español (C-5; FRONT-14), y los estados con los
// mismos nombres que usa el backend en sus mensajes (BACK-18).
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import App from '../src/App.jsx'
import { AuthProvider } from '../src/context/AuthContext.jsx'
import { LanguageProvider } from '../src/context/LanguageContext.jsx'
import { LANGUAGE_STORAGE_KEY } from '../src/i18n/language.js'
import { STATUSES, statusLabel } from '../src/lib/status.js'
import { translate } from '../src/i18n/translate.js'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { response, stubFetch } from './helpers.js'

const USER = { id: 1, username: 'otaku', email: 'otaku@example.com', hasAvatar: false }
const ENTRY = {
  malId: 5114,
  title: 'Fullmetal Alchemist: Brotherhood',
  titleEnglish: 'The Alchemist of Steel: Brotherhood',
  imageUrl: null,
  status: 'watching',
  episodesWatched: 3,
  episodesTotal: 64,
  score: 9,
  genres: ['Action'],
  updatedAt: '2026-12-01T10:00:00.000Z',
}
const TOKEN = 'A'.repeat(43)
// Las páginas cargan con lazy(): en una máquina cargada 1 s (lo de findBy por defecto) no siempre basta.
// Datos que vienen de la API (no son textos de la UI).
const DATA = [ENTRY.title, ENTRY.titleEnglish, USER.username, USER.email, 'Action']

// Palabras de la UI en español que no existen en inglés (y tildes, ñ, ¿, ¡).
const SPANISH = new RegExp(
  String.raw`[áéíóúñÁÉÍÓÚÑ¿¡]|\b(de|del|la|las|los|el|para|con|una|tu|tus|mi|lista|sesión|buscar|cargando|visto|viendo|quiero|abandonado|guardar|eliminar|amigos|noticias|perfil|enlace|enlaces|exportar|cuenta|contraseña|usuario|crear|entrar|salir|inicio|página|volver|todo|todos|episodios|puntuación|estado|idioma)\b`,
  'i',
)

// Texto visible y atributos accesibles, sin los datos de la API ni lo marcado con lang="es"
// (el botón «Español» del selector se nombra en su idioma a propósito).
function spanishLeftovers(root = document.body) {
  const clone = root.cloneNode(true)
  for (const el of clone.querySelectorAll('[lang="es"], script, style')) el.remove()
  const texts = [clone.textContent]
  for (const el of clone.querySelectorAll('*')) {
    for (const attr of ['aria-label', 'placeholder', 'title', 'alt']) {
      if (el.hasAttribute(attr)) texts.push(el.getAttribute(attr))
    }
  }
  let all = texts.join('\n')
  for (const d of DATA) all = all.split(d).join(' ')
  return all
    .split(/\n+|(?<=[.!?…])\s+/)
    .map((s) => s.trim())
    .filter((s) => s && SPANISH.test(s))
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

function backend({ loggedIn, list = [ENTRY] }) {
  return stubFetch((url) => {
    if (url === '/api/auth/me') return loggedIn ? response({ user: USER }) : response({ error: 'You need to log in' }, { status: 401 })
    if (url.startsWith('/api/me/list?')) {
      return response({ items: list, counts: { watching: list.length, plan_to_watch: 0, watched: 2, dropped: 0 } })
    }
    if (url === '/api/me/share-links') return response({ items: [], max: 10 })
    if (url === `/api/public/share/${TOKEN}`) return response({ owner: { username: 'otaku' }, statusFilter: null, items: [ENTRY] })
    if (url.startsWith('/api/public/share/')) return response({ error: 'This link does not exist or is no longer available' }, { status: 404 })
    return response({ error: 'Route not found' }, { status: 404 })
  })
}

beforeEach(() => {
  localStorage.setItem(LANGUAGE_STORAGE_KEY, 'en')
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

describe('vistas en inglés sin restos en español', () => {
  it('/login', async () => {
    backend({ loggedIn: false })
    renderAt('/login')
    expect(await screen.findByRole('heading', { level: 1 }, { timeout: 5000 })).toBeTruthy()
    expect(document.documentElement.lang).toBe('en')
    expect(spanishLeftovers()).toEqual([])
  })

  it('/registro', async () => {
    backend({ loggedIn: false })
    renderAt('/registro')
    expect(await screen.findByRole('heading', { level: 1 }, { timeout: 5000 })).toBeTruthy()
    expect(spanishLeftovers()).toEqual([])
  })

  it('una ruta que no existe (404)', async () => {
    backend({ loggedIn: false })
    renderAt('/no-existe-esta-ruta')
    expect(await screen.findByText('This page does not exist', {}, { timeout: 5000 })).toBeTruthy()
    expect(spanishLeftovers()).toEqual([])
  })

  it('/mi-lista con una entrada: pestañas, editor y enlaces (sin exportar, C-1 v4)', async () => {
    backend({ loggedIn: true })
    renderAt('/mi-lista?estado=viendo')
    expect(await screen.findByRole('heading', { name: 'My list' }, { timeout: 5000 })).toBeTruthy()
    expect(await screen.findByText(ENTRY.titleEnglish, {}, { timeout: 5000 })).toBeTruthy()
    expect(spanishLeftovers()).toEqual([])
    // Las pestañas usan los mismos nombres que el backend.
    for (const name of ['Watching', 'Plan to watch', 'Watched', 'Dropped']) {
      expect(screen.getAllByText(new RegExp(`^${name}`)).length).toBeGreaterThan(0)
    }
    // Ronda 7: sin la región de exportar ni sus botones.
    expect(screen.queryByRole('region', { name: /export/i })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Export (CSV|JSON)$/ })).toBeNull()
  })

  it('/mi-lista vacía, con el panel de enlaces abierto', async () => {
    backend({ loggedIn: true, list: [] })
    const user = userEvent.setup()
    renderAt('/mi-lista')
    expect(await screen.findByRole('heading', { name: 'My list' }, { timeout: 5000 })).toBeTruthy()
    const summary = document.querySelector('details summary')
    if (summary) await user.click(summary)
    await screen.findAllByRole('button')
    expect(spanishLeftovers()).toEqual([])
  })

  it('/compartida/:token sin sesión y el 404 amigable', async () => {
    backend({ loggedIn: false })
    const { unmount } = renderAt(`/compartida/${TOKEN}`)
    expect(await screen.findByRole('heading', { name: '@otaku’s list' }, { timeout: 5000 })).toBeTruthy()
    expect(spanishLeftovers()).toEqual([])
    unmount()

    renderAt(`/compartida/${'B'.repeat(43)}`)
    expect(await screen.findByText('This link does not exist or was revoked', {}, { timeout: 5000 })).toBeTruthy()
    expect(spanishLeftovers()).toEqual([])
  })

  it('el selector de idioma cambia la vista a español sin recargar', async () => {
    backend({ loggedIn: false })
    const user = userEvent.setup()
    renderAt('/no-existe-esta-ruta')
    await screen.findByText('This page does not exist')
    const group = screen.getAllByRole('group', { name: 'Language' })[0]
    await user.click(within(group).getByRole('button', { name: 'Español' }))
    expect(await screen.findByText('Esta página no existe', {}, { timeout: 5000 })).toBeTruthy()
    expect(document.documentElement.lang).toBe('es')
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('es')
  })
})

describe('estados: mismos nombres en el front y en los mensajes del backend', () => {
  const t = (lang) => (key, vars) => translate(lang, key, vars)

  it('en: Watched, Watching, Plan to watch, Dropped', () => {
    expect(Object.fromEntries(STATUSES.map((s) => [s.value, statusLabel(s.value, t('en'))]))).toEqual({
      watched: 'Watched',
      watching: 'Watching',
      plan_to_watch: 'Plan to watch',
      dropped: 'Dropped',
    })
  })

  it('es: Visto, Viendo, Quiero ver, Abandonado', () => {
    expect(Object.fromEntries(STATUSES.map((s) => [s.value, statusLabel(s.value, t('es'))]))).toEqual({
      watched: 'Visto',
      watching: 'Viendo',
      plan_to_watch: 'Quiero ver',
      dropped: 'Abandonado',
    })
  })

  // R6-Q1: el diccionario del servidor se lee como texto. Importarlo arrastraría zod (vía
  // server/src/validators) y la suite del cliente dependería de server/node_modules.
  // Rutas con path y no con new URL(…, import.meta.url): Vite convierte eso en un import ?url.
  const TESTS_DIR = dirname(fileURLToPath(import.meta.url))
  const serverMessage = (lang, key) => {
    const source = readFileSync(join(TESTS_DIR, '..', '..', 'server', 'src', 'i18n', `${lang}.js`), 'utf8')
    const match = new RegExp(String.raw`'${key.replaceAll('.', '\\.')}':\s*(['"\`])(.*?)\1\s*,`).exec(source)
    if (!match) throw new Error(`No encontré ${key} en server/src/i18n/${lang}.js`)
    return match[2]
  }

  it('los mensajes del backend citan los estados con el nombre que muestra el front', () => {
    for (const lang of ['en', 'es']) {
      expect(serverMessage(lang, 'list.episodesNeedWatching')).toContain(`"${statusLabel('watching', t(lang))}"`)
      expect(serverMessage(lang, 'list.scoreNotAvailable')).toContain(`"${statusLabel('plan_to_watch', t(lang))}"`)
    }
  })

  it('la suite del cliente no importa nada de server/ (R6-Q1)', () => {
    const files = readdirSync(TESTS_DIR).filter((f) => /\.(js|jsx)$/.test(f))
    expect(files.length).toBeGreaterThan(5)
    for (const file of files) {
      const source = readFileSync(join(TESTS_DIR, file), 'utf8')
      expect(source, file).not.toMatch(/(?:from|import\()\s*['"][./]*\/server\//)
    }
  })

  it('un estado desconocido se muestra tal cual', () => {
    expect(statusLabel('rewatching', t('en'))).toBe('rewatching')
  })
})
