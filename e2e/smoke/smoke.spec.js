// QA-30 (parte 2): smoke de solo lectura contra la copia desplegada (Worker de Cloudflare + Render + TiDB).
// Solo GET y navegación: no se crean cuentas ni se cambia nada. Se ejecuta con
// playwright.smoke.config.js y BASE_URL. Sin BASE_URL no corre (ver la configuración).
import { test, expect } from '@playwright/test'

const BASE = new URL(process.env.BASE_URL ?? 'http://invalid.local').origin

// Errores de la consola que se esperan: un visitante siempre recibe 401 de /api/auth/me al abrir la
// app (decisión del Lead, ronda 11). Cualquier otro error cuenta.
function expectedConsoleError(msg) {
  return msg.text().includes('status of 401') && msg.location().url.includes('/api/auth/me')
}

// Por página: errores no esperados de la consola, excepciones y peticiones de fuentes.
function watch(page) {
  const errors = []
  const fontRequests = []
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !expectedConsoleError(msg)) errors.push(`consola: ${msg.text()} (${msg.location().url})`)
  })
  page.on('pageerror', (err) => errors.push(`excepción: ${err.message}`))
  page.on('request', (req) => {
    if (req.resourceType() === 'font') fontRequests.push(req.url())
  })
  return { errors, fontRequests }
}

async function expectNoHorizontalScroll(page, where) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow, `scroll horizontal en ${where}`).toBeLessThanOrEqual(0)
}

test.describe('smoke de solo lectura', () => {
  test('portada: «Animes del momento» con tarjetas', async ({ page }) => {
    const w = watch(page)
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Animes del momento' })).toBeVisible({ timeout: 90_000 })
    await expect(page.locator('a[href^="/anime/"]').first()).toBeVisible()
    await expectNoHorizontalScroll(page, 'portada')
    expect(w.errors).toEqual([])
  })

  test('ficha por enlace directo /anime/52991, y recarga en la misma ruta', async ({ page }) => {
    const w = watch(page)
    await page.goto('/anime/52991')
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/Frieren/i, { timeout: 90_000 })
    await expect(page.getByText('Crea una cuenta para guardar este anime en tu lista y puntuarlo')).toBeVisible()
    await expectNoHorizontalScroll(page, 'ficha')

    await page.reload()
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/Frieren/i)
    expect(w.errors).toEqual([])
  })

  test('búsqueda /buscar?q=frieren con resultados', async ({ page }) => {
    const w = watch(page)
    await page.goto('/buscar?q=frieren')
    const grid = page.locator('.anime-grid')
    await expect(grid.getByRole('link', { name: /Frieren/i }).first()).toBeVisible({ timeout: 90_000 })
    await expectNoHorizontalScroll(page, 'búsqueda')
    expect(w.errors).toEqual([])
  })

  test('noticias', async ({ page }) => {
    const w = watch(page)
    await page.goto('/noticias')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 90_000 })
    await expect(page.locator('h1')).toHaveText(/Noticias/)
    await expectNoHorizontalScroll(page, 'noticias')
    expect(w.errors).toEqual([])
  })

  test('/amigos y /mi-lista (privadas) redirigen a /login', async ({ page }) => {
    const w = watch(page)
    for (const path of ['/amigos', '/mi-lista']) {
      await page.goto(path)
      await expect(page).toHaveURL(/\/login$/, { timeout: 90_000 })
    }
    expect(w.errors).toEqual([])
  })

  test('una ruta inventada muestra «Esta página no existe», sin 404 del servidor', async ({ page }) => {
    const w = watch(page)
    const response = await page.goto('/ruta-que-no-existe-qa30')
    expect(response.status(), 'estado HTTP del documento').not.toBe(404)
    await expect(page.getByText('Esta página no existe')).toBeVisible({ timeout: 90_000 })
    expect(w.errors).toEqual([])
  })

  test('robots.txt: sin /api/ ni /anime/ bloqueados fuera de lo previsto', async ({ request }) => {
    const res = await request.get('/robots.txt')
    expect(res.status()).toBe(200)
    const text = await res.text()
    expect(text).toContain('Disallow: /api/')
    expect(text).toContain('Disallow: /anime/')
  })

  test('fuentes del mismo origen: ninguna petición de fuente a otro host', async ({ page }) => {
    const w = watch(page)
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Animes del momento' })).toBeVisible({ timeout: 90_000 })
    await page.waitForLoadState('networkidle')
    const foreign = w.fontRequests.filter((u) => new URL(u).origin !== BASE)
    expect(foreign, 'fuentes desde otro origen').toEqual([])
    const loaded = await page.evaluate(() => [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family))
    expect(loaded.length, 'fuentes cargadas').toBeGreaterThan(0)
    expect(w.errors).toEqual([])
  })
})
