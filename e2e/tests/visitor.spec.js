// QA-26: ver sin cuenta de punta a punta (contrato C-10, PLAN-R11; BACK-22 + FRONT-22), a 375 y 1280 px.
// Visitante: Explorar → ficha → «Crear cuenta» → registro → vuelve a la misma ficha y puntúa.
// QA-27 (C-11): el visitante busca sin cuenta (sugerencias, /buscar y la ficha del resultado).
// Cerrar sesión en una ficha la deja como visitante.
// En ningún momento un visitante pide /api/me/* ni ve un 401.
import { test, expect } from '@playwright/test'

const PASSWORD = 'contraseña123'
const CARD = 'Crea una cuenta para guardar este anime en tu lista y puntuarlo'
const NOTICE = 'Inicia sesión o crea una cuenta para continuar'

function uniqueUser(testInfo, prefix) {
  const suffix = `${Date.now().toString(36)}${testInfo.project.name.length}${testInfo.repeatEachIndex}`
  return `${prefix}_${suffix}`.slice(0, 30)
}

// Anota las peticiones a la API y las respuestas 401 mientras dure la prueba.
// `seen.visitor` es la foto de lo que pidió el visitante: se toma al recibir la respuesta 201 de
// /api/auth/register. Antes de esa respuesta el navegador no puede pedir nada de la cuenta nueva,
// así que todo lo anotado hasta ese punto es del visitante, y lo posterior no se mide.
function watchApi(page) {
  const seen = { me: [], search: [], unauthorized: [], visitor: undefined }
  page.on('request', (r) => {
    const { pathname } = new URL(r.url())
    if (pathname.startsWith('/api/me/')) seen.me.push(`${r.method()} ${pathname}`)
    if (pathname === '/api/anime/search') seen.search.push(r.url())
  })
  page.on('response', (r) => {
    const { pathname } = new URL(r.url())
    if (r.status() === 401 && pathname.startsWith('/api/') && !r.url().includes('/api/auth/me')) {
      seen.unauthorized.push(pathname)
    }
    if (r.request().method() === 'POST' && pathname === '/api/auth/register' && r.status() === 201 && !seen.visitor) {
      seen.visitor = { me: [...seen.me], unauthorized: [...seen.unauthorized] }
    }
  })
  return seen
}

// A 375 px la navegación puede ir dentro de un menú compacto.
async function openMenuIfCollapsed(page) {
  const menu = page.getByRole('button', { name: /^menú$/i })
  if (await menu.isVisible().catch(() => false)) {
    if ((await menu.getAttribute('aria-expanded')) !== 'true') await menu.click()
  }
}

async function expectNoHorizontalScroll(page, where) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow, `scroll horizontal en ${where}`).toBeLessThanOrEqual(0)
}

async function clickHalf(rating, name) {
  const radio = rating.getByRole('radio', { name })
  const id = await radio.getAttribute('id')
  await (id ? rating.locator(`label[for="${id}"]`) : radio).click()
  return radio
}

