// QA-25: recuperar la contraseña de punta a punta (contrato C-9, PLAN-R10; BACK-21 + FRONT-21).
// registro → login: «¿Olvidaste tu contraseña?» → /recuperar → el enlace sale por el transporte
// `log` del correo (lo leemos de e2e/.logs/back.log, ver support/back-with-log.js) → /restablecer
// (el token se borra de la URL) → «Iniciar sesión» con la nueva → la vieja falla → la sesión
// que estaba abierta en otro navegador se cae (token_version).
import { readFileSync, statSync } from 'node:fs'
import { test, expect } from '@playwright/test'
import { BACK_LOG } from '../support/paths.js'

const OLD_PASSWORD = 'contraseña123'
const NEW_PASSWORD = 'clave-nueva-456'
const SENT_ES = 'Si hay una cuenta con ese correo, te enviamos un enlace. Revisa también el spam.'
const LINK_RE = /https?:\/\/[^\s"'<>]+\/restablecer#token=([A-Za-z0-9_-]+)/g

function uniqueUser(testInfo) {
  const suffix = `${Date.now().toString(36)}${testInfo.project.name.length}${testInfo.repeatEachIndex}`
  return `pw_${suffix}`.slice(0, 30)
}

const logSize = () => statSync(BACK_LOG).size
// Enlaces de restablecer escritos en el log del back desde `offset` (bytes).
function linksSince(offset) {
  const text = readFileSync(BACK_LOG).subarray(offset).toString('utf8')
  return [...text.matchAll(LINK_RE)].map((m) => ({ url: m[0], token: m[1] }))
}

async function register(page, username) {
  await page.goto('/registro')
  await page.getByLabel('Nombre de usuario').fill(username)
  await page.getByLabel('Email').fill(`${username}@example.com`)
  await page.getByLabel('Contraseña', { exact: true }).fill(OLD_PASSWORD)
  await page.getByLabel('Repite la contraseña').fill(OLD_PASSWORD)
  await page.getByRole('button', { name: 'Crear cuenta' }).click()
  await expect(page).toHaveURL(/\/$/)
}

async function login(page, username, password) {
  await page.goto('/login')
  await page.locator('#login').fill(username)
  await page.locator('#password').fill(password)
  await page.locator('form button[type="submit"]').click()
}

async function askForLink(page, email) {
  await page.goto('/login')
  await page.getByRole('link', { name: '¿Olvidaste tu contraseña?' }).click()
  await expect(page).toHaveURL(/\/recuperar$/)
  await page.locator('input[type="email"]').fill(email)
  await page.locator('form button[type="submit"]').click()
  await expect(page.getByText(SENT_ES)).toBeVisible()
}

test('recuperar la contraseña: correo (log) → restablecer → entra con la nueva, la vieja y la sesión vieja no', async ({ browser, page }, testInfo) => {
  const username = uniqueUser(testInfo)
  const email = `${username}@example.com`

  // Otra sesión abierta antes (otro navegador): debe caerse al restablecer.
  const other = await browser.newContext()
  const otherPage = await other.newPage()

  await test.step('registro y sesión en otro navegador', async () => {
    await register(otherPage, username)
    expect((await otherPage.request.get('/api/auth/me')).status()).toBe(200)
  })

  let link
  await test.step('pedir el enlace desde el login', async () => {
    const offset = logSize()
    await askForLink(page, email)
    await expect.poll(() => linksSince(offset).length, { timeout: 10_000 }).toBe(1)
    link = linksSince(offset)[0]
    expect(link.token).toMatch(/^[A-Za-z0-9_-]{43}$/) // 32 bytes en base64url
    expect(new URL(link.url).origin).toBe(new URL(page.url()).origin) // PUBLIC_APP_URL
  })

  await test.step('abrir el enlace: el token desaparece de la URL', async () => {
    const requests = []
    page.on('request', (r) => requests.push(r.url()))
    await page.goto(link.url)
    await expect(page).toHaveURL(/\/restablecer$/)
    expect(page.url()).not.toContain(link.token)
    expect(await page.evaluate(() => window.location.hash)).toBe('')
    // El token nunca viaja en una URL (ni al front ni a la API).
    expect(requests.filter((u) => u.includes(link.token))).toEqual([])
  })

  await test.step('contraseña nueva', async () => {
    const fields = page.locator('input[type="password"]')
    await expect(fields).toHaveCount(2)
    await fields.nth(0).fill(NEW_PASSWORD)
    await fields.nth(1).fill(NEW_PASSWORD)
    await page.locator('form button[type="submit"]').click()
    await expect(page.getByRole('heading', { name: 'Contraseña cambiada' })).toBeVisible()
    // La barra también tiene «Iniciar sesión»: el de la tarjeta.
    await page.locator('.auth-card').getByRole('link', { name: 'Iniciar sesión' }).click()
    await expect(page).toHaveURL(/\/login$/)
  })

  await test.step('la contraseña vieja ya no entra', async () => {
    await login(page, username, OLD_PASSWORD)
    await expect(page.getByRole('alert')).toBeVisible()
    await expect(page).toHaveURL(/\/login$/)
  })

  await test.step('la nueva sí', async () => {
    await login(page, username, NEW_PASSWORD)
    await expect(page).toHaveURL(/\/$/)
  })

  await test.step('la sesión del otro navegador se cerró', async () => {
    await otherPage.goto('/mi-lista')
    await expect(otherPage).toHaveURL(/\/login$/)
  })

  await test.step('el mismo enlace no sirve dos veces', async () => {
    const fresh = await browser.newContext()
    const again = await fresh.newPage()
    await again.goto(link.url)
    const fields = again.locator('input[type="password"]')
    await fields.nth(0).fill('otra-clave-789')
    await fields.nth(1).fill('otra-clave-789')
    await again.locator('form button[type="submit"]').click()
    await expect(again.getByText('El enlace no es válido o ya caducó')).toBeVisible()
    await expect(again.locator('a[href="/recuperar"]')).toBeVisible()
    await fresh.close()
  })

  await other.close()
})

// El enlace del correo abierto en el mismo navegador donde ya hay sesión (ruta fuera de PublicOnlyRoute).
// R11-Q1 (FRONT-22): al terminar, el front sigue creyendo que hay sesión (el servidor ya la revocó con
// token_version). «Iniciar sesión» → PublicOnlyRoute ve el usuario viejo → «/», que ahora es abierta y
// no da 401, así que se queda ahí con la barra de usuario («@…», «Mi lista», «Cerrar sesión»).
// Antes de la ronda 11, «/» era privada y el 401 lo mandaba al login. Quitar el fixme cuando se corrija.
test.fixme('restablecer con la sesión abierta en ese navegador: cambia la contraseña y termina en el login', async ({ page }, testInfo) => {
  const username = uniqueUser(testInfo)
  await register(page, username)

  const offset = logSize()
  await page.request.post('/api/auth/forgot-password', { data: { email: `${username}@example.com` } })
  await expect.poll(() => linksSince(offset).length, { timeout: 10_000 }).toBe(1)
  const [link] = linksSince(offset)

  await page.goto(link.url)
  await expect(page).toHaveURL(/\/restablecer$/)
  const fields = page.locator('input[type="password"]')
  await fields.nth(0).fill(NEW_PASSWORD)
  await fields.nth(1).fill(NEW_PASSWORD)
  await page.locator('form button[type="submit"]').click()
  await expect(page.getByRole('heading', { name: 'Contraseña cambiada' })).toBeVisible()

  // La sesión de este navegador ya no vale (token_version): «Iniciar sesión» debe acabar en el login.
  await page.locator('.auth-card').getByRole('link', { name: 'Iniciar sesión' }).click()
  await expect(page).toHaveURL(/\/login$/, { timeout: 10_000 })
  await login(page, username, NEW_PASSWORD)
  await expect(page).toHaveURL(/\/$/)
})

test('recuperar con un correo sin cuenta: el mismo mensaje y ningún enlace en el log', async ({ page }, testInfo) => {
  const offset = logSize()
  await askForLink(page, `${uniqueUser(testInfo)}-nadie@example.com`)
  // Margen para un envío que no se espera dentro de la respuesta (C-9).
  await page.waitForTimeout(1500)
  expect(linksSince(offset)).toEqual([])
})

test('en inglés: login → «Forgot your password?» y mensaje en inglés', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('animestack_lang', 'en'))
  await page.goto('/login')
  await page.getByRole('link', { name: 'Forgot your password?' }).click()
  await expect(page).toHaveURL(/\/recuperar$/)
  await page.locator('input[type="email"]').fill('someone@example.com')
  await page.locator('form button[type="submit"]').click()
  const status = page.locator('[role="status"], [role="alert"], [aria-live]').filter({ hasText: /spam/i })
  await expect(status).toBeVisible()
  await expect(status).not.toContainText(/correo|cuenta/i)
})
