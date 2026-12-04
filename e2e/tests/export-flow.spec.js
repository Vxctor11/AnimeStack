// QA-07: exportación y enlaces públicos de punta a punta (contratos C-1 y C-2), a 375 y 1280 px.
// /mi-lista → descargar CSV (nombre, BOM, cabecera) y JSON → crear enlace → abrirlo sin sesión
// → revocarlo → el enlace muestra el 404 amigable.
import { readFile } from 'node:fs/promises'
import { test, expect } from '@playwright/test'

const PASSWORD = 'contraseña123'
// C-1 v3: title_english justo después de title.
const COLUMNS = ['mal_id', 'title', 'title_english', 'status', 'episodes_watched', 'episodes_total', 'score', 'genres', 'updated_at']

function uniqueUser(testInfo) {
  const suffix = `${Date.now().toString(36)}${testInfo.project.name.length}${testInfo.repeatEachIndex}`
  return `e2x_${suffix}`.slice(0, 30)
}

const todayCandidates = () => {
  const d = new Date()
  const local = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  return [d.toISOString().slice(0, 10), local]
}

// Registro y lista de partida por API (comparten la cookie con la página).
async function seedUser(page, username) {
  const api = page.context().request
  const reg = await api.post('/api/auth/register', { data: { username, email: `${username}@example.com`, password: PASSWORD } })
  expect(reg.status()).toBe(201)
  expect((await api.put('/api/me/list/1', { data: { status: 'watched', score: 9 } })).ok()).toBe(true)
  expect((await api.put('/api/me/list/21', { data: { status: 'watching', episodesWatched: 3 } })).ok()).toBe(true)
}

async function download(page, buttonName) {
  const [file, request] = await Promise.all([
    page.waitForEvent('download'),
    page.waitForRequest((req) => req.url().includes('/api/me/export?')),
    page.getByRole('button', { name: buttonName }).click(),
  ])
  const query = Object.fromEntries(new URL(request.url()).searchParams)
  return { name: file.suggestedFilename(), bytes: await readFile(await file.path()), query }
}

// Comprueba el BOM y parte el resto en líneas por \r\n.
function csvLines(bytes) {
  expect([...bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf])
  return bytes.subarray(3).toString('utf8').split('\r\n').filter(Boolean)
}

test('exportación: CSV y JSON → enlace público sin sesión → revocar → 404 amigable', async ({ page, browser }, testInfo) => {
  const username = uniqueUser(testInfo)
  await seedUser(page, username)
  await page.goto('/mi-lista?estado=visto')
  await expect(page.getByRole('link', { name: 'Cowboy Bebop' })).toBeVisible()

  const exportMenu = page.getByRole('region', { name: 'Exportar mi lista' })

  await test.step('CSV de la pestaña «Visto» con es-ES: sep=semicolon, nombre, BOM, cabecera con ; y solo ese estado', async () => {
    const { name, bytes, query } = await download(page, 'Exportar CSV')
    expect(query).toEqual({ format: 'csv', status: 'watched', sep: 'semicolon' })
    const m = /^animestack-(.+)-(\d{4}-\d{2}-\d{2})\.csv$/.exec(name)
    expect(m, name).not.toBeNull()
    expect(m[1]).toBe(username)
    expect(todayCandidates()).toContain(m[2])

    const lines = csvLines(bytes)
    expect(lines[0]).toBe(COLUMNS.join(';'))
    expect(lines).toHaveLength(2)
    expect(lines[1]).toMatch(/^1;Cowboy Bebop;Cowboy Bebop;watched;26;26;9;/)
  })

  await test.step('JSON de toda la lista', async () => {
    await exportMenu.getByLabel('Exportar').selectOption('all')
    const { name, bytes, query } = await download(page, 'Exportar JSON')
    expect(query).toEqual({ format: 'json' })
    expect(name.startsWith(`animestack-${username}-`)).toBe(true)
    expect(name).toMatch(/-\d{4}-\d{2}-\d{2}\.json$/)
    const doc = JSON.parse(bytes.toString('utf8'))
    expect(doc.user).toEqual({ username })
    expect(doc.statusFilter).toBeNull()
    expect(doc.items.map((i) => i.malId).sort((a, b) => a - b)).toEqual([1, 21])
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

// Con un navegador en inglés (decimal «.»), el front no manda sep y el CSV sale con comas (C-1 v2).
// Desde la ronda 5 (C-5) ese navegador ve además la UI en inglés.
test.describe('exportación con locale en-US', () => {
  test.use({ locale: 'en-US' })

  test('el CSV no manda sep y sale con comas', async ({ page }, testInfo) => {
    const username = uniqueUser(testInfo).replace(/^e2x_/, 'e2u_')
    await seedUser(page, username)
    await page.goto('/mi-lista?estado=visto')
    await expect(page.getByRole('heading', { name: 'My list' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Cowboy Bebop' })).toBeVisible()
    expect(await page.evaluate(() => navigator.language)).toBe('en-US')
    await expect(page.getByRole('region', { name: 'Export my list' })).toBeVisible()

    const { name, bytes, query } = await download(page, 'Export CSV')
    expect(query).toEqual({ format: 'csv', status: 'watched' })
    expect(name.startsWith(`animestack-${username}-`)).toBe(true)
    const lines = csvLines(bytes)
    expect(lines[0]).toBe(COLUMNS.join(','))
    expect(lines).toHaveLength(2)
    expect(lines[1]).toMatch(/^1,Cowboy Bebop,Cowboy Bebop,watched,26,26,9,/)
  })
})
