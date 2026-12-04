// QA-21: etiqueta del estado de emisión de punta a punta (contrato C-6; BACK-19 + FRONT-15).
// Catálogo `fixture`: 1 Cowboy Bebop = finished, 21 One Piece = airing, 5114 FMA:B = upcoming.
// Solo en el catálogo y en la ficha; Mi lista no cambia. Contraste AA (≥ 4.5:1) en claro y oscuro,
// medido con los colores calculados por el navegador.
import { test, expect } from '@playwright/test'

const PASSWORD = 'contraseña123'
const EXPECTED = {
  es: { 1: 'Finalizado', 21: 'En emisión', 5114: 'Próximamente' },
  en: { 1: 'Finished', 21: 'Airing', 5114: 'Upcoming' },
}
const CLASS = { 1: 'airing-finished', 21: 'airing-airing', 5114: 'airing-upcoming' }

function uniqueUser(testInfo, prefix) {
  const suffix = `${Date.now().toString(36)}${testInfo.project.name.length}${testInfo.repeatEachIndex}`
  return `${prefix}_${suffix}`.slice(0, 30)
}

async function seedUser(page, username) {
  const api = page.context().request
  const reg = await api.post('/api/auth/register', { data: { username, email: `${username}@example.com`, password: PASSWORD } })
  expect(reg.status()).toBe(201)
}

// Contraste WCAG 2.x entre dos colores rgb()/rgba() opacos.
function contrast(fg, bg) {
  const lum = (css) => {
    const [r, g, b] = css
      .match(/[\d.]+/g)
      .slice(0, 3)
      .map(Number)
      .map((v) => {
        const c = v / 255
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
      })
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x)
  return (a + 0.05) / (b + 0.05)
}

const colorsOf = (locator) =>
  locator.evaluate((el) => {
    const s = getComputedStyle(el)
    return { color: s.color, background: s.backgroundColor }
  })

async function setTheme(page, theme) {
  await page.evaluate((t) => {
    document.documentElement.dataset.theme = t
  }, theme)
}

const overlaps = (a, b) => a && b && a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

async function checkExplore(page, lang) {
  await page.goto('/')
  for (const [malId, text] of Object.entries(EXPECTED[lang])) {
    const card = page.locator(`a.anime-card[href="/anime/${malId}"]`).first()
    const badge = card.locator('.airing-badge')
    await expect(badge).toHaveText(text)
    await expect(badge).toHaveClass(new RegExp(`\\b${CLASS[malId]}\\b`))
    await expect(badge).toBeVisible()
    // No tapa la portada ni el título, y queda dentro de la tarjeta.
    const [b, cover, title, box] = await Promise.all([
      badge.boundingBox(),
      card.locator('.anime-card-cover').boundingBox(),
      card.locator('.anime-card-title').boundingBox(),
      card.boundingBox(),
    ])
    expect(overlaps(b, cover), `${malId} tapa la portada`).toBe(false)
    expect(overlaps(b, title), `${malId} tapa el título`).toBe(false)
    expect(b.x >= box.x - 0.5 && b.x + b.width <= box.x + box.width + 0.5, `${malId} se sale de la tarjeta`).toBe(true)
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
}

test.describe('es-ES', () => {
  test.use({ locale: 'es-ES' })

  test('Explorar, ficha y Mi lista; contraste AA en claro y oscuro', async ({ page }, testInfo) => {
    await seedUser(page, uniqueUser(testInfo, 'e2a'))

    await test.step('Explorar: una etiqueta por tarjeta, con su texto y clase, sin tapar portada ni título', async () => {
      await checkExplore(page, 'es')
    })

    await test.step('contraste AA (≥ 4.5:1) de las tres etiquetas en tema claro y oscuro', async () => {
      for (const theme of ['light', 'dark']) {
        await setTheme(page, theme)
        const seen = new Set()
        for (const malId of Object.keys(CLASS)) {
          const badge = page.locator(`a.anime-card[href="/anime/${malId}"] .airing-badge`).first()
          const { color, background } = await colorsOf(badge)
          expect(background, `${theme} ${malId}: fondo transparente`).not.toMatch(/rgba\(0, 0, 0, 0\)|transparent/)
          const ratio = contrast(color, background)
          expect(ratio, `${theme} ${malId}: ${color} sobre ${background} = ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(4.5)
          seen.add(background)
        }
        // Tres colores distintos por estado (además del texto).
        expect(seen.size, theme).toBe(3)
      }
      await setTheme(page, 'light')
    })

    await test.step('ficha: la etiqueta va debajo del h1 y «Datos» ya no repite el estado', async () => {
      for (const [malId, text] of Object.entries(EXPECTED.es)) {
        await page.goto(`/anime/${malId}`)
        const h1 = page.getByRole('heading', { level: 1 })
        await expect(h1).toBeVisible()
        const badge = page.locator('.anime-detail-main .airing-badge')
        await expect(badge).toHaveCount(1)
        await expect(badge).toHaveText(text)
        const [hb, bb] = [await h1.boundingBox(), await badge.boundingBox()]
        expect(bb.y, `${malId}: la etiqueta va debajo del título`).toBeGreaterThanOrEqual(hb.y + hb.height - 1)
        await expect(page.locator('dl.facts dt', { hasText: /^Estado$/ })).toHaveCount(0)
        await expect(page.locator('dl.facts')).not.toContainText(/Finished Airing|Currently Airing|Not yet aired/)
        expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
      }
    })

    await test.step('Mi lista no lleva etiqueta de emisión', async () => {
      const api = page.context().request
      expect((await api.put('/api/me/list/21', { data: { status: 'watching' } })).ok()).toBe(true)
      await page.goto('/mi-lista')
      await expect(page.getByRole('link', { name: 'One Piece' })).toBeVisible()
      await expect(page.locator('.airing-badge')).toHaveCount(0)
    })
  })
})

test.describe('en-US', () => {
  test.use({ locale: 'en-US' })

  test('Explorar y ficha con los textos en inglés', async ({ page }, testInfo) => {
    await seedUser(page, uniqueUser(testInfo, 'e2b'))
    await checkExplore(page, 'en')
    await page.goto('/anime/5114')
    await expect(page.locator('.anime-detail-main .airing-badge')).toHaveText('Upcoming')
    await expect(page.locator('dl.facts dt', { hasText: /^Status$/ })).toHaveCount(0)
  })
})
