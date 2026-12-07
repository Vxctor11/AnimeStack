// QA-25: recuperar la contraseña en el front (contrato C-9, PLAN-R10 §1; FRONT-21).
// Login → «¿Olvidaste tu contraseña?» → /recuperar (siempre el mismo mensaje) → correo →
// /restablecer#token=… (el token se lee del fragmento y se borra de la URL) → «Iniciar sesión».
// Se monta con BrowserRouter sobre el history de jsdom, como en main.jsx: así window.location es real.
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
import { deferred, response, stubFetch } from './helpers.js'

const TOKEN = 'Qx7_-' + 'a'.repeat(38) // 43 caracteres base64url, como 32 bytes
const USER = { id: 1, username: 'otaku', email: 'otaku@example.com', hasAvatar: false }

// Textos fijados por C-9 en español; el inglés sale de la misma clave del diccionario en.
const SENT_ES = 'Si hay una cuenta con ese correo, te enviamos un enlace. Revisa también el spam.'
const FORGOT_ES = '¿Olvidaste tu contraseña?'
function keyOf(text) {
  const key = Object.keys(es).find((k) => es[k] === text)
  if (!key) throw new Error(`No hay ninguna clave en es.js con el texto «${text}»`)
  return key
}
const inLang = (lang, text) => (lang === 'es' ? text : en[keyOf(text)])

