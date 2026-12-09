// «Para ti» (C-15, reubicado): las recomendaciones ya no van en una fila sobre las pestañas de la portada,
// sino en la pestaña «Para ti» (`/?vista=para-ti`), solo con sesión. Cuadrícula como el catálogo, hasta 12
// tarjetas, cada una con «Porque te gustó…». Con el catálogo `fixture`: usuario con 1, 21 y 5114 puntuados.
// Sin semillas → needsList con enlace a Mi lista. Visitante: sin pestaña; ?vista=para-ti muestra Catálogo.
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

async function seedThree(page) {
  await putEntry(page, 1, { status: 'watched', score: 9 })
  await putEntry(page, 21, { status: 'watched', score: 8 })
  await putEntry(page, 5114, { status: 'watched', score: 10 })
}

const cards = (page) => page.locator('.anime-grid a.anime-card')
const paraTi = (page, name = 'Para ti') => page.getByRole('link', { name, exact: true })

test('con sesión y semillas: la pestaña «Para ti» lleva a la cuadrícula con «Porque te gustó…»', async ({ page }, testInfo) => {
  const username = uniqueUser(testInfo, 'reco')
  await register(page, username)
  await seedThree(page)

  await test.step('la pestaña aparece entre Catálogo y De temporada', async () => {
    await page.goto('/')
    await expect(paraTi(page)).toBeVisible()
    await expect(paraTi(page)).toHaveAttribute('href', '/?vista=para-ti')
  })

  await test.step('la portada ya no tiene la fila «Te puede gustar» encima de las pestañas', async () => {
    await expect(page.getByTestId('recommendations')).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'Te puede gustar' })).toHaveCount(0)
  })

  await test.step('la pestaña muestra la cuadrícula con hasta 12 tarjetas', async () => {
    await paraTi(page).click()
    await expect(page).toHaveURL(/\/\?vista=para-ti$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Para ti' })).toBeVisible()
    await expect(paraTi(page)).toHaveAttribute('aria-current', 'page')
    await expect(cards(page).first()).toBeVisible()
    const count = await cards(page).count()
    expect(count).toBeGreaterThanOrEqual(1)
    expect(count).toBeLessThanOrEqual(12)
    // Steins;Gate (9253) sale primero en el fixture; ningún anime de la lista puede aparecer.
    await expect(page.locator('.anime-grid a[href="/anime/9253"]')).toBeVisible()
    for (const owned of ['1', '21', '5114']) {
      await expect(page.locator(`.anime-grid a[href="/anime/${owned}"]`)).toHaveCount(0)
    }
  })

  await test.step('cada tarjeta dice por qué: «Porque te gustó…» o «Porque te gustaron… y…»', async () => {
    const because = page.locator('.anime-grid .reco-because')
    expect(await because.count()).toBe(await cards(page).count())
    await expect(because.first()).toHaveText(/^Porque te gust(ó|aron) .+/)
    await expect(because.first()).toContainText('Cowboy Bebop')
  })
})

test('usuario sin semillas: «Para ti» muestra needsList con enlace a Mi lista', async ({ page }, testInfo) => {
  const username = uniqueUser(testInfo, 'nolist')
  await register(page, username)

  await page.goto('/')
  await paraTi(page).click()
  await expect(page).toHaveURL(/\/\?vista=para-ti$/)
  await expect(page.getByText('Puntúa algunos animes de tu lista para recibir recomendaciones')).toBeVisible()
  await expect(cards(page)).toHaveCount(0)
  const link = page.getByRole('link', { name: 'Ir a Mi lista' })
  await expect(link).toHaveAttribute('href', '/mi-lista')
  await link.click()
  await expect(page).toHaveURL(/\/mi-lista$/)
})

test('visitante: no ve la pestaña «Para ti» y /?vista=para-ti muestra el Catálogo sin pedir /api/me/*', async ({ page }) => {
  const mine = []
  page.on('request', (req) => {
    if (new URL(req.url()).pathname.startsWith('/api/me/')) mine.push(req.url())
  })

  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Catálogo de anime' })).toBeVisible()
  await expect(paraTi(page)).toHaveCount(0)
  await expect(page.getByTestId('recommendations')).toHaveCount(0)

  await page.goto('/?vista=para-ti')
  await expect(page.getByRole('heading', { name: 'Catálogo de anime' })).toBeVisible()
  await expect(page.getByRole('heading', { level: 1, name: 'Para ti' })).toHaveCount(0)
  await expect(cards(page).first()).toBeVisible()
  expect(mine).toEqual([])
})

test('«Para ti» a 375 px: pestaña y cuadrícula sin scroll horizontal, tarjetas legibles y clicables', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 375, height: 812 })
  const username = uniqueUser(testInfo, 'reco375')
  await register(page, username)
  await seedThree(page)

  await page.goto('/?vista=para-ti')
  await expect(page.getByRole('heading', { level: 1, name: 'Para ti' })).toBeVisible()
  const first = cards(page).first()
  await expect(first).toBeVisible()
  await expect(page.locator('.anime-grid .reco-because').first()).toBeVisible()

  const box = await first.boundingBox()
  // Legible y con zona de toque: la tarjeta tiene al menos 44 px de alto y 80 de ancho.
  expect(box.height).toBeGreaterThanOrEqual(44)
  expect(box.width).toBeGreaterThanOrEqual(80)
  // Entera dentro de la pantalla.
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(375)

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow, 'scroll horizontal de la página a 375 px').toBeLessThanOrEqual(0)

  await first.click()
  await expect(page).toHaveURL(/\/anime\/\d+$/)
})

test('en inglés: la pestaña y el título dicen «For you»', async ({ page }, testInfo) => {
  const username = uniqueUser(testInfo, 'recoen')
  await register(page, username)
  await seedThree(page)

  await page.evaluate(() => localStorage.setItem('animestack_lang', 'en'))
  await page.goto('/')
  await expect(paraTi(page, 'For you')).toBeVisible()
  await paraTi(page, 'For you').click()
  await expect(page).toHaveURL(/\/\?vista=para-ti$/)
  await expect(page.getByRole('heading', { level: 1, name: 'For you' })).toBeVisible()
  await expect(page.locator('.anime-grid .reco-because').first()).toHaveText(/^Because you liked /)
})

// Con sesión, a 375 px, la pestaña activa «Top de siempre» queda dentro del área visible de la fila de pestañas
// (la fila se desliza y la activa se trae a la vista). Se mide contra el contenedor `nav.tabs`, no contra el viewport.
test('375 px con sesión: en /?vista=top, la pestaña «Top de siempre» queda dentro de la fila visible', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 375, height: 812 })
  const username = uniqueUser(testInfo, 'tabs375')
  await register(page, username)
  await seedThree(page)

  await page.goto('/?vista=top')
  const active = page.locator('nav.tabs .tab.active')
  await expect(active).toHaveText(/Top de siempre/)
  await expect(active).toHaveAttribute('aria-current', 'page')

  // Esperamos a que la fila haya terminado de colocarse (revealActive corre tras cargar).
  await expect.poll(async () => {
    const [tab, row] = await Promise.all([active.boundingBox(), page.locator('nav.tabs').boundingBox()])
    return tab.x >= row.x - 1 && tab.x + tab.width <= row.x + row.width + 1
  }).toBe(true)
})
