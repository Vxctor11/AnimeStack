// QA-32: «Te puede gustar» de punta a punta con el catálogo `fixture` (contrato C-15).
// Usuario con 1, 21 y 5114 puntuados → la portada muestra recomendaciones con «Porque te gustó…».
// Usuario sin lista → mensaje «Puntúa algunos animes…» con enlace a Mi lista.
import { test, expect } from '@playwright/test'

const PASSWORD = 'contraseña123'

// Nombre único por ejecución y por proyecto: la base de pruebas no se vacía entre corridas.
function uniqueUser(testInfo, prefix) {
  const suffix = `${Date.now().toString(36)}${testInfo.project.name.length}${testInfo.repeatEachIndex}`
  return `${prefix}_${suffix}`.slice(0, 30)
}

async function register(page, username) {
  await page.goto('/registro')
  await page.getByLabel('Nombre de usuario').fill(username)
  await page.getByLabel('Email').fill(`${username}@example.com`)
  await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD)
  await page.getByLabel('Repite la contraseña').fill(PASSWORD)
  await page.getByRole('button', { name: 'Crear cuenta' }).click()
  await expect(page).toHaveURL(/\/$/)
}

// La sesión es una cookie httpOnly: page.request comparte el cookie jar del navegador.
async function putEntry(page, malId, body) {
  const res = await page.request.put(`/api/me/list/${malId}`, { data: body })
  expect(res.ok(), `PUT /api/me/list/${malId} → ${res.status()}`).toBeTruthy()
}

test('portada con lista: «Te puede gustar» muestra recomendaciones y «Porque te gustó…»', async ({ page }, testInfo) => {
  const username = uniqueUser(testInfo, 'reco')
  await register(page, username)

  await test.step('puntuar 1, 21 y 5114 (Visto con nota)', async () => {
    await putEntry(page, 1, { status: 'watched', score: 9 })
    await putEntry(page, 21, { status: 'watched', score: 8 })
    await putEntry(page, 5114, { status: 'watched', score: 10 })
  })

  await test.step('la portada pinta la sección con tarjetas', async () => {
    await page.goto('/')
    const section = page.getByTestId('recommendations')
    await expect(section.getByRole('heading', { name: 'Te puede gustar' })).toBeVisible()

    // Steins;Gate (9253) sale primero en el fixture; no puede ser un anime de la lista.
    const cards = section.locator('a.anime-card')
    await expect(cards.first()).toBeVisible()
    await expect(section.locator('a[href="/anime/9253"]')).toBeVisible()
    for (const owned of ['1', '21', '5114']) {
      await expect(section.locator(`a[href="/anime/${owned}"]`)).toHaveCount(0)
    }
  })

  await test.step('cada tarjeta dice por qué: «Porque te gustó…» o «Porque te gustaron… y…»', async () => {
    const because = page.getByTestId('recommendations').locator('.reco-because').first()
    await expect(because).toHaveText(/^Porque te gust(ó|aron) .+/)
    await expect(because).toContainText('Cowboy Bebop')
  })
})

test('visitante no ve «Te puede gustar» en la portada', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Animes del momento' })).toBeVisible()
  await expect(page.getByTestId('recommendations')).toHaveCount(0)
})

test('usuario sin lista: mensaje «Puntúa algunos animes…» con enlace a Mi lista', async ({ page }, testInfo) => {
  const username = uniqueUser(testInfo, 'nolist')
  await register(page, username)

  await page.goto('/')
  const section = page.getByTestId('recommendations')
  await expect(section.getByText('Puntúa algunos animes de tu lista para recibir recomendaciones')).toBeVisible()
  const link = section.getByRole('link', { name: 'Ir a Mi lista' })
  await expect(link).toHaveAttribute('href', '/mi-lista')
  await link.click()
  await expect(page).toHaveURL(/\/mi-lista$/)
})
