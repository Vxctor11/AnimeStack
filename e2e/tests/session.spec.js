// Sesión de punta a punta (contrato de sesión, BACK-10): la cookie `animestack_session` es httpOnly y
// SameSite=Lax; cerrar sesión la quita del navegador, /api/auth/me responde 401 y la portada vuelve al
// estado de visitante. Corre en 375 y 1280 px.
import { test, expect } from '@playwright/test'

const PASSWORD = 'contraseña123'
const COOKIE = 'animestack_session'

function uniqueUser(testInfo) {
  const suffix = `${Date.now().toString(36)}${testInfo.project.name.length}${testInfo.repeatEachIndex}`
  return `ses_${suffix}`.slice(0, 30)
}

// A 375 px la navegación puede ir dentro de un menú compacto (FRONT-04).
async function openMenuIfCollapsed(page) {
  const menu = page.getByRole('button', { name: /^menú$/i })
  if (await menu.isVisible().catch(() => false)) {
    if ((await menu.getAttribute('aria-expanded')) !== 'true') await menu.click()
  }
}

async function sessionCookie(page) {
  return (await page.context().cookies()).find((c) => c.name === COOKIE)
}

test('cookie de sesión: httpOnly y SameSite=Lax; cerrar sesión la quita y /api/auth/me da 401', async ({ page }, testInfo) => {
  const username = uniqueUser(testInfo)

  await test.step('registro: la cookie de sesión llega con las banderas correctas', async () => {
    const reg = await page.request.post('/api/auth/register', {
      data: { username, email: `${username}@example.com`, password: PASSWORD },
    })
    expect(reg.status()).toBe(201)

    const cookie = await sessionCookie(page)
    expect(cookie, 'cookie animestack_session en el contexto').toBeTruthy()
    expect(cookie.httpOnly).toBe(true)
    expect(cookie.sameSite).toBe('Lax')
    expect(cookie.path).toBe('/')

    expect((await page.request.get('/api/auth/me')).status()).toBe(200)
  })

  await test.step('cerrar sesión desde el menú', async () => {
    await page.goto('/mi-lista')
    await expect(page.getByRole('heading', { name: 'Mi lista' })).toBeVisible()
    await openMenuIfCollapsed(page)
    const logout = page.waitForResponse((r) => r.url().endsWith('/api/auth/logout') && r.status() === 204)
    await page.getByRole('button', { name: 'Cerrar sesión' }).click()
    await logout
    await expect(page).toHaveURL(/\/login$/)
  })

  await test.step('la cookie ya no está en el contexto y /api/auth/me responde 401', async () => {
    expect(await sessionCookie(page)).toBeUndefined()
    const me = await page.request.get('/api/auth/me')
    expect(me.status()).toBe(401)
  })

  await test.step('recargar la portada muestra el estado de visitante', async () => {
    await page.goto('/')
    // A 375 px los enlaces de la cuenta van dentro del menú compacto: se abre antes de buscarlos.
    await openMenuIfCollapsed(page)
    const header = page.locator('header')
    await expect(header.getByRole('link', { name: 'Iniciar sesión' })).toBeVisible()
    await expect(header.getByRole('link', { name: 'Crear cuenta' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Cerrar sesión' })).toHaveCount(0)
    await expect(page.getByTestId('recommendations')).toHaveCount(0)
  })
})