function setup({ path, lang = 'es', session = null, api = {} }) {
  localStorage.setItem(LANGUAGE_STORAGE_KEY, lang)
  window.history.replaceState(null, '', path)
  const fetchMock = stubFetch((url, init) => {
    if (url === '/api/auth/me') {
      // session puede ser una función: la sesión cambia entre una comprobación y la siguiente.
      const current = typeof session === 'function' ? session() : session
      return current ? response({ user: current }) : response({ error: 'x' }, { status: 401 })
    }
    const handler = api[url]
    if (handler) return handler(init)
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

const calls = (fetchMock, url) => fetchMock.mock.calls.filter(([u]) => u === url)
const bodyOf = (call) => JSON.parse(call[1].body)
const submitButton = (f) => f.querySelector('button[type="submit"]')
// La tarjeta de la página (la barra también tiene «Iniciar sesión» sin sesión).
const card = async () => within(await waitFor(() => {
  const el = document.querySelector('.auth-card')
  if (!el) throw new Error('sin .auth-card')
  return el
}))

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

describe('login: enlace «¿Olvidaste tu contraseña?» (C-9)', () => {
  it.each(['es', 'en'])('%s: el login lleva a /recuperar', async (lang) => {
    const { user } = setup({ path: '/login', lang })
    const link = await screen.findByRole('link', { name: inLang(lang, FORGOT_ES) })
    await user.click(link)
    await waitFor(() => expect(window.location.pathname).toBe('/recuperar'))
    expect(await screen.findByRole('textbox')).toBeTruthy()
  })
})

describe('/recuperar (C-9)', () => {
  it.each(['es', 'en'])('%s: manda el email y muestra siempre el mismo mensaje', async (lang) => {
    const { fetchMock, user } = setup({
      path: '/recuperar',
      lang,
      api: { '/api/auth/forgot-password': () => response(null, { status: 204 }) },
    })
    const input = await screen.findByRole('textbox')
    expect(input.getAttribute('type')).toBe('email')
    await user.type(input, '  Otaku@Example.com ')
    await user.click(submitButton(input.closest('form')))

    expect(await screen.findByText(inLang(lang, SENT_ES))).toBeTruthy()
    const [call] = calls(fetchMock, '/api/auth/forgot-password')
    expect(call[1].method).toBe('POST')
    expect(bodyOf(call).email.trim().toLowerCase()).toBe('otaku@example.com')
    expect(new Headers(call[1].headers).get('Accept-Language')).toBe(lang)
  })

  it('el mensaje de éxito se anuncia (role status o alert) y no dice si la cuenta existe', async () => {
    const { user } = setup({ path: '/recuperar', api: { '/api/auth/forgot-password': () => response(null, { status: 204 }) } })
    const input = await screen.findByRole('textbox')
    await user.type(input, 'nadie@example.com')
    await user.click(submitButton(input.closest('form')))
    const message = await screen.findByText(SENT_ES)
    expect(message.closest('[role="status"],[role="alert"],[aria-live]')).not.toBeNull()
    expect(document.body.textContent).not.toMatch(/no existe|no encontr|not found|no account/i)
  })

  it('estado de carga: el botón se desactiva mientras espera y no manda dos veces', async () => {
    const pending = deferred()
    const { fetchMock, user } = setup({ path: '/recuperar', api: { '/api/auth/forgot-password': () => pending.promise } })
    const input = await screen.findByRole('textbox')
    await user.type(input, 'otaku@example.com')
    const button = submitButton(input.closest('form'))
    await user.click(button)
    await waitFor(() => expect(button.disabled).toBe(true))
    await user.click(button)
    expect(calls(fetchMock, '/api/auth/forgot-password')).toHaveLength(1)
    pending.resolve(response(null, { status: 204 }))
    expect(await screen.findByText(SENT_ES)).toBeTruthy()
  })

  it('email vacío o inválido: error en el campo, sin petición', async () => {
    const { fetchMock, user } = setup({ path: '/recuperar' })
    const input = await screen.findByRole('textbox')
    await user.click(submitButton(input.closest('form')))
    await user.type(input, 'no-es-email')
    await user.click(submitButton(input.closest('form')))
    expect(calls(fetchMock, '/api/auth/forgot-password')).toHaveLength(0)
    await waitFor(() => expect(input.getAttribute('aria-invalid')).toBe('true'))
  })

  it.each([
    ['429', () => response({ error: 'Demasiados intentos. Espera unos minutos y vuelve a probar.' }, { status: 429 }), 'Demasiados intentos. Espera unos minutos y vuelve a probar.'],
    ['sin red', () => Promise.reject(new TypeError('Failed to fetch')), null],
  ])('error (%s): se muestra con role alert y no sale el mensaje de enviado', async (_name, reply, text) => {
    const { user } = setup({ path: '/recuperar', api: { '/api/auth/forgot-password': reply } })
    const input = await screen.findByRole('textbox')
    await user.type(input, 'otaku@example.com')
    await user.click(submitButton(input.closest('form')))
    const alert = await screen.findByRole('alert')
    if (text) expect(alert.textContent).toContain(text)
    else expect(alert.textContent).toBe(es['error.network'])
    expect(screen.queryByText(SENT_ES)).toBeNull()
    expect(submitButton(input.closest('form'))?.disabled ?? false).toBe(false)
  })
})

describe('/restablecer: token en el fragmento (C-9)', () => {
  it('lee el token del fragmento y lo borra de la URL con replaceState, sin entrada nueva en el historial', async () => {
    const before = window.history.length
    setup({ path: `/restablecer#token=${TOKEN}` })
    await screen.findAllByLabelText(/contraseña/i)
    await waitFor(() => expect(window.location.hash).toBe(''))
    expect(window.location.pathname).toBe('/restablecer')
    expect(window.location.href).not.toContain(TOKEN)
    expect(window.history.length).toBe(before)
  })

  it('manda el token del fragmento y la contraseña nueva; luego mensaje de éxito con «Iniciar sesión»', async () => {
    const { fetchMock, user } = setup({
      path: `/restablecer#token=${TOKEN}`,
      api: { '/api/auth/reset-password': () => response(null, { status: 204 }) },
    })
    const [pass, repeat] = await screen.findAllByLabelText(/contraseña/i)
    await user.type(pass, 'nueva-clave-456')
    await user.type(repeat, 'nueva-clave-456')
    await user.click(submitButton(pass.closest('form')))

    const login = await (await card()).findByRole('link', { name: es['auth.loginTitle'] })
    expect(new URL(login.href).pathname).toBe('/login')
    expect(screen.getByRole('status').textContent).toBe(es['auth.resetDone'])
    // El foco pasa al título para que el lector anuncie el cambio de pantalla.
    await waitFor(() => expect(document.activeElement?.tagName).toBe('H1'))
    const [call] = calls(fetchMock, '/api/auth/reset-password')
    expect(bodyOf(call)).toEqual({ token: TOKEN, password: 'nueva-clave-456' })
    // Nunca va en la URL ni como parámetro.
    expect(fetchMock.mock.calls.every(([u]) => !u.includes(TOKEN))).toBe(true)
    // No inicia sesión sola: no se vuelve a pedir /api/auth/me como logueado ni navega a la portada.
    expect(window.location.pathname).not.toBe('/')
  })

  it('en inglés: etiquetas y éxito en inglés', async () => {
    const { user } = setup({
      path: `/restablecer#token=${TOKEN}`,
      lang: 'en',
      api: { '/api/auth/reset-password': () => response(null, { status: 204 }) },
    })
    const [pass, repeat] = await screen.findAllByLabelText(/password/i)
    await user.type(pass, 'new-password-456')
    await user.type(repeat, 'new-password-456')
    await user.click(submitButton(pass.closest('form')))
    expect(await (await card()).findByRole('link', { name: en['auth.loginTitle'] })).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/contraseña/i)
  })

  it.each([
    ['corta', '1234567', '1234567'],
    ['no coinciden', 'nueva-clave-456', 'otra-clave-789'],
  ])('contraseña %s: error en el campo, sin petición', async (_name, a, b) => {
    const { fetchMock, user } = setup({ path: `/restablecer#token=${TOKEN}` })
    const [pass, repeat] = await screen.findAllByLabelText(/contraseña/i)
    await user.type(pass, a)
    await user.type(repeat, b)
    await user.click(submitButton(pass.closest('form')))
    await waitFor(() => expect([pass, repeat].some((el) => el.getAttribute('aria-invalid') === 'true')).toBe(true))
    expect(calls(fetchMock, '/api/auth/reset-password')).toHaveLength(0)
  })

  // Como en el registro, los 72 bytes los comprueba el servidor: su 400 con fields va al campo.
  it('más de 72 bytes: el 400 del servidor con fields.password se pinta en el campo y sigue en el formulario', async () => {
    const message = 'La contraseña es demasiado larga (máx. 72 bytes)'
    const { user } = setup({
      path: `/restablecer#token=${TOKEN}`,
      api: { '/api/auth/reset-password': () => response({ error: 'Revisa los datos', fields: { password: message } }, { status: 400 }) },
    })
    const [pass, repeat] = await screen.findAllByLabelText(/contraseña/i)
    const long = 'ñ'.repeat(40)
    await user.type(pass, long)
    await user.type(repeat, long)
    await user.click(submitButton(pass.closest('form')))
    await waitFor(() => expect(pass.getAttribute('aria-invalid')).toBe('true'))
    expect(screen.getByText(message)).toBeTruthy()
    expect(screen.queryByText(es['auth.resetInvalidTitle'])).toBeNull()
  })

  it.each([
    ['sin fragmento', '/restablecer'],
    ['fragmento sin token', '/restablecer#otra=cosa'],
    ['token vacío', '/restablecer#token='],
  ])('%s: mensaje claro y enlace para pedir otro correo, sin formulario', async (_name, path) => {
    const { fetchMock } = setup({ path })
    const links = await screen.findAllByRole('link')
    expect(links.some((l) => new URL(l.href).pathname === '/recuperar'), 'falta el enlace a /recuperar').toBe(true)
    expect(screen.queryAllByLabelText(/contraseña/i)).toHaveLength(0)
    expect(calls(fetchMock, '/api/auth/reset-password')).toHaveLength(0)
  })

  // Forma real de BACK-21: token no válido → 400 { error } sin fields (HttpError 'auth.resetInvalid').
  it('400 sin fields (enlace no válido): pantalla «Enlace no válido» + enlace para pedir otro correo', async () => {
    const { user } = setup({
      path: `/restablecer#token=${TOKEN}`,
      api: { '/api/auth/reset-password': () => response({ error: 'El enlace no es válido o ya caducó' }, { status: 400 }) },
    })
    const message = es['auth.resetInvalid']
    const [pass, repeat] = await screen.findAllByLabelText(/contraseña/i)
    await user.type(pass, 'nueva-clave-456')
    await user.type(repeat, 'nueva-clave-456')
    await user.click(submitButton(pass.closest('form')))
    expect((await screen.findByRole('alert')).textContent).toBe(message)
    const links = screen.getAllByRole('link')
    expect(links.some((l) => new URL(l.href).pathname === '/recuperar')).toBe(true)
    expect(screen.queryAllByLabelText(/contraseña/i)).toHaveLength(0)
  })

  it.each([
    ['429', () => response({ error: 'Demasiados intentos de recuperación. Espera unos minutos y vuelve a probar.' }, { status: 429 })],
    ['sin red', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['500', () => response({ error: 'Error interno' }, { status: 500 })],
  ])('%s al guardar: alerta y se puede reintentar con el mismo enlace', async (_name, reply) => {
    let n = 0
    const { fetchMock, user } = setup({
      path: `/restablecer#token=${TOKEN}`,
      api: { '/api/auth/reset-password': () => (++n === 1 ? reply() : response(null, { status: 204 })) },
    })
    const [pass, repeat] = await screen.findAllByLabelText(/contraseña/i)
    await user.type(pass, 'nueva-clave-456')
    await user.type(repeat, 'nueva-clave-456')
    await user.click(submitButton(pass.closest('form')))
    await screen.findByRole('alert')
    expect(submitButton(pass.closest('form')).disabled).toBe(false)
    await user.click(submitButton(pass.closest('form')))
    expect(await (await card()).findByRole('link', { name: es['auth.loginTitle'] })).toBeTruthy()
    const sentTokens = calls(fetchMock, '/api/auth/reset-password').map((c) => bodyOf(c).token)
    expect(sentTokens).toEqual([TOKEN, TOKEN])
  })

  it('400 con errores de campo (contraseña): se muestran en el campo', async () => {
    const { user } = setup({
      path: `/restablecer#token=${TOKEN}`,
      api: {
        '/api/auth/reset-password': () =>
          response({ error: 'Revisa los datos', fields: { password: 'La contraseña debe tener al menos 8 caracteres' } }, { status: 400 }),
      },
    })
    const [pass, repeat] = await screen.findAllByLabelText(/contraseña/i)
    await user.type(pass, 'nueva-clave-456')
    await user.type(repeat, 'nueva-clave-456')
    await user.click(submitButton(pass.closest('form')))
    await waitFor(() => expect(pass.getAttribute('aria-invalid')).toBe('true'))
  })
})

describe('rutas públicas (C-9)', () => {
  it.each(['/recuperar', `/restablecer#token=${TOKEN}`])('%s se abre sin sesión', async (path) => {
    setup({ path })
    await screen.findAllByRole('button')
    expect(window.location.pathname).toBe(path.split('#')[0])
  })

  // Con sesión abierta (p. ej. abrió el correo en el mismo navegador) el enlace no debe perder el token.
  it('/restablecer con sesión abierta: no pierde el token', async () => {
    setup({ path: `/restablecer#token=${TOKEN}`, session: USER })
    await waitFor(() => expect(window.location.pathname).toBe('/restablecer'))
    expect((await screen.findAllByLabelText(/contraseña/i)).length).toBeGreaterThanOrEqual(2)
  })
})

// R11-Q1 (FRONT-22, corregido en 04bcc66): tras el 204 se vuelve a comprobar la sesión.
describe('restablecer con una sesión abierta en ese navegador (R11-Q1)', () => {
  async function resetAndClickLogin(user) {
    const [pass, repeat] = await screen.findAllByLabelText(/contraseña/i)
    await user.type(pass, 'nueva-clave-456')
    await user.type(repeat, 'nueva-clave-456')
    await user.click(submitButton(pass.closest('form')))
    const login = await (await card()).findByRole('link', { name: es['auth.loginTitle'] })
    await user.click(login)
  }

  it('la misma cuenta (el servidor revocó la sesión): «Iniciar sesión» muestra el formulario, no un usuario viejo', async () => {
    let revoked = false
    const { fetchMock, user } = setup({
      path: `/restablecer#token=${TOKEN}`,
      session: () => (revoked ? null : USER),
      api: {
        '/api/auth/reset-password': () => {
          revoked = true
          return response(null, { status: 204 })
        },
      },
    })
    await resetAndClickLogin(user)
    await waitFor(() => expect(window.location.pathname).toBe('/login'))
    expect(await screen.findByRole('heading', { level: 1, name: es['auth.loginTitle'] })).toBeTruthy()
    expect(document.querySelector('#login')).not.toBeNull()
    expect(screen.queryByRole('link', { name: es['nav.myList'] })).toBeNull()
    expect(calls(fetchMock, '/api/auth/me').length).toBeGreaterThanOrEqual(2)
  })

  it('otra cuenta (la sesión abierta sigue valiendo): la sesión se mantiene', async () => {
    const { user } = setup({
      path: `/restablecer#token=${TOKEN}`,
      session: USER,
      api: { '/api/auth/reset-password': () => response(null, { status: 204 }) },
    })
    await resetAndClickLogin(user)
    // Con sesión, /login la manda a la portada (PublicOnlyRoute) y la barra sigue siendo la de usuario.
    await waitFor(() => expect(window.location.pathname).toBe('/'))
    expect(await screen.findByRole('link', { name: es['nav.myList'] })).toBeTruthy()
  })
})

// Mismas claves en es y en para lo nuevo (regla C-5).
describe('diccionarios', () => {
  it('cada texto de C-9 tiene su clave en es y en', () => {
    for (const text of [SENT_ES, FORGOT_ES]) {
      const key = keyOf(text)
      expect(en[key], key).toBeTruthy()
      expect(en[key]).not.toBe(es[key])
    }
  })
})
