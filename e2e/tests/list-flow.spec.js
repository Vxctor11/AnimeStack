// QA-04: flujo principal de listas, de punta a punta, con el catálogo `fixture` (contrato C-3).
// registrarse → buscar «bebop» → agregar como Viendo → +1 dos veces → Visto con nota 9
// → comprobar en /mi-lista?estado=visto → cerrar sesión.
import { test, expect } from '@playwright/test'

const PASSWORD = 'contraseña123'

// Nombre único por ejecución y por proyecto: la base de pruebas no se vacía entre corridas.
function uniqueUser(testInfo) {
  const suffix = `${Date.now().toString(36)}${testInfo.project.name.length}${testInfo.repeatEachIndex}`
  return `e2e_${suffix}`.slice(0, 30)
}

// A 375 px la navegación puede ir dentro de un menú compacto (FRONT-04).
async function openMenuIfCollapsed(page) {
  const menu = page.getByRole('button', { name: /^menú$/i })
  if (await menu.isVisible().catch(() => false)) {
    if ((await menu.getAttribute('aria-expanded')) !== 'true') await menu.click()
  }
}

test('lista: registro → buscar → Viendo → +1 ×2 → Visto 9 → Mi lista → salir', async ({ page }, testInfo) => {
  const username = uniqueUser(testInfo)

  await test.step('registrarse', async () => {
    await page.goto('/registro')
    await page.getByLabel('Nombre de usuario').fill(username)
    await page.getByLabel('Email').fill(`${username}@example.com`)
    await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD)
    await page.getByLabel('Repite la contraseña').fill(PASSWORD)
    await page.getByRole('button', { name: 'Crear cuenta' }).click()
    await expect(page).toHaveURL(/\/$/)
  })

  await test.step('buscar «bebop»', async () => {
    const search = page.getByRole('combobox', { name: 'Buscar anime' })
    await search.fill('bebop')
    await search.press('Enter')
    await expect(page).toHaveURL(/\/buscar\?q=bebop/)
    await page.locator('.anime-grid').getByRole('link', { name: /Cowboy Bebop/ }).click()
    await expect(page).toHaveURL(/\/anime\/1$/)
  })

  const controls = page.getByRole('region', { name: 'Mi lista' })
  const status = controls.getByLabel('Estado')
  const episodes = controls.getByLabel('Episodios')

  await test.step('agregar como Viendo', async () => {
    await controls.getByRole('button', { name: 'Viendo' }).click()
    await expect(status).toHaveValue('watching')
    await expect(episodes).toHaveValue('0')
  })

  await test.step('+1 dos veces', async () => {
    const plusOne = controls.getByRole('button', { name: 'Sumar un episodio visto' })
    await plusOne.click()
    await expect(episodes).toHaveValue('1')
    await plusOne.click()
    await expect(episodes).toHaveValue('2')
  })

  // Ronda 8 (C-7): la nota se elige con estrellas; 9 = la mitad izquierda de la 5.ª («4,5 estrellas»).
  await test.step('pasar a Visto con nota 9', async () => {
    await status.selectOption({ label: 'Visto' })
    await expect(status).toHaveValue('watched')
    const rating = controls.getByRole('group', { name: 'Puntuación' })
    const nine = rating.getByRole('radio', { name: '4,5 estrellas' })
    const id = await nine.getAttribute('id')
    await (id ? rating.locator(`label[for="${id}"]`) : nine).click()
    await expect(nine).toBeChecked()
    await expect(nine).toBeEnabled()
    await expect(controls).toContainText('4,5 / 5')
  })

  await test.step('aparece en /mi-lista?estado=visto (y persiste tras recargar)', async () => {
    await page.goto('/mi-lista?estado=visto')
    await expect(page.getByText('Cowboy Bebop')).toBeVisible()
    await page.reload()
    await expect(page.getByText('Cowboy Bebop')).toBeVisible()
    await page.goto('/mi-lista?estado=viendo')
    await expect(page.getByText('Cowboy Bebop')).toHaveCount(0)
  })

  await test.step('cerrar sesión', async () => {
    await openMenuIfCollapsed(page)
    await page.getByRole('button', { name: 'Cerrar sesión' }).click()
    await expect(page).toHaveURL(/\/login$/)
    await page.goto('/mi-lista')
    await expect(page).toHaveURL(/\/login/)
  })

  await test.step('sin scroll horizontal', async () => {
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow).toBeLessThanOrEqual(0)
  })
})