test('visitante: Explorar → ficha → «Crear cuenta» → registro → vuelve a la ficha y puntúa', async ({ page }, testInfo) => {
  const username = uniqueUser(testInfo, 'vis')
  const seen = watchApi(page)
  let fichaPath

  await test.step('Explorar sin cuenta, con la barra del visitante', async () => {
    await page.goto('/')
    await expect(page).toHaveURL(/\/$/)
    const card = page.locator('a[href^="/anime/"]').first()
    await expect(card).toBeVisible()
    await openMenuIfCollapsed(page)
    const header = page.locator('header')
    await expect(header.getByRole('link', { name: 'Iniciar sesión' })).toBeVisible()
    await expect(header.getByRole('link', { name: 'Crear cuenta' })).toBeVisible()
    await expect(header.getByRole('link', { name: 'Mi lista' })).toHaveCount(0)
    await expect(header.getByRole('link', { name: 'Amigos' })).toHaveCount(0)
    await expectNoHorizontalScroll(page, 'Explorar (visitante)')
  })

  await test.step('abrir una ficha: tarjeta «Crea una cuenta…» en lugar de «Mi lista»', async () => {
    await page.goto('/')
    const card = page.locator('a[href^="/anime/"]').first()
    fichaPath = new URL(await card.evaluate((a) => a.href)).pathname
    await card.click()
    await expect(page).toHaveURL(new RegExp(`${fichaPath}$`))
    await expect(page.getByText(CARD)).toBeVisible()
    await expect(page.getByRole('group', { name: 'Puntuación' })).toHaveCount(0)
    await expectNoHorizontalScroll(page, 'ficha (visitante)')
  })

  await test.step('«Crear cuenta» de la tarjeta → registro con el aviso', async () => {
    const box = page.getByText(CARD).locator('xpath=ancestor::*[.//a[@href="/registro"]][1]')
    await box.getByRole('link', { name: 'Crear cuenta' }).click()
    await expect(page).toHaveURL(/\/registro$/)
    await expect(page.getByText(NOTICE)).toBeVisible()
  })

  await test.step('registrarse → vuelve a la misma ficha', async () => {
    await page.getByLabel('Nombre de usuario').fill(username)
    await page.getByLabel('Email').fill(`${username}@example.com`)
    await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD)
    await page.getByLabel('Repite la contraseña').fill(PASSWORD)
    await page.getByRole('button', { name: 'Crear cuenta' }).click()
    await expect(page).toHaveURL(new RegExp(`${fichaPath}$`))
    await expect(page.getByText(CARD)).toHaveCount(0)
  })

  // Hasta la respuesta del registro era visitante: ni una petición a /api/me/* ni un 401 en las rutas abiertas.
  // GET /api/auth/me (la comprobación de sesión al arrancar) sí da 401: decisión del Lead.
  expect(seen.visitor, 'se registró la cuenta (respuesta 201)').toBeDefined()
  expect(seen.visitor.me, 'peticiones a /api/me/* siendo visitante').toEqual([])
  expect(seen.visitor.unauthorized, 'respuestas 401 siendo visitante').toEqual([])

  await test.step('ya con cuenta: la guarda y la puntúa', async () => {
    const malId = fichaPath.split('/').pop()
    expect((await page.context().request.put(`/api/me/list/${malId}`, { data: { status: 'watched' } })).ok()).toBe(true)
    await page.reload()
    const rating = page.getByRole('region', { name: 'Mi lista' }).getByRole('group', { name: 'Puntuación' })
    await expect(rating).toBeVisible()
    const saved = page.waitForResponse((r) => r.url().endsWith(`/api/me/list/${malId}`) && r.request().method() === 'PATCH')
    await clickHalf(rating, '4 estrellas')
    expect((await saved).status()).toBe(200)
    const entry = await (await page.context().request.get(`/api/me/list/${malId}`)).json()
    expect(entry.entry.score).toBe(8)
  })
})

// Desde BACK-23 + FRONT-23 (C-11) la búsqueda es abierta: el visitante busca sin pasar por el login.
test('visitante busca y ve resultados: sugerencias en la barra, Enter → /buscar, abre la ficha', async ({ page }) => {
  const seen = watchApi(page)
  await page.goto('/')
  const search = page.getByRole('combobox', { name: 'Buscar anime' })
  await search.fill('bebop')
  const option = page.getByRole('option', { name: /Cowboy Bebop/ })
  await expect(option).toBeVisible()
  expect(seen.search.length, 'el visitante recibe sugerencias').toBeGreaterThan(0)

  await search.press('Escape')
  await search.press('Enter')
  await expect(page).toHaveURL(/\/buscar\?q=bebop$/)
  await expect(page.getByText(NOTICE)).toHaveCount(0)
  const result = page.locator('.anime-grid').getByRole('link', { name: /Cowboy Bebop/ }).first()
  await expect(result).toBeVisible()
  await expectNoHorizontalScroll(page, 'búsqueda (visitante)')

  await result.click()
  await expect(page).toHaveURL(/\/anime\/\d+$/)
  await expect(page.getByText(CARD)).toBeVisible()
  expect(seen.me, 'peticiones a /api/me/* siendo visitante').toEqual([])
  expect(seen.unauthorized, 'respuestas 401 siendo visitante').toEqual([])
})

