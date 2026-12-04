// QA-19: «inglés principal» de punta a punta (contrato C-4), con el catálogo `fixture`.
// El 5114 tiene inglés distinto: principal «The Alchemist of Steel: Brotherhood» y, debajo y en gris,
// «Fullmetal Alchemist: Brotherhood». El 1 (Cowboy Bebop) tiene el mismo nombre: sin subtítulo.
import { test, expect } from '@playwright/test'

const PASSWORD = 'contraseña123'
const ENGLISH = 'The Alchemist of Steel: Brotherhood'
const ORIGINAL = 'Fullmetal Alchemist: Brotherhood'

function uniqueUser(testInfo) {
  const suffix = `${Date.now().toString(36)}${testInfo.project.name.length}${testInfo.repeatEachIndex}`
  return `e2t_${suffix}`.slice(0, 30)
}

async function seedUser(page, username) {
  const api = page.context().request
  const reg = await api.post('/api/auth/register', { data: { username, email: `${username}@example.com`, password: PASSWORD } })
  expect(reg.status()).toBe(201)
  const put = await api.put('/api/me/list/5114', { data: { status: 'watching', episodesWatched: 1 } })
  expect(put.ok()).toBe(true)
  expect((await put.json()).entry).toMatchObject({ title: ORIGINAL, titleEnglish: ENGLISH })
  expect((await api.put('/api/me/list/1', { data: { status: 'watched', score: 9 } })).ok()).toBe(true)
}

// Color real del subtítulo frente al del título y al de --text-muted (resuelto en la página).
async function colors(page, subtitle, mainTitle) {
  const muted = await page.evaluate(() => {
    const probe = document.createElement('span')
    probe.style.color = 'var(--text-muted)'
    document.body.append(probe)
    const value = getComputedStyle(probe).color
    probe.remove()
    return value
  })
  return {
    muted,
    subtitle: await subtitle.evaluate((el) => getComputedStyle(el).color),
    main: await mainTitle.evaluate((el) => getComputedStyle(el).color),
  }
}

async function expectGray(page, subtitle, mainTitle) {
  const c = await colors(page, subtitle, mainTitle)
  expect(c.subtitle).toBe(c.muted)
  expect(c.subtitle).not.toBe(c.main)
}

const noHorizontalScroll = async (page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)

test('títulos: inglés principal y japonés en gris debajo (Explorar, ficha, Mi lista)', async ({ page }, testInfo) => {
  await seedUser(page, uniqueUser(testInfo))

  await test.step('Explorar: la tarjeta del 5114 lleva el inglés y el japonés en gris; Cowboy Bebop, sin subtítulo', async () => {
    await page.goto('/')
    const card = page.locator('a.anime-card[href="/anime/5114"]').first()
    await expect(card.locator('.anime-card-title')).toHaveText(ENGLISH)
    const sub = card.locator('.original-title')
    await expect(sub).toHaveText(ORIGINAL)
    await expect(sub).toHaveAttribute('title', ORIGINAL)
    await expectGray(page, sub, card.locator('.anime-card-title'))
    // Una línea, cortada con «…» si no cabe.
    expect(await sub.evaluate((el) => [getComputedStyle(el).whiteSpace, getComputedStyle(el).textOverflow])).toEqual(['nowrap', 'ellipsis'])

    const bebop = page.locator('a.anime-card[href="/anime/1"]').first()
    await expect(bebop.locator('.anime-card-title')).toHaveText('Cowboy Bebop')
    await expect(bebop.locator('.original-title')).toHaveCount(0)
    await noHorizontalScroll(page)
  })

  await test.step('ficha: h1 en inglés, el japonés debajo en gris y el alt de la portada en inglés', async () => {
    await page.goto('/anime/5114')
    const h1 = page.getByRole('heading', { level: 1 })
    await expect(h1).toHaveText(ENGLISH)
    const sub = page.locator('.anime-detail-main > p.muted').first()
    await expect(sub).toHaveText(ORIGINAL)
    await expectGray(page, sub, h1)
    // El fixture no tiene imagen (sale «Sin imagen»); si la hubiera, su alt va en inglés.
    for (const img of await page.locator('.anime-detail-cover img').all()) {
      await expect(img).toHaveAttribute('alt', `Portada de ${ENGLISH}`)
    }
    await noHorizontalScroll(page)
  })

  await test.step('Mi lista: inglés como enlace principal y el japonés en gris; Cowboy Bebop sin subtítulo', async () => {
    await page.goto('/mi-lista')
    const link = page.locator('a.my-list-title[href="/anime/5114"]')
    await expect(link).toContainText(ENGLISH)
    const sub = link.locator('.original-title')
    await expect(sub).toHaveText(ORIGINAL)
    await expectGray(page, sub, link)
    await page.goto('/mi-lista?estado=visto')
    await expect(page.locator('a.my-list-title[href="/anime/1"] .original-title')).toHaveCount(0)
    await noHorizontalScroll(page)
  })
})
