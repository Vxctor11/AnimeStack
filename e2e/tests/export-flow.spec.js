// Enlace público de la lista de punta a punta (C-2), a 375 y 1280 px.
// Ronda 7 (C-1 v4): la exportación CSV/JSON ya no existe; Mi lista no tiene la región «Exportar mi lista».
// /mi-lista → crear enlace → abrirlo sin sesión → revocarlo → el enlace muestra el 404 amigable.
import { test, expect } from '@playwright/test'

const PASSWORD = 'contraseña123'

function uniqueUser(testInfo) {
  const suffix = `${Date.now().toString(36)}${testInfo.project.name.length}${testInfo.repeatEachIndex}`
  return `e2x_${suffix}`.slice(0, 30)
}

// Registro y lista de partida por API (comparten la cookie con la página).
async function seedUser(page, username) {
  const api = page.context().request
  const reg = await api.post('/api/auth/register', { data: { username, email: `${username}@example.com`, password: PASSWORD } })
  expect(reg.status()).toBe(201)
  expect((await api.put('/api/me/list/1', { data: { status: 'watched', score: 9 } })).ok()).toBe(true)
  expect((await api.put('/api/me/list/21', { data: { status: 'watching', episodesWatched: 3 } })).ok()).toBe(true)
}

test('enlace público: Mi lista sin exportar → crear enlace → abrir sin sesión → revocar → 404 amigable', async ({ page, browser }, testInfo) => {
  const username = uniqueUser(testInfo)
  await seedUser(page, username)
  await page.goto('/mi-lista?estado=visto')
  await expect(page.getByRole('link', { name: 'Cowboy Bebop' })).toBeVisible()

  await test.step('Mi lista ya no tiene la exportación (C-1 v4)', async () => {
    await expect(page.getByRole('region', { name: 'Exportar mi lista' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /^Exportar (CSV|JSON)$/ })).toHaveCount(0)
    await expect(page.getByLabel('Exportar', { exact: true })).toHaveCount(0)
    // El endpoint tampoco: con sesión, 404 como cualquier ruta desconocida bajo /api/me.
    const res = await page.context().request.get('/api/me/export?format=csv')
    expect(res.status()).toBe(404)
  })

  let shareUrl
  await test.step('crear un enlace público de toda la lista', async () => {
    await page.getByText('Enlaces públicos', { exact: true }).click()
    await expect(page.getByText('Aún no has creado ningún enlace')).toBeVisible()
    await page.getByRole('button', { name: 'Crear enlace' }).click()
    const input = page.getByLabel('Enlace público')
    await expect(input).toBeVisible()
    shareUrl = await input.inputValue()
    expect(shareUrl).toMatch(/\/compartida\/[A-Za-z0-9_-]{43}$/)
  })

  // Contexto nuevo: sin cookies, como una ventana privada.
  const anon = await browser.newContext({ viewport: page.viewportSize(), isMobile: testInfo.project.use.isMobile, hasTouch: testInfo.project.use.hasTouch })
  const anonPage = await anon.newPage()

  await test.step('el enlace abre sin sesión, en solo lectura y sin email', async () => {
    expect(await anon.cookies()).toEqual([])
    // C-1 v4 (enmienda): sin sesión, /api/me/export da 401 como el resto de /api/me.
    expect((await anon.request.get('/api/me/export?format=csv')).status()).toBe(401)
    await anonPage.goto(shareUrl)
    await expect(anonPage.getByRole('heading', { name: `La lista de @${username}` })).toBeVisible()
    await expect(anonPage.getByText('Cowboy Bebop')).toBeVisible()
    await expect(anonPage.getByText('One Piece')).toBeVisible()
    await expect(anonPage.locator('body')).not.toContainText('@example.com')
    await expect(anonPage.getByRole('link', { name: 'Cowboy Bebop' })).toHaveCount(0)
  })

  await test.step('revocar desde /mi-lista', async () => {
    page.once('dialog', (dialog) => dialog.accept())
    await page.getByRole('button', { name: 'Revocar' }).click()
    await expect(page.getByText(/Revocado el/)).toBeVisible()
    await expect(page.getByLabel('Enlace público')).toHaveCount(0)
  })

  await test.step('el enlace revocado muestra el 404 amigable', async () => {
    await anonPage.reload()
    await expect(anonPage.getByText('Este enlace no existe o fue revocado')).toBeVisible()
    await expect(anonPage.getByRole('link', { name: 'Ir a AnimeStack' })).toBeVisible()
  })

  await test.step('un token inventado también da el 404 amigable', async () => {
    await anonPage.goto(`/compartida/${'A'.repeat(43)}`)
    await expect(anonPage.getByText('Este enlace no existe o fue revocado')).toBeVisible()
  })

  await test.step('sin scroll horizontal en /mi-lista ni en la vista pública', async () => {
    for (const p of [page, anonPage]) {
      const overflow = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      expect(overflow).toBeLessThanOrEqual(0)
    }
  })

  await anon.close()
})
