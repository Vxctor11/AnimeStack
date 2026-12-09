// C-18 (ajuste de producción): el Catálogo de la portada ya no tiene desplegables. Va por popularidad
// y solo se filtra con los chips de género (/?generos=…). Los parámetros orden, tipo, estado y anio se
// ignoran. Con el catálogo `fixture`: género Comedy → 9003 y 9004; Mecha → sin resultados.
import { test, expect } from '@playwright/test'

const cards = (page) => page.locator('.anime-grid a.anime-card')
const ids = async (page) => (await cards(page).evaluateAll((els) => els.map((e) => e.getAttribute('href')))).sort()
const filterSelects = (page) => page.getByRole('combobox', { name: /^(Orden|Tipo|Estado|Año|Sort|Type|Status|Year)$/ })
const chip = (page, name, group = 'Géneros') => page.getByRole('group', { name: group }).getByRole('button', { name, exact: true })

async function setViewport(page, testInfo) {
  if (testInfo.project.name.startsWith('movil')) await page.setViewportSize({ width: 375, height: 812 })
}

async function noHorizontalScroll(page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow, 'scroll horizontal de la página').toBeLessThanOrEqual(0)
}

test('la portada abre en Catálogo por popularidad: pestaña marcada, sin desplegables', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Catálogo de anime' })).toBeVisible()
  await expect(page.getByText('Todos los animes, de los más populares a los menos.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Catálogo', exact: true })).toHaveAttribute('aria-current', 'page')
  await expect(filterSelects(page)).toHaveCount(0)
  await expect(page.getByRole('group', { name: 'Filtros del catálogo' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Limpiar filtros' })).toHaveCount(0)
  // Por popularidad (scoredBy desc en el fixture): 5114 tiene más votos que nadie y va primero.
  await expect(cards(page).first()).toHaveAttribute('href', '/anime/5114')
  await expect(page).toHaveURL(/\/$/)
})

test('los parámetros orden, tipo, estado y anio se ignoran: /?orden=score&tipo=movie = /', async ({ page }) => {
  await page.goto('/')
  await expect(cards(page).first()).toBeVisible()
  const plain = await ids(page)
  expect(plain).toEqual(expect.arrayContaining(['/anime/1', '/anime/9001', '/anime/5114']))

  await page.goto('/?orden=score&tipo=movie&estado=upcoming&anio=2001')
  await expect(cards(page).first()).toBeVisible()
  await expect.poll(() => ids(page)).toEqual(plain)
  await expect(filterSelects(page)).toHaveCount(0)
})

test('un chip de género en la portada filtra el catálogo en el sitio (sin ir a /buscar)', async ({ page }, testInfo) => {
  await setViewport(page, testInfo)
  await page.goto('/')
  await chip(page, 'Comedy').click()
  await expect(page).toHaveURL(/\/\?generos=Comedy$/)
  await expect(page).not.toHaveURL(/\/buscar/)
  await expect(page.getByRole('heading', { name: 'Catálogo de anime' })).toBeVisible()
  await expect(chip(page, 'Comedy')).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(() => ids(page)).toEqual(['/anime/9003', '/anime/9004'])
})

test('un chip de género desde «De temporada» salta a Catálogo con ese género', async ({ page }) => {
  await page.goto('/?vista=temporada')
  await expect(page.getByRole('heading', { name: 'Animes del momento' })).toBeVisible()
  await chip(page, 'Comedy').click()
  await expect(page).toHaveURL(/\/\?generos=Comedy$/)
  await expect(page.getByRole('heading', { name: 'Catálogo de anime' })).toBeVisible()
  await expect.poll(() => ids(page)).toEqual(['/anime/9003', '/anime/9004'])
})

test('sin resultados: «No hay animes con esos filtros.» y «Limpiar filtros» quita el género', async ({ page }) => {
  await page.goto('/')
  await expect(cards(page).first()).toBeVisible()
  await chip(page, 'Mecha').click()
  await expect(page).toHaveURL(/\/\?generos=Mecha$/)
  await expect(page.getByText('No hay animes con esos filtros.')).toBeVisible()
  await expect(cards(page)).toHaveCount(0)

  await page.getByRole('button', { name: 'Limpiar filtros' }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(chip(page, 'Mecha')).toHaveAttribute('aria-pressed', 'false')
  await expect.poll(() => ids(page)).toContain('/anime/9001')
})

test('atrás y adelante del navegador recorren los géneros', async ({ page }) => {
  await page.goto('/')
  await expect(cards(page).first()).toBeVisible()
  const all = await ids(page)

  await chip(page, 'Comedy').click()
  await expect.poll(() => ids(page)).toEqual(['/anime/9003', '/anime/9004'])

  await page.goBack()
  await expect(page).toHaveURL(/\/$/)
  await expect.poll(() => ids(page)).toEqual(all)

  await page.goForward()
  await expect(page).toHaveURL(/\/\?generos=Comedy$/)
  await expect.poll(() => ids(page)).toEqual(['/anime/9003', '/anime/9004'])
})

test('la pestaña De temporada muestra lo de antes y no tiene desplegables', async ({ page }) => {
  await page.goto('/?vista=temporada')
  await expect(page.getByRole('heading', { name: 'Animes del momento' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'De temporada', exact: true })).toHaveAttribute('aria-current', 'page')
  await expect(filterSelects(page)).toHaveCount(0)
  await expect.poll(() => ids(page)).toEqual(expect.arrayContaining(['/anime/1', '/anime/21', '/anime/5114']))
  await expect.poll(() => ids(page)).not.toContain('/anime/9001')

  await page.getByRole('link', { name: 'Catálogo', exact: true }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('heading', { name: 'Catálogo de anime' })).toBeVisible()
})

test('visitante sin sesión: el catálogo y los géneros funcionan sin pedir nada a /api/me/*', async ({ page }) => {
  const mine = []
  page.on('request', (req) => {
    if (new URL(req.url()).pathname.startsWith('/api/me/')) mine.push(req.url())
  })
  await page.goto('/')
  await chip(page, 'Comedy').click()
  await expect.poll(() => ids(page)).toEqual(['/anime/9003', '/anime/9004'])
  await expect(page.getByTestId('recommendations')).toHaveCount(0)
  expect(mine).toEqual([])
})

test('375 px: sin desplegables, la fila de géneros se desliza y sin scroll horizontal', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/')
  await expect(cards(page).first()).toBeVisible()
  await expect(filterSelects(page)).toHaveCount(0)
  const row = page.getByRole('group', { name: 'Géneros' })
  await expect(row).toBeVisible()
  await expect(row.evaluate((el) => el.scrollWidth > el.clientWidth)).resolves.toBe(true)
  await noHorizontalScroll(page)
})

test('inglés: «Anime catalog», «Every anime, most popular first.», «Catalog» y «This season»', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('animestack_lang', 'en'))
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Anime catalog' })).toBeVisible()
  await expect(page.getByText('Every anime, most popular first.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Catalog', exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'This season', exact: true })).toBeVisible()
  await expect(filterSelects(page)).toHaveCount(0)

  await chip(page, 'Comedy', 'Genres').click()
  await expect.poll(() => ids(page)).toEqual(['/anime/9003', '/anime/9004'])
  await expect(page.getByRole('button', { name: 'Clear filters' })).toHaveCount(0)
})
