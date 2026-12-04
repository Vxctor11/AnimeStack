// QA-23: puntuar con 5 estrellas con medias (contrato C-7, PLAN-R8; FRONT-17), a 375 y 1280 px.
// En Mi lista y en la ficha: 3,5 estrellas se guardan como 7 y siguen ahí al recargar; «Quitar nota»
// deja la nota en null; sin scroll horizontal; cada mitad es un blanco táctil de ≥ 20 × 24 px.
import { test, expect } from '@playwright/test'

const PASSWORD = 'contraseña123'

function uniqueUser(testInfo, prefix) {
  const suffix = `${Date.now().toString(36)}${testInfo.project.name.length}${testInfo.repeatEachIndex}`
  return `${prefix}_${suffix}`.slice(0, 30)
}

// Registro y entrada sin nota por API (comparten la cookie con la página).
async function seedUser(page, username) {
  const api = page.context().request
  const reg = await api.post('/api/auth/register', { data: { username, email: `${username}@example.com`, password: PASSWORD } })
  expect(reg.status()).toBe(201)
  expect((await api.put('/api/me/list/1', { data: { status: 'watched' } })).ok()).toBe(true)
}

async function savedScore(page) {
  const res = await page.context().request.get('/api/me/list/1')
  expect(res.ok()).toBe(true)
  return (await res.json()).entry.score
}

// Los radios están ocultos a la vista: se hace clic en su mitad de estrella (la etiqueta).
async function clickHalf(rating, name) {
  const radio = rating.getByRole('radio', { name })
  const id = await radio.getAttribute('id')
  const half = id ? rating.locator(`label[for="${id}"]`) : radio
  await half.click()
  return radio
}

async function expectNoHorizontalScroll(page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(0)
}

// Las 5 estrellas caben y cada mitad mide al menos 20 × 24 px (C-7).
async function expectTouchTargets(page, rating) {
  const viewport = page.viewportSize()
  const box = await rating.boundingBox()
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(viewport.width)
  const radios = rating.getByRole('radio')
  await expect(radios).toHaveCount(10)
  // Desde 375 px cada estrella mide ~40 px (a 320 bajan a 36: INFO aceptado por el Lead).
  const stars = rating.locator('.star')
  await expect(stars).toHaveCount(5)
  for (let i = 0; i < 5; i++) {
    const star = await stars.nth(i).boundingBox()
    expect(star.width, `ancho de la estrella ${i + 1}`).toBeGreaterThanOrEqual(39.5)
  }
  for (let i = 0; i < 10; i++) {
    const id = await radios.nth(i).getAttribute('id')
    if (!id) continue
    const half = await rating.locator(`label[for="${id}"]`).boundingBox()
    expect(half, `mitad ${i + 1}`).not.toBeNull()
    expect(half.width, `ancho de la mitad ${i + 1}`).toBeGreaterThanOrEqual(19.5)
    expect(half.height, `alto de la mitad ${i + 1}`).toBeGreaterThanOrEqual(24)
    expect(half.x + half.width, `mitad ${i + 1} dentro de la pantalla`).toBeLessThanOrEqual(viewport.width)
  }
}

const PLACES = [
  {
    name: 'Mi lista',
    url: '/mi-lista?estado=visto',
    scope: (page) => page.getByRole('listitem').filter({ hasText: 'Cowboy Bebop' }),
  },
  {
    name: 'la ficha',
    url: '/anime/1',
    scope: (page) => page.getByRole('region', { name: 'Mi lista' }),
  },
]

