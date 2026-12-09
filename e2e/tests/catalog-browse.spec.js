// C-18: el Catálogo con filtros es la pestaña por defecto de la portada. Con el catálogo `fixture`:
// tipo Película → solo 9001; próximamente → 5114 y 9005; año actual → 9003; género Comedy desde la
// portada → 9003 y 9004. Los filtros viven en la URL (orden, tipo, estado, anio, generos, pagina).
import { test, expect } from '@playwright/test'

const THIS_YEAR = new Date().getFullYear()
const cards = (page) => page.locator('.anime-grid a.anime-card')
const ids = async (page) => (await cards(page).evaluateAll((els) => els.map((e) => e.getAttribute('href')))).sort()
const select = (page, name) => page.getByRole('combobox', { name, exact: true })

async function setViewport(page, testInfo) {
  if (testInfo.project.name.startsWith('movil')) await page.setViewportSize({ width: 375, height: 812 })
}

async function noHorizontalScroll(page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow, 'scroll horizontal de la página').toBeLessThanOrEqual(0)
}

test('la portada abre en Catálogo: pestaña marcada, filtros y resultados', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Catálogo de anime' })).toBeVisible()
  const tab = page.getByRole('link', { name: 'Catálogo', exact: true })
  await expect(tab).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('group', { name: 'Filtros del catálogo' })).toBeVisible()
  await expect(select(page, 'Orden')).toHaveValue('popularity')
  await expect(select(page, 'Tipo')).toHaveValue('')
  await expect(cards(page).first()).toBeVisible()
  await expect(page).toHaveURL(/\/$/)
})

test('cada filtro cambia la URL y los resultados', async ({ page }, testInfo) => {
  await setViewport(page, testInfo)
  await page.goto('/')
  await expect(cards(page).first()).toBeVisible()
  const before = await ids(page)
  expect(before).toEqual(expect.arrayContaining(['/anime/1', '/anime/9001']))

  await test.step('Tipo = Película → solo 9001', async () => {
    await select(page, 'Tipo').selectOption('movie')
    await expect(page).toHaveURL(/tipo=movie/)
    await expect.poll(() => ids(page)).toEqual(['/anime/9001'])
  })

  await test.step('quitar el tipo vuelve a la lista completa', async () => {
    await select(page, 'Tipo').selectOption('')
    await expect(page).not.toHaveURL(/tipo=/)
    await expect.poll(() => ids(page)).toEqual(before)
  })

  await test.step('Estado = Próximamente → 5114 y 9005', async () => {
    await select(page, 'Estado').selectOption('upcoming')
    await expect(page).toHaveURL(/estado=upcoming/)
    await expect.poll(() => ids(page)).toEqual(['/anime/5114', '/anime/9005'])
  })

  await test.step(`Año = ${THIS_YEAR} → 9003 (ONA en emisión)`, async () => {
    await select(page, 'Estado').selectOption('')
    await select(page, 'Año').selectOption(String(THIS_YEAR))
    await expect(page).toHaveURL(new RegExp(`anio=${THIS_YEAR}`))
    await expect.poll(() => ids(page)).toEqual(['/anime/9003'])
  })

  await test.step('Orden = Mejor puntuados → 5114 (9,1) primero', async () => {
    await select(page, 'Año').selectOption('')
    await select(page, 'Orden').selectOption('score')
    await expect(page).toHaveURL(/orden=score/)
    await expect(cards(page).first()).toHaveAttribute('href', '/anime/5114')
  })
})

test('combinación de filtros: Tipo TV + Próximamente → 9005 y no 9001', async ({ page }) => {
  await page.goto('/?tipo=tv&estado=upcoming')
  await expect(select(page, 'Tipo')).toHaveValue('tv')
  await expect(select(page, 'Estado')).toHaveValue('upcoming')
  await expect.poll(() => ids(page)).toEqual(['/anime/5114', '/anime/9005'])
})

test('género desde la portada filtra el catálogo en el sitio (sin ir a /buscar)', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Comedy', exact: true }).click()
  await expect(page).toHaveURL(/\/\?generos=Comedy$/)
  await expect(page).not.toHaveURL(/\/buscar/)
  await expect(page.getByRole('heading', { name: 'Catálogo de anime' })).toBeVisible()
  await expect.poll(() => ids(page)).toEqual(['/anime/9003', '/anime/9004'])
})

test('género desde «De temporada» salta a Catálogo con ese género', async ({ page }) => {
  await page.goto('/?vista=temporada')
  await expect(page.getByRole('heading', { name: 'Animes del momento' })).toBeVisible()
  await page.getByRole('button', { name: 'Comedy', exact: true }).click()
  await expect(page).toHaveURL(/\/\?generos=Comedy$/)
  await expect(page.getByRole('heading', { name: 'Catálogo de anime' })).toBeVisible()
  await expect.poll(() => ids(page)).toEqual(['/anime/9003', '/anime/9004'])
})

