// QA-20: idioma según el dispositivo de punta a punta (contrato C-5; BACK-18 + FRONT-13/14).
// en-US ve la UI y los mensajes del servidor en inglés; es-ES, en español. El selector manda
// sobre el dispositivo y dura al recargar. Cada petición a /api lleva Accept-Language.
import { test, expect } from '@playwright/test'

const PASSWORD = 'contraseña123'

function uniqueUser(testInfo, prefix) {
  const suffix = `${Date.now().toString(36)}${testInfo.project.name.length}${testInfo.repeatEachIndex}`
  return `${prefix}_${suffix}`.slice(0, 30)
}

async function seedUser(page, username) {
  const api = page.context().request
  const reg = await api.post('/api/auth/register', { data: { username, email: `${username}@example.com`, password: PASSWORD } })
  expect(reg.status()).toBe(201)
  expect((await api.put('/api/me/list/1', { data: { status: 'watching', episodesWatched: 3 } })).ok()).toBe(true)
  // La sesión de la API se quita: el login se hace desde la página.
  await page.context().clearCookies()
}

// Guarda el Accept-Language de cada petición a /api que hace la página.
function recordAcceptLanguage(page) {
  const seen = []
  page.on('request', (req) => {
    if (new URL(req.url()).pathname.startsWith('/api/')) seen.push(req.headers()['accept-language'])
  })
  return seen
}

// En móvil el selector está dentro del menú.
async function languageGroup(page, name) {
  const toggle = page.locator('button.nav-toggle')
  if (await toggle.isVisible()) await toggle.click()
  const group = page.getByRole('group', { name })
  await expect(group).toBeVisible()
  return group
}

const SPANISH_WORDS = /\b(Iniciar sesión|Crear cuenta|Mi lista|Explorar|Noticias|Amigos|Viendo|Quiero ver|Visto|Abandonado|Contraseña|Cerrar sesión)\b/

test.describe('dispositivo en inglés (en-US)', () => {
  test.use({ locale: 'en-US' })

  test('UI y mensajes del servidor en inglés; Accept-Language: en', async ({ page }, testInfo) => {
    const username = uniqueUser(testInfo, 'e2en')
    await seedUser(page, username)
    const sent = recordAcceptLanguage(page)

    await page.goto('/login')
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(page.getByRole('heading', { name: 'Log in', level: 1 })).toBeVisible()

    // Error del servidor real, traducido por BACK-18.
    await page.getByLabel('Email or username').fill(username)
    await page.getByLabel('Password').fill('otra-clave-mala')
    await page.getByRole('button', { name: 'Log in' }).last().click()
    await expect(page.getByRole('alert')).toHaveText('Wrong username, email or password')

    // Esperar a que el login responda 200 (la cookie de sesión): sin esto, el goto de abajo puede
    // ganarle a la petición y /mi-lista redirige a /login (carrera del test, no de la app).
    const loggedIn = page.waitForResponse((r) => r.url().includes('/api/auth/login') && r.status() === 200)
    await page.getByLabel('Password').fill(PASSWORD)
    await page.getByRole('button', { name: 'Log in' }).last().click()
    await loggedIn
    await page.goto('/mi-lista')
    await expect(page.getByRole('heading', { name: 'My list' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Cowboy Bebop' })).toBeVisible()
    for (const tab of ['Watching', 'Plan to watch', 'Watched', 'Dropped']) {
      await expect(page.getByRole('link', { name: new RegExp(`^${tab}`) }).first()).toBeVisible()
    }
    expect(await page.locator('main').innerText()).not.toMatch(SPANISH_WORDS)

    expect(sent.length).toBeGreaterThan(0)
    expect(new Set(sent)).toEqual(new Set(['en']))
  })
})

test.describe('dispositivo en español (es-ES)', () => {
  test.use({ locale: 'es-ES' })

  test('UI y mensajes del servidor en español; Accept-Language: es', async ({ page }, testInfo) => {
    const username = uniqueUser(testInfo, 'e2es')
    await seedUser(page, username)
    const sent = recordAcceptLanguage(page)

    await page.goto('/login')
    await expect(page.locator('html')).toHaveAttribute('lang', 'es')
    await expect(page.getByRole('heading', { name: 'Iniciar sesión', level: 1 })).toBeVisible()
    await page.getByLabel('Email o nombre de usuario').fill(username)
    await page.getByLabel('Contraseña').fill('otra-clave-mala')
    await page.getByRole('button', { name: 'Entrar', exact: true }).click()
    await expect(page.getByRole('alert')).toHaveText('Usuario, email o contraseña incorrectos')

    await page.getByLabel('Contraseña').fill(PASSWORD)
    await page.getByRole('button', { name: 'Entrar', exact: true }).click()
    await page.goto('/mi-lista')
    await expect(page.getByRole('heading', { name: 'Mi lista' })).toBeVisible()
    await expect(page.getByRole('link', { name: /^Viendo/ }).first()).toBeVisible()

    expect(sent.length).toBeGreaterThan(0)
    expect(new Set(sent)).toEqual(new Set(['es']))
  })
})

test.describe('selector de idioma', () => {
  test.use({ locale: 'en-US' })

  test('elegir Español en un dispositivo en inglés: cambia al momento, se guarda y dura al recargar', async ({ page }) => {
    await page.goto('/login')
    await expect(page.getByRole('heading', { name: 'Log in', level: 1 })).toBeVisible()

    const group = await languageGroup(page, 'Language')
    await expect(group.getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'true')
    await group.getByRole('button', { name: 'Español' }).click()
    await expect(page.locator('html')).toHaveAttribute('lang', 'es')
    await expect(page.getByRole('heading', { name: 'Iniciar sesión', level: 1 })).toBeVisible()
    expect(await page.evaluate(() => localStorage.getItem('animestack_lang'))).toBe('es')

    const sent = recordAcceptLanguage(page)
    await page.reload()
    await expect(page.getByRole('heading', { name: 'Iniciar sesión', level: 1 })).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('lang', 'es')
    // Tras recargar, las peticiones (p. ej. /api/auth/me) ya salen en español.
    await expect.poll(() => sent.length).toBeGreaterThan(0)
    expect(new Set(sent)).toEqual(new Set(['es']))

    // Y de vuelta a inglés.
    const again = await languageGroup(page, 'Idioma')
    await again.getByRole('button', { name: 'English' }).click()
    await expect(page.getByRole('heading', { name: 'Log in', level: 1 })).toBeVisible()
    expect(await page.evaluate(() => localStorage.getItem('animestack_lang'))).toBe('en')
  })

  test('sin scroll horizontal con la UI en inglés', async ({ page }) => {
    for (const path of ['/', '/login', '/registro']) {
      await page.goto(path)
      await expect(page.locator('html')).toHaveAttribute('lang', 'en')
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
    }
  })
})