for (const place of PLACES) {
  test(`estrellas en ${place.name}: 3,5 → 7, sigue al recargar, «Quitar nota» → null`, async ({ page }, testInfo) => {
    await seedUser(page, uniqueUser(testInfo, place.url.startsWith('/anime') ? 'e2r_f' : 'e2r_l'))
    await page.goto(place.url)
    const scope = place.scope(page)
    const rating = scope.getByRole('group', { name: 'Puntuación' })
    await expect(rating).toBeVisible()

    await test.step('sin nota: «Sin puntuar», ningún radio marcado y sin «Quitar nota»', async () => {
      await expect(scope).toContainText('Sin puntuar')
      for (const r of await rating.getByRole('radio').all()) await expect(r).not.toBeChecked()
      await expect(scope.getByRole('button', { name: 'Quitar nota' })).toHaveCount(0)
    })

    await test.step('tamaño y sin scroll horizontal', async () => {
      await expectTouchTargets(page, rating)
      await expectNoHorizontalScroll(page)
    })

    await test.step('3,5 estrellas se guardan como 7', async () => {
      const saved = page.waitForResponse((r) => r.url().endsWith('/api/me/list/1') && r.request().method() === 'PATCH')
      const radio = await clickHalf(rating, '3,5 estrellas')
      const res = await saved
      expect(res.status()).toBe(200)
      expect(res.request().postDataJSON()).toEqual({ score: 7 })
      await expect(radio).toBeChecked()
      await expect(scope).toContainText('3,5 / 5')
      await expect(radio).toBeEnabled()
      expect(await savedScore(page)).toBe(7)
    })

    await test.step('siguen ahí al recargar', async () => {
      await page.reload()
      const again = place.scope(page).getByRole('group', { name: 'Puntuación' })
      await expect(again.getByRole('radio', { name: '3,5 estrellas' })).toBeChecked()
      await expect(place.scope(page)).toContainText('3,5 / 5')
    })

    await test.step('volver a tocar 3,5 no la borra', async () => {
      const again = place.scope(page).getByRole('group', { name: 'Puntuación' })
      await clickHalf(again, '3,5 estrellas')
      await expect(again.getByRole('radio', { name: '3,5 estrellas' })).toBeChecked()
      expect(await savedScore(page)).toBe(7)
    })

    await test.step('«Quitar nota» la deja en null (también tras recargar)', async () => {
      const s = place.scope(page)
      await s.getByRole('button', { name: 'Quitar nota' }).click()
      await expect(s).toContainText('Sin puntuar')
      await expect(s.getByRole('button', { name: 'Quitar nota' })).toHaveCount(0)
      await expect.poll(() => savedScore(page)).toBeNull()
      await page.reload()
      await expect(place.scope(page)).toContainText('Sin puntuar')
      await expectNoHorizontalScroll(page)
    })
  })
}

test('teclado en la ficha: flechas de media en media estrella', async ({ page }, testInfo) => {
  await seedUser(page, uniqueUser(testInfo, 'e2r_k'))
  expect((await page.context().request.patch('/api/me/list/1', { data: { score: 7 } })).ok()).toBe(true)
  await page.goto('/anime/1')
  const rating = page.getByRole('region', { name: 'Mi lista' }).getByRole('group', { name: 'Puntuación' })
  const seven = rating.getByRole('radio', { name: '3,5 estrellas' })
  await expect(seven).toBeChecked()
  await seven.focus()
  await page.keyboard.press('ArrowRight')
  await expect(rating.getByRole('radio', { name: '4 estrellas' })).toBeChecked()
  await expect.poll(() => savedScore(page)).toBe(8)
  await expect(rating.getByRole('radio', { name: '4 estrellas' })).toBeEnabled()
  await rating.getByRole('radio', { name: '4 estrellas' }).focus()
  await page.keyboard.press('ArrowLeft')
  await expect(seven).toBeChecked()
  await expect.poll(() => savedScore(page)).toBe(7)
})

test('en inglés: «Rating», «3.5 stars» y «Clear rating»', async ({ page }, testInfo) => {
  await page.addInitScript(() => localStorage.setItem('animestack_lang', 'en'))
  await seedUser(page, uniqueUser(testInfo, 'e2r_e'))
  await page.goto('/anime/1')
  const scope = page.getByRole('region', { name: 'My list' })
  const rating = scope.getByRole('group', { name: 'Rating' })
  await expect(scope).toContainText('Not rated')
  const radio = await clickHalf(rating, '3.5 stars')
  await expect(radio).toBeChecked()
  await expect(scope).toContainText('3.5 / 5')
  await expect.poll(() => savedScore(page)).toBe(7)
  await scope.getByRole('button', { name: 'Clear rating' }).click()
  await expect(scope).toContainText('Not rated')
  await expect.poll(() => savedScore(page)).toBeNull()
})
