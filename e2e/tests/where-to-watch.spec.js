// QA-35: «Dónde verlo» en la ficha de punta a punta, como visitante y con el catálogo `fixture` (C-17).
// 1 (Cowboy Bebop) → Crunchyroll y Netflix, con href https y target=_blank. 5114 → texto vacío sin nota.
// Corre en 375 y 1280 px. La auditoría de contraste AA de visual.spec.js ya recorre /anime/1 en claro y oscuro.
import { test, expect } from '@playwright/test'

async function noHorizontalScroll(page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow, 'scroll horizontal de la página').toBeLessThanOrEqual(0)
}

test('visitante: /anime/1 muestra «Dónde verlo» con Crunchyroll y Netflix como enlaces https en otra pestaña', async ({ page }) => {
  await page.goto('/anime/1')
  await expect(page.getByRole('heading', { name: 'Dónde verlo' })).toBeVisible()
  await expect(page.getByText('Lo puedes ver en:')).toBeVisible()

  const cr = page.getByRole('link', { name: 'Ver en Crunchyroll (se abre en otra pestaña)' })
  const nf = page.getByRole('link', { name: 'Ver en Netflix (se abre en otra pestaña)' })
  await expect(cr).toBeVisible()
  await expect(nf).toBeVisible()

  for (const link of [cr, nf]) {
    await expect(link).toHaveAttribute('target', '_blank')
    const rel = (await link.getAttribute('rel')) ?? ''
    expect(rel.split(/\s+/)).toEqual(expect.arrayContaining(['noopener', 'noreferrer']))
    expect(await link.getAttribute('href')).toMatch(/^https:\/\//)
  }
  await expect(cr).toHaveAttribute('href', 'https://www.crunchyroll.com/series/GYQ4MW246/cowboy-bebop')
  await expect(nf).toHaveAttribute('href', 'https://www.netflix.com/title/80001')
  await expect(page.getByText('La disponibilidad puede variar según tu país.')).toBeVisible()
})

test('visitante: /anime/5114 sin plataformas muestra el texto vacío y no la nota', async ({ page }) => {
  await page.goto('/anime/5114')
  await expect(page.getByRole('heading', { name: 'Dónde verlo' })).toBeVisible()
  await expect(page.getByText('No conocemos plataformas para este anime.')).toBeVisible()
  await expect(page.getByText('La disponibilidad puede variar según tu país.')).toHaveCount(0)
  await expect(page.getByRole('link', { name: /Ver en / })).toHaveCount(0)
})

test('la ficha con «Dónde verlo» no tiene scroll horizontal (375 px incluido)', async ({ page }) => {
  await page.goto('/anime/1')
  await expect(page.getByRole('link', { name: 'Ver en Netflix (se abre en otra pestaña)' })).toBeVisible()
  await noHorizontalScroll(page)
})