test('«Limpiar filtros» quita todo y vuelve a /; solo se ve con algún filtro activo', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Limpiar filtros' })).toHaveCount(0)

  // Con resultados: sin ellos aparece también el «Limpiar» del estado vacío.
  await page.goto('/?tipo=movie&orden=score')
  const bar = page.getByRole('group', { name: 'Filtros del catálogo' }).getByRole('button', { name: 'Limpiar filtros' })
  await expect(bar).toBeVisible()
  await bar.click()
  await expect(page).toHaveURL(/\/$/)
  await expect(select(page, 'Tipo')).toHaveValue('')
  await expect(select(page, 'Orden')).toHaveValue('popularity')
  await expect(page.getByRole('button', { name: 'Limpiar filtros' })).toHaveCount(0)
})

test('atrás y adelante del navegador recorren los filtros', async ({ page }) => {
  await page.goto('/')
  await expect(cards(page).first()).toBeVisible()
  const all = await ids(page)
  await select(page, 'Tipo').selectOption('movie')
  await expect.poll(() => ids(page)).toEqual(['/anime/9001'])

  await page.goBack()
  await expect(page).toHaveURL(/\/$/)
  await expect.poll(() => ids(page)).toEqual(all)

  await page.goForward()
  await expect(page).toHaveURL(/tipo=movie/)
  await expect.poll(() => ids(page)).toEqual(['/anime/9001'])
})

test('la pestaña De temporada muestra lo de antes y no tiene barra de filtros', async ({ page }) => {
  await page.goto('/?vista=temporada')
  await expect(page.getByRole('heading', { name: 'Animes del momento' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'De temporada', exact: true })).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('group', { name: 'Filtros del catálogo' })).toHaveCount(0)
  await expect.poll(() => ids(page)).toEqual(expect.arrayContaining(['/anime/1', '/anime/21', '/anime/5114']))
  await expect.poll(() => ids(page)).not.toContain('/anime/9001')

  await page.getByRole('link', { name: 'Catálogo', exact: true }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(select(page, 'Orden')).toBeVisible()
})

test('visitante sin sesión: el catálogo funciona y no pide nada a /api/me/*', async ({ page }) => {
  const mine = []
  page.on('request', (req) => {
    if (new URL(req.url()).pathname.startsWith('/api/me/')) mine.push(req.url())
  })
  await page.goto('/')
  await select(page, 'Tipo').selectOption('movie')
  await expect.poll(() => ids(page)).toEqual(['/anime/9001'])
  await expect(page.getByTestId('recommendations')).toHaveCount(0)
  expect(mine).toEqual([])
})

test('375 px: los desplegables en dos columnas y sin scroll horizontal', async ({ page }, testInfo) => {
  await setViewport(page, testInfo)
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/')
  const orden = await select(page, 'Orden').boundingBox()
  const tipo = await select(page, 'Tipo').boundingBox()
  const estado = await select(page, 'Estado').boundingBox()
  // Dos columnas: Orden y Tipo en la misma fila; Estado debajo.
  expect(Math.abs(orden.y - tipo.y)).toBeLessThan(2)
  expect(tipo.x).toBeGreaterThan(orden.x)
  expect(estado.y).toBeGreaterThan(orden.y)
  for (const box of [orden, tipo, estado]) expect(box.x + box.width).toBeLessThanOrEqual(375)
  await noHorizontalScroll(page)
})

test('inglés: «Anime catalog», «Catalog», «This season», «All-time top» y los filtros en inglés', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('animestack_lang', 'en'))
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Anime catalog' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Catalog', exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'This season', exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'All-time top', exact: true })).toBeVisible()
  await expect(select(page, 'Sort')).toBeVisible()
  await expect(select(page, 'Type')).toBeVisible()
  await expect(select(page, 'Status')).toBeVisible()
  await expect(select(page, 'Year')).toBeVisible()

  await select(page, 'Type').selectOption('movie')
  await expect.poll(() => ids(page)).toEqual(['/anime/9001'])
  await expect(page.getByRole('button', { name: 'Clear filters' })).toBeVisible()
})

test('sin resultados: «No hay animes con esos filtros.» con su botón para limpiar', async ({ page }) => {
  await page.goto('/?tipo=ova&estado=upcoming')
  await expect(page.getByText('No hay animes con esos filtros.')).toBeVisible()
  await expect(cards(page)).toHaveCount(0)
  // Hay dos «Limpiar filtros»: el de la barra y el del estado vacío; cualquiera de los dos sirve.
  await page.getByRole('button', { name: 'Limpiar filtros' }).last().click()
  await expect(page).toHaveURL(/\/$/)
  await expect.poll(() => ids(page)).toContain('/anime/9001')
})
