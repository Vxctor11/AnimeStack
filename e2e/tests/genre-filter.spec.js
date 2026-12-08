// QA-33 / QA-34: filtro por géneros de punta a punta con la fila de chips (FRONT-28), como visitante y
// con el catálogo `fixture` (C-16). Action → Cowboy Bebop (1), One Piece (21) y Fullmetal Alchemist (5114).
// Action + Drama → solo 5114. Corre en 375 y 1280 px.
import { test, expect } from '@playwright/test'

const cards = (page) => page.locator('.anime-grid a.anime-card')
const row = (page) => page.getByRole('group', { name: 'Géneros' })
const chip = (page, name) => row(page).getByRole('button', { name, exact: true })

async function noHorizontalScroll(page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow, 'scroll horizontal de la página').toBeLessThanOrEqual(0)
}

test('visitante: toca Action y ve 3; agrega Drama y ve 1; toca Drama otra vez y vuelve a 3; «Todos» limpia', async ({ page }) => {
  await page.goto('/buscar')
  await expect(chip(page, 'Todos')).toHaveAttribute('aria-pressed', 'true')

  await test.step('tocar Action: 3 animes', async () => {
    await chip(page, 'Action').click()
    await expect(page).toHaveURL(/\/buscar\?generos=Action$/)
    await expect(chip(page, 'Action')).toHaveAttribute('aria-pressed', 'true')
    await expect(cards(page)).toHaveCount(3)
    await expect(page.locator('a.anime-card[href="/anime/1"]')).toBeVisible()
    await expect(page.locator('a.anime-card[href="/anime/21"]')).toBeVisible()
    await expect(page.locator('a.anime-card[href="/anime/5114"]')).toBeVisible()
  })

  await test.step('agregar Drama (Action + Drama): 1 anime', async () => {
    await chip(page, 'Drama').click()
    await expect(page).toHaveURL(/\/buscar\?generos=Action(,|%2C)Drama$/)
    await expect(cards(page)).toHaveCount(1)
    await expect(page.locator('a.anime-card[href="/anime/5114"]')).toBeVisible()
  })

  await test.step('tocar Drama otra vez lo quita: vuelve a 3', async () => {
    await chip(page, 'Drama').click()
    await expect(page).toHaveURL(/\/buscar\?generos=Action$/)
    await expect(chip(page, 'Drama')).toHaveAttribute('aria-pressed', 'false')
    await expect(cards(page)).toHaveCount(3)
  })

  await test.step('«Todos» limpia la selección', async () => {
    await chip(page, 'Todos').click()
    await expect(page).toHaveURL(/\/buscar$/)
    await expect(chip(page, 'Todos')).toHaveAttribute('aria-pressed', 'true')
    await expect(chip(page, 'Action')).toHaveAttribute('aria-pressed', 'false')
    await expect(cards(page)).toHaveCount(0)
  })
})

test('la fila no provoca scroll horizontal en la página y se puede deslizar', async ({ page }, testInfo) => {
  await page.goto('/buscar')
  await noHorizontalScroll(page)

  const scroller = row(page)
  const overflows = await scroller.evaluate((el) => el.scrollWidth > el.clientWidth)
  if (testInfo.project.name.startsWith('movil')) {
    // A 375 px los 19 chips no caben en una línea: la fila tiene que poder deslizarse.
    expect(overflows, 'la fila desborda a 375 px').toBe(true)
    await scroller.evaluate((el) => {
      el.scrollLeft = 200
    })
    expect(await scroller.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0)
  }
  await noHorizontalScroll(page)
})
