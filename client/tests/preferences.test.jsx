// QA-29: avisos por correo y selector de idioma guardado en la cuenta (contrato C-12; FRONT-24).
// Interruptor #email-notifications en «Editar perfil» (ProfileSettings) y selector ES/EN de la barra
// (NavBar → LanguageSelector). Con sesión, cada cambio manda PATCH /me/account/preferences; el
// visitante no manda nada. Sin jest-dom: las aserciones son planas (textContent, checked, getAttribute).
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, waitFor, within, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { AuthProvider, useAuth } from '../src/context/AuthContext.jsx'
import { LanguageProvider } from '../src/context/LanguageContext.jsx'
import { LANGUAGE_STORAGE_KEY } from '../src/i18n/language.js'
import ProfileSettings from '../src/components/ProfileSettings.jsx'
import NavBar from '../src/components/NavBar.jsx'
import { response, stubFetch, deferred } from './helpers.js'

const USER = { id: 7, username: 'otaku', email: 'otaku@example.com', hasAvatar: false, avatarUrl: null, lang: 'es', emailNotifications: true }

// Espera a que la comprobación de sesión termine (con o sin usuario).
function SessionReady({ children }) {
  const { status } = useAuth()
  if (status !== 'ready') return null
  return children
}

// Monta con AuthProvider y LanguageProvider. session: usuario (sesión abierta) o null (visitante).
// prefs(init): respuesta de PATCH /me/account/preferences; por defecto devuelve el usuario con el cambio.
function renderWithAuth(ui, { session = USER, lang = 'es', prefs } = {}) {
  localStorage.setItem(LANGUAGE_STORAGE_KEY, lang)
  const calls = []
  stubFetch((url, init = {}) => {
    const path = url.replace(/^\/api/, '')
    if (path === '/auth/me') return session ? response({ user: session }) : response({ error: 'Necesitas iniciar sesión' }, { status: 401 })
    if (path === '/me/account/preferences') {
      const body = JSON.parse(init.body)
      calls.push({ method: init.method, body })
      return prefs ? prefs(init) : response({ user: { ...session, ...body } })
    }
    return response({ items: [], pagination: { page: 1, lastPage: 1, hasNextPage: false } })
  })
  const utils = render(
    <MemoryRouter initialEntries={['/']}>
      <LanguageProvider>
        <AuthProvider>
          <SessionReady>{ui}</SessionReady>
        </AuthProvider>
      </LanguageProvider>
    </MemoryRouter>,
  )
  return { ...utils, calls }
}

const checkbox = () => screen.findByRole('checkbox', { name: /avisarme por correo/i })
const statusText = () => screen.getByRole('status').textContent.trim()

// jsdom no implementa ResizeObserver ni matchMedia, que usa la barra de navegación.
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

