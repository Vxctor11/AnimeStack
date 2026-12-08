// QA-33: filtro por géneros de punta a punta, como visitante y con el catálogo `fixture` (C-16).
// Action → Cowboy Bebop (1), One Piece (21) y Fullmetal Alchemist (5114). Action + Drama → solo 5114.
// Sin texto: el filtro funciona solo con géneros. Corre en 375 y 1280 px.
import { test, expect } from '@playwright/test'

const cards = (page) => page.locator('.anime-grid a.anime-card')

async function openPanel(page) {
  const icon = page.getByRole('button', { name: 'Filtrar por género' })
  await icon.click()
  await expect(icon).toHaveAttribute('aria-expanded', 'true')
  return icon
}

async function noHorizontalScroll(page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow, 'scroll horizontal de la página').toBeLessThanOrEqual(0)
}

test('visitante: elige Action sin texto, ve 3 animes; añade Drama y queda 1; quitar Drama devuelve 3', async ({ page }) => {
  await test.step('abrir el filtro y elegir Action (sin texto)', async () => {
    await page.goto('/buscar')
    await openPanel(page)
    await page.getByRole('button', { name: 'Action', exact: true }).click()
    await page.getByRole('button', { name: 'Ver resultados' }).click()
    await expect(page).toHaveURL(/\/buscar\?generos=Action$/)
  })

  await test.step('ve los 3 animes de Action', async () => {
    await expect(cards(page)).toHaveCount(3)
    await expect(page.locator('a.anime-card[href="/anime/1"]')).toBeVisible()
    await expect(page.locator('a.anime-card[href="/anime/21"]')).toBeVisible()
    await expect(page.locator('a.anime-card[href="/anime/5114"]')).toBeVisible()
  })

  await test.step('añadir Drama: Action + Drama deja 1', async () => {
    await openPanel(page)
    await page.getByRole('button', { name: 'Drama', exact: true }).click()
    await page.getByRole('button', { name: 'Ver resultados' }).click()
    await expect(page).toHaveURL(/\/buscar\?generos=Action%2CDrama$|\/buscar\?generos=Action,Drama$/)
    await expect(cards(page)).toHaveCount(1)
    await expect(page.locator('a.anime-card[href="/anime/5114"]')).toBeVisible()
  })

  await test.step('quitar el chip Drama con su × devuelve 3', async () => {
    const active = page.getByRole('list', { name: 'Géneros activos' })
    await active.getByRole('link', { name: 'Quitar el género Drama' }).click()
    await expect(page).toHaveURL(/\/buscar\?generos=Action$/)
    await expect(cards(page)).toHaveCount(3)
  })
})

test('dos géneros dan menos resultados que uno (Action,Adventure → 2)', async ({ page }) => {
  await page.goto('/buscar?generos=Action')
  await expect(cards(page)).toHaveCount(3)

  await openPanel(page)
  await page.getByRole('button', { name: 'Adventure', exact: true }).click()
  await page.getByRole('button', { name: 'Ver resultados' }).click()
  await expect(page).toHaveURL(/generos=Action(%2C|,)Adventure$/)
  await expect(cards(page)).toHaveCount(2)
  await expect(page.locator('a.anime-card[href="/anime/1"]')).toHaveCount(0)
})

test('con el panel abierto no hay scroll horizontal (375 px en móvil)', async ({ page }, testInfo) => {
  await page.goto('/buscar')
  await openPanel(page)
  await page.getByRole('button', { name: 'Action', exact: true }).click()
  await expect(page.getByRole('group', { name: 'Géneros' })).toBeVisible()
  await noHorizontalScroll(page)

  if (testInfo.project.name.startsWith('movil')) {
    // Con el panel abierto, el panel ocupa el ancho de la pantalla y no empuja la página.
    const box = await page.getByRole('group', { name: 'Géneros' }).boundingBox()
    expect(box.x + box.width).toBeLessThanOrEqual(375)
  }
})