test('visitante entra directo a /buscar?q=… y ve los resultados (sin login)', async ({ page }) => {
  const seen = watchApi(page)
  await page.goto('/buscar?q=bebop')
  await expect(page.locator('.anime-grid').getByRole('link', { name: /Cowboy Bebop/ }).first()).toBeVisible()
  await expect(page).toHaveURL(/\/buscar\?q=bebop$/)
  const res = await page.context().request.get('/api/anime/search?q=bebop')
  expect(res.status()).toBe(200)
  expect(seen.unauthorized).toEqual([])
})

test('ficha con datos al estilo AniList: sin nota ni episodios y sinopsis con un enlace larguísimo, sin scroll horizontal', async ({ page }) => {
  const longUrl = `https://example.com/${'a'.repeat(400)}`
  await page.route('**/api/anime/1', async (route) => {
    const res = await route.fetch()
    const body = await res.json()
    body.anime = { ...body.anime, score: null, scoredBy: null, episodes: null, rank: null, synopsis: `Mira ${longUrl}
Segunda línea.` }
    await route.fulfill({ response: res, json: body })
  })
  await page.goto('/anime/1')
  await expect(page.locator('.synopsis')).toContainText(longUrl)
  await expect(page.getByText('Sin puntuación todavía')).toBeVisible()
  await expect(page.locator('dl.facts')).toContainText('Desconocido')
  await expect(page.locator('body')).not.toContainText('MyAnimeList')
  await expectNoHorizontalScroll(page, 'ficha con sinopsis larga')
  const box = await page.locator('.synopsis').boundingBox()
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize().width)
})

test('cerrar sesión en una ficha la deja como visitante; en Mi lista va al login', async ({ page }, testInfo) => {
  const username = uniqueUser(testInfo, 'vlo')
  const api = page.context().request
  expect((await api.post('/api/auth/register', { data: { username, email: `${username}@example.com`, password: PASSWORD } })).status()).toBe(201)

  await page.goto('/anime/1')
  await expect(page.getByRole('region', { name: 'Mi lista' })).toBeVisible()
  await openMenuIfCollapsed(page)
  await page.locator('header').getByRole('button', { name: 'Cerrar sesión' }).click()
  await expect(page).toHaveURL(/\/anime\/1$/)
  await expect(page.getByText(CARD)).toBeVisible()

  // Otra vez con sesión, ahora en una página privada.
  await page.goto('/login')
  await page.locator('#login').fill(username)
  await page.locator('#password').fill(PASSWORD)
  await page.locator('form button[type="submit"]').click()
  await expect(page).toHaveURL(/\/$/)
  await page.goto('/mi-lista')
  await openMenuIfCollapsed(page)
  await page.locator('header').getByRole('button', { name: 'Cerrar sesión' }).click()
  await expect(page).toHaveURL(/\/login$/)
})

test('visitante en Noticias y en una ficha con cookie revocada: se ve como visitante, sin 401', async ({ page, browser }, testInfo) => {
  const username = uniqueUser(testInfo, 'vrv')
  // Sesión en esta página; otra sesión cambia el nombre → la cookie de esta página queda revocada.
  const api = page.context().request
  expect((await api.post('/api/auth/register', { data: { username, email: `${username}@example.com`, password: PASSWORD } })).status()).toBe(201)
  const other = await browser.newContext({ baseURL: testInfo.project.use.baseURL })
  expect((await other.request.post('/api/auth/login', { data: { login: username, password: PASSWORD } })).ok()).toBe(true)
  const renamed = `${username.slice(0, 28)}_x`
  expect((await other.request.patch('/api/me/account/username', { data: { username: renamed, password: PASSWORD } })).ok()).toBe(true)
  await other.close()

  const seen = watchApi(page)
  await page.goto('/noticias')
  await expect(page).toHaveURL(/\/noticias$/)
  await page.goto('/anime/1')
  await expect(page).toHaveURL(/\/anime\/1$/)
  await expect(page.getByText(CARD)).toBeVisible()
  expect(seen.unauthorized.filter((p) => !p.startsWith('/api/me/')), '401 en rutas abiertas').toEqual([])
})
