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

test('en inglés: «Where to watch», «You can watch it on:», la nota y las píldoras en pestaña nueva', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('animestack_lang', 'en'))
  await page.goto('/anime/1')

  await expect(page.getByRole('heading', { name: 'Where to watch' })).toBeVisible()
  await expect(page.getByText('You can watch it on:')).toBeVisible()
  await expect(page.getByText('Availability may vary by country.')).toBeVisible()

  const cr = page.getByRole('link', { name: 'Watch on Crunchyroll (opens in a new tab)' })
  const nf = page.getByRole('link', { name: 'Watch on Netflix (opens in a new tab)' })
  await expect(cr).toBeVisible()
  await expect(nf).toBeVisible()
  for (const link of [cr, nf]) {
    await expect(link).toHaveAttribute('target', '_blank')
    const rel = (await link.getAttribute('rel')) ?? ''
    expect(rel.split(/\s+/)).toEqual(expect.arrayContaining(['noopener', 'noreferrer']))
  }
})

// El fixture solo tiene dos plataformas para la ficha 1: aquí se sustituye la respuesta real por diez.
test('muchas plataformas a 375 px: todas visibles, en varias líneas, sin scroll horizontal', async ({ page }, testInfo) => {
  test.skip(!testInfo.project.name.startsWith('movil'), 'solo hace falta a 375 px')
  const sites = ['Crunchyroll', 'Netflix', 'Hulu', 'Prime Video', 'Disney+', 'HIDIVE', 'Bilibili', 'Funimation', 'Max', 'Tubi']
  await page.route('**/api/anime/1', async (route) => {
    const res = await route.fetch()
    const body = await res.json()
    body.anime.streaming = sites.map((site, i) => ({
      site,
      url: `https://${site.toLowerCase().replace(/[^a-z]/g, '')}.example/title/${i + 1}`,
      color: i % 2 ? '#E50914' : null,
    }))
    await route.fulfill({ response: res, json: body })
  })

  await page.goto('/anime/1')
  const pills = page.locator('.stream-pill')
  await expect(pills).toHaveCount(sites.length)
  for (const site of sites) {
    await expect(page.getByRole('link', { name: `Ver en ${site} (se abre en otra pestaña)` })).toBeVisible()
  }

  // Varias líneas: las píldoras no están todas a la misma altura.
  const tops = new Set()
  for (let i = 0; i < sites.length; i++) {
    const box = await pills.nth(i).boundingBox()
    tops.add(Math.round(box.y))
  }
  expect(tops.size, 'las píldoras se reparten en varias líneas').toBeGreaterThan(1)

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBeLessThanOrEqual(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
})