describe('interruptor de avisos por correo (ProfileSettings)', () => {
  const settings = () => <ProfileSettings onRenamed={() => {}} />

  async function openPanel(user, opts = {}) {
    const utils = renderWithAuth(settings(), { session: user, ...opts })
    await userEvent.click(await screen.findByRole('button', { name: 'Editar perfil' }))
    return utils
  }

  it('«Editar perfil» abre el panel con el encabezado «Avisos por correo» y la casilla etiquetada', async () => {
    await openPanel(USER)
    const heading = screen.getByRole('heading', { level: 3, name: 'Avisos por correo' })
    expect(heading.tagName).toBe('H3')
    const box = await checkbox()
    expect(box.checked).toBe(true)
    expect(box.id).toBe('email-notifications')
    expect(box.type).toBe('checkbox')
    expect(box.getAttribute('aria-busy')).toBe('false')
  })

  it('con avisos apagados en la cuenta, la casilla sale sin marcar', async () => {
    await openPanel({ ...USER, emailNotifications: false })
    expect((await checkbox()).checked).toBe(false)
  })

  it('al apagarla manda PATCH { emailNotifications: false } y muestra «Guardado»', async () => {
    const { calls } = await openPanel(USER)
    const box = await checkbox()
    await userEvent.click(box)
    await waitFor(() => expect(statusText()).toBe('Guardado'))
    expect(calls).toEqual([{ method: 'PATCH', body: { emailNotifications: false } }])
    expect(box.checked).toBe(false)
  })

  it('mientras guarda: «Guardando…» en status y aria-busy="true" en la casilla', async () => {
    const pending = deferred()
    const { calls } = await openPanel(USER, { prefs: () => pending.promise })
    const box = await checkbox()
    await userEvent.click(box)
    expect(statusText()).toBe('Guardando…')
    expect(box.getAttribute('aria-busy')).toBe('true')
    await act(async () => {
      pending.resolve(response({ user: { ...USER, emailNotifications: false } }))
      await pending.promise
    })
    await waitFor(() => expect(box.getAttribute('aria-busy')).toBe('false'))
    expect(calls).toHaveLength(1)
  })

  it('un segundo clic mientras guarda no manda otra petición', async () => {
    const pending = deferred()
    const { calls } = await openPanel(USER, { prefs: () => pending.promise })
    const box = await checkbox()
    await userEvent.click(box)
    await userEvent.click(box)
    expect(calls).toHaveLength(1)
    await act(async () => {
      pending.resolve(response({ user: { ...USER, emailNotifications: false } }))
      await pending.promise
    })
  })

  it('si falla: alerta «No se pudo guardar el cambio. Inténtalo de nuevo.» y la casilla vuelve a su valor', async () => {
    await openPanel(USER, { prefs: () => response({ error: 'Error interno' }, { status: 500 }) })
    const box = await checkbox()
    await userEvent.click(box)
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe('No se pudo guardar el cambio. Inténtalo de nuevo.')
    expect(box.checked).toBe(true)
    expect(box.getAttribute('aria-busy')).toBe('false')
  })

  it('en inglés, la etiqueta y los estados salen en inglés', async () => {
    renderWithAuth(settings(), { session: USER, lang: 'en' })
    await userEvent.click(await screen.findByRole('button', { name: 'Edit profile' }))
    expect(screen.getByRole('heading', { level: 3, name: 'Email notifications' })).toBeTruthy()
    const box = await screen.findByRole('checkbox', { name: 'Email me when someone sends or accepts a friend request' })
    await userEvent.click(box)
    await waitFor(() => expect(statusText()).toBe('Saved'))
  })
})

describe('selector de idioma (NavBar → LanguageSelector)', () => {
  // La barra pinta el selector en el menú de escritorio y en el móvil: se usa el primero.
  // Se espera a la sesión (la barra sale tras la comprobación de /auth/me).
  const languageGroup = async () => (await screen.findAllByRole('group', { name: 'Idioma' }))[0]
  const english = async () => within(await languageGroup()).getByRole('button', { name: 'English' })
  const spanish = async () => within(await languageGroup()).getByRole('button', { name: 'Español' })

  it('visitante: cambiar de idioma no manda ninguna petición a /api/me/*', async () => {
    const { calls } = renderWithAuth(<NavBar />, { session: null })
    await userEvent.click(await english())
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('en')
    expect(calls).toEqual([])
  })

  it('con sesión: cambiar a inglés manda PATCH { lang: "en" } y no muestra error', async () => {
    const { calls } = renderWithAuth(<NavBar />, { session: USER })
    await userEvent.click(await english())
    await waitFor(() => expect(calls).toEqual([{ method: 'PATCH', body: { lang: 'en' } }]))
    expect(screen.queryByRole('alert')).toBeNull()
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('en')
  })

  it('con sesión y fallo del servidor: el idioma se queda en inglés y no sale error', async () => {
    const { calls } = renderWithAuth(<NavBar />, { session: USER, prefs: () => response({ error: 'x' }, { status: 500 }) })
    // Se guarda la referencia antes: al cambiar, la barra pasa a inglés y el grupo ya no se llama «Idioma».
    const enButton = await english()
    await userEvent.click(enButton)
    await waitFor(() => expect(calls).toHaveLength(1))
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('en')
    expect(enButton.getAttribute('aria-pressed')).toBe('true')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('aria-pressed marca el idioma activo y pulsar el activo no manda nada', async () => {
    const { calls } = renderWithAuth(<NavBar />, { session: USER, lang: 'es' })
    expect((await spanish()).getAttribute('aria-pressed')).toBe('true')
    expect((await english()).getAttribute('aria-pressed')).toBe('false')
    await userEvent.click(await spanish())
    expect(calls).toEqual([])
  })
})
