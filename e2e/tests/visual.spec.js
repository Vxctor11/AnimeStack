// QA-24: estilo «Bento + Póster» (contrato C-8, PLAN-R9 §1; FRONT-18 y FRONT-19), a 375 y 1280 px.
// - Sin scroll horizontal en la ficha, el catálogo y Mi lista, en claro y en oscuro.
// - Contraste AA calculado en el navegador: todo texto visible (4,5:1; 3:1 si es grande), botones con
//   acento, etiquetas de emisión y estrellas (3:1 como elemento gráfico), en claro y en oscuro.
// - El fondo de póster de la ficha solo aparece en oscuro y va con aria-hidden.
// - Fuentes autoalojadas: ninguna petición sale del origen de la app.
import { test, expect } from '@playwright/test'

const PASSWORD = 'contraseña123'
const THEME_KEY = 'animestack-theme' // = THEME_STORAGE_KEY de client/src/lib/theme.js
const POSTER = '/qa-poster.png'
// PNG de 8×8 px amarillo vivo: el póster que la ficha desenfoca (el catálogo `fixture` no trae imágenes).
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEUlEQVR4nGP4cEIDK2IYWhIAFYl4AaKvK0UAAAAASUVORK5CYII=', 'base64')
// Pósteres de prueba de 8×8 px y un solo color: muy claro y saturado (R9-L1: el póster se ve más).
const POSTERS = {
  amarillo: PNG,
  blanco: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEUlEQVR4nGP49esrVsQwtCQAx0C6QWT/wIwAAAAASUVORK5CYII=', 'base64'),
  magenta: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEUlEQVR4nGN4JlKBFTEMLQkAQGRcgW9Vf1gAAAAASUVORK5CYII=', 'base64'),
  // Mitad magenta (#eb1e8c) y mitad naranja (#ff8c00).
  'magenta-naranja': Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAFklEQVR4nGN4LdcDR/97GOCIYWhJAABGUWQBV/YZtAAAAABJRU5ErkJggg==', 'base64'),
}

function uniqueUser(testInfo, prefix) {
  const suffix = `${Date.now().toString(36)}${testInfo.project.name.length}${testInfo.repeatEachIndex}`
  return `${prefix}_${suffix}`.slice(0, 30)
}

// Usuario con Cowboy Bebop en Visto y nota 7 (estrellas en la ficha y en Mi lista).
async function seedUser(page, username) {
  const api = page.context().request
  const reg = await api.post('/api/auth/register', { data: { username, email: `${username}@example.com`, password: PASSWORD } })
  expect(reg.status()).toBe(201)
  expect((await api.put('/api/me/list/1', { data: { status: 'watched', score: 7 } })).ok()).toBe(true)
}

// El tema se elige como lo haría el usuario: guardado en localStorage y aplicado al cargar.
async function useTheme(page, theme) {
  await page.addInitScript(([key, value]) => localStorage.setItem(key, value), [THEME_KEY, theme])
}

async function expectTheme(page, theme) {
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
}

// Bugs reales ya reportados que todavía no se corrigieron: se anotan con su ID (en lugar de fallar) para que
// el resto de la auditoría siga siendo estricta. Vacía desde que se corrigieron R9-Q1 y R9-Q2 (pruebas al final).
const KNOWN_BUGS = [
]
const knownBug = (f) => KNOWN_BUGS.find((b) => b.cls.test(f.cls) && b.text.test(f.text))
function splitKnown(where, failures) {
  const rest = []
  for (const f of failures) {
    const bug = knownBug(f)
    if (bug) test.info().annotations.push({ type: `bug conocido ${bug.id}`, description: `${where}: «${f.text}» ${f.fg} sobre ${f.bg} = ${f.ratio}` })
    else rest.push(f)
  }
  return rest
}

async function expectNoHorizontalScroll(page, where) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow, `${where}: scroll horizontal de ${overflow} px`).toBeLessThanOrEqual(0)
}

// Espera a que no quede ningún esqueleto ni spinner de carga.
async function settle(page) {
  await expect(page.locator('[role="status"]').filter({ hasText: /^(Cargando|Loading|Comparando|Comparing)/ })).toHaveCount(0, { timeout: 15_000 })
  await page.evaluate(() => document.fonts.ready)
}

// Corre en el navegador. Contraste WCAG 2.x de todo texto visible con su fondo efectivo
// (capas de fondo semitransparentes compuestas hacia arriba), y de las estrellas.
function auditContrast() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  const toRgba = (css) => {
    const m = /^rgba?\(([^)]+)\)$/.exec(css.trim())
    if (m) {
      const [r, g, b, a = 1] = m[1].split(/[\s,/]+/).filter(Boolean).map(Number)
      return { r, g, b, a }
    }
    // Otras sintaxis (oklch, color(), color-mix…): se resuelven con un canvas.
    ctx.clearRect(0, 0, 1, 1)
    ctx.fillStyle = '#000'
    ctx.fillStyle = css
    ctx.fillRect(0, 0, 1, 1)
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data
    return { r, g, b, a: a / 255 }
  }
  const over = (top, bottom) => ({
    r: top.r * top.a + bottom.r * (1 - top.a),
    g: top.g * top.a + bottom.g * (1 - top.a),
    b: top.b * top.a + bottom.b * (1 - top.a),
    a: 1,
  })
  const lum = ({ r, g, b }) => {
    const ch = (v) => {
      const c = v / 255
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    }
    return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b)
  }
  const ratio = (x, y) => {
    const [a, b] = [lum(x), lum(y)].sort((p, q) => q - p)
    return (a + 0.05) / (b + 0.05)
  }
  const hex = ({ r, g, b }) => '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')

  // Fondos efectivos: se suben las capas hasta una opaca. Un degradado cuenta con cada uno de sus colores
  // (se toma el peor); una imagen (url) no se puede calcular: se usa el color de fondo y queda «aproximado».
  const splitTop = (value) => {
    const parts = []
    let depth = 0
    let current = ''
    for (const ch of value) {
      if (ch === '(') depth++
      if (ch === ')') depth--
      if (ch === ',' && depth === 0) {
        parts.push(current)
        current = ''
      } else current += ch
    }
    return [...parts, current]
  }
  const backgroundsOf = (el) => {
    const layers = [] // de arriba hacia abajo; cada capa, sus colores posibles
    let approx = false
    for (let node = el; node && node.nodeType === 1; node = node.parentElement) {
      const s = getComputedStyle(node)
      if (s.backgroundImage !== 'none') {
        if (/url\(/.test(s.backgroundImage)) approx = true
        // Varias imágenes separadas por comas: la primera va arriba. Cada degradado es una capa.
        for (const image of splitTop(s.backgroundImage)) {
          const stops = (image.match(/(?:rgba?|color|oklch|oklab|lab|lch|hsla?)\([^()]*\)/g) ?? []).map(toRgba)
          if (stops.length) layers.push(stops)
          if (stops.length > 1) approx = true // no se sabe qué parte del degradado queda detrás del texto
        }
      }
      const c = toRgba(s.backgroundColor)
      if (c.a > 0) layers.push([c])
      if (c.a >= 1) break
    }
    let bases = [{ r: 255, g: 255, b: 255, a: 1 }]
    for (const options of layers.reverse()) bases = bases.flatMap((b) => options.map((o) => over(o, b))).slice(0, 64)
    return { bases, approx }
  }
  // El peor contraste de un color contra los fondos posibles.
  const worst = (color, bases) =>
    bases
      .map((bg) => ({ bg, r: ratio(over(color, bg), bg) }))
      .reduce((a, b) => (b.r < a.r ? b : a))
  const opacityOf = (el) => {
    let o = 1
    for (let node = el; node && node.nodeType === 1; node = node.parentElement) o *= Number(getComputedStyle(node).opacity)
    return o
  }
  const visible = (el) => {
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false
    const r = el.getBoundingClientRect()
    if (r.width <= 1 || r.height <= 1) return false // .visually-hidden y similares
    const s = getComputedStyle(el)
    return !(s.clip === 'rect(0px, 0px, 0px, 0px)' || s.clipPath === 'inset(50%)')
  }

  const results = { checked: 0, approx: 0, failures: [], decorative: [], accent: [], stars: [] }
  for (const el of document.body.querySelectorAll('*')) {
    const text = [...el.childNodes]
      .filter((n) => n.nodeType === 3)
      .map((n) => n.textContent)
      .join('')
      .trim()
    if (!text || !visible(el)) continue
    if (el.closest(':disabled, [aria-disabled="true"]')) continue // WCAG 1.4.3 excluye los controles inactivos
    const s = getComputedStyle(el)
    const { bases, approx } = backgroundsOf(el)
    const fgRaw = toRgba(s.color)
    const { bg, r } = worst({ ...fgRaw, a: fgRaw.a * opacityOf(el) }, bases)
    const fg = over({ ...fgRaw, a: fgRaw.a * opacityOf(el) }, bg)
    const size = parseFloat(s.fontSize)
    const large = size >= 24 || (size >= 18.66 && Number(s.fontWeight) >= 700)
    const need = large ? 3 : 4.5
    results.checked++
    if (approx) results.approx++
    const item = { text: text.slice(0, 40), tag: el.tagName.toLowerCase(), cls: String(el.className).slice(0, 40), fg: hex(fg), bg: hex(bg), ratio: Math.round(r * 100) / 100, need, approx }
    // Texto marcado como decorativo (aria-hidden, p. ej. la inicial del avatar junto al nombre): WCAG 1.4.3
    // no lo exige; se informa aparte.
    if (el.closest('[aria-hidden="true"]')) {
      if (r < need) results.decorative.push(item)
      continue
    }
    if (r < need) results.failures.push(item)
    // Botones o enlaces con fondo de acento (rojo AnimeStack, C-8).
    const own = toRgba(s.backgroundColor)
    if (own.a > 0.5 && own.r > 200 && own.g < 110 && own.b < 120) results.accent.push(item)
  }

  for (const star of document.querySelectorAll('.star-rating .star')) {
    if (!visible(star)) continue
    const { bases, approx } = backgroundsOf(star)
    const parts = [
      ['contorno', star.querySelector('.star-outline'), 'stroke'],
      ['relleno', star.querySelector('.star-fill'), 'fill'],
    ]
    for (const [part, node, prop] of parts) {
      if (!node) continue
      const c = toRgba(getComputedStyle(node)[prop])
      if (c.a === 0) continue
      const { bg, r } = worst({ ...c, a: c.a * opacityOf(node) }, bases)
      results.stars.push({ part, fill: star.dataset.fill, color: hex(c), bg: hex(bg), ratio: Math.round(r * 100) / 100, approx })
    }
  }
  return results
}

async function audit(page, where, sink) {
  await settle(page)
  const r = await page.evaluate(auditContrast)
  expect(r.checked, `${where}: textos revisados`).toBeGreaterThan(5)
  // Sobre un fondo calculable, falla. Sobre degradado o imagen se toma el peor caso y se anota para revisarlo a mano.
  const failures = splitKnown(where, r.failures)
  const exact = failures.filter((f) => !f.approx)
  const doubtful = failures.filter((f) => f.approx)
  expect.soft(exact, `${where}: textos por debajo de AA`).toEqual([])
  for (const f of doubtful) {
    test.info().annotations.push({ type: 'contraste a revisar', description: `${where}: «${f.text}» ${f.fg} sobre ${f.bg} (peor caso) = ${f.ratio}` })
  }
  for (const f of r.decorative) {
    test.info().annotations.push({ type: 'decorativo bajo AA', description: `${where}: «${f.text}» (.${f.cls}) ${f.fg} sobre ${f.bg} = ${f.ratio}` })
  }
  for (const s of r.stars) expect.soft(s.ratio, `${where}: estrella ${s.part} ${s.color} sobre ${s.bg}`).toBeGreaterThanOrEqual(3)
  sink.push({ where, checked: r.checked, approx: r.approx, doubtful, accent: r.accent, stars: r.stars })
  return r
}

for (const theme of ['light', 'dark']) {
  test(`${theme}: ficha, catálogo, Mi lista y login sin scroll horizontal y con contraste AA`, async ({ page, browser }, testInfo) => {
    await useTheme(page, theme)
    await seedUser(page, uniqueUser(testInfo, theme === 'dark' ? 'e2v_d' : 'e2v_l'))
    const seen = []

    await test.step('ficha (con entrada en Mi lista y estrellas)', async () => {
      await page.goto('/anime/1')
      await expectTheme(page, theme)
      await expect(page.getByRole('heading', { level: 1, name: 'Cowboy Bebop' })).toBeVisible()
      await expect(page.getByRole('region', { name: 'Mi lista' }).getByRole('group', { name: 'Puntuación' })).toBeVisible()
      await expectNoHorizontalScroll(page, 'ficha')
      const r = await audit(page, 'ficha', seen)
      expect(r.stars.length, 'ficha: estrellas medidas').toBeGreaterThan(0)
    })

    await test.step('ficha sin entrada (botones para agregar)', async () => {
      await page.goto('/anime/21')
      await expect(page.getByRole('heading', { level: 1, name: 'One Piece' })).toBeVisible()
      await expectNoHorizontalScroll(page, 'ficha sin entrada')
      await audit(page, 'ficha sin entrada', seen)
    })

    await test.step('catálogo: Explorar y búsqueda (etiquetas de emisión)', async () => {
      await page.goto('/')
      await expect(page.locator('.airing-badge').first()).toBeVisible()
      await expectNoHorizontalScroll(page, 'Explorar')
      await audit(page, 'Explorar', seen)
      await page.goto('/buscar?q=bebop')
      await expect(page.getByRole('link', { name: /Cowboy Bebop/ }).first()).toBeVisible()
      await expectNoHorizontalScroll(page, 'búsqueda')
      await audit(page, 'búsqueda', seen)
    })

    await test.step('Mi lista', async () => {
      await page.goto('/mi-lista?estado=visto')
      await expect(page.getByRole('link', { name: 'Cowboy Bebop' })).toBeVisible()
      await expectNoHorizontalScroll(page, 'Mi lista')
      const r = await audit(page, 'Mi lista', seen)
      expect(r.stars.length, 'Mi lista: estrellas medidas').toBeGreaterThan(0)
    })

    await test.step('login sin sesión', async () => {
      const anon = await browser.newContext({ viewport: page.viewportSize(), isMobile: testInfo.project.use.isMobile, hasTouch: testInfo.project.use.hasTouch, locale: 'es-ES' })
      const p = await anon.newPage()
      await useTheme(p, theme)
      await p.goto('/login')
      await expectTheme(p, theme)
      await expect(p.getByRole('button', { name: 'Entrar' })).toBeVisible()
      await expectNoHorizontalScroll(p, 'login')
      await audit(p, 'login', seen)
      await anon.close()
    })

    // Los botones con acento existen y pasan (ya dentro de la auditoría general).
    const accent = seen.flatMap((s) => s.accent.map((a) => `${s.where}: «${a.text}» ${a.fg}/${a.bg} = ${a.ratio}`))
    expect(accent.length, 'botones o enlaces con fondo de acento encontrados').toBeGreaterThan(0)
    await testInfo.attach(`contraste-${theme}.json`, { body: JSON.stringify(seen, null, 2), contentType: 'application/json' })
  })
}

// Contraste con el fondo real en píxeles (sirve cuando detrás hay una imagen, como el póster en oscuro):
// se anotan los textos visibles, se vuelven transparentes, se hace una captura y cada texto se mide contra
// los píxeles de la franja central de su caja (percentil 1, para no contar bordes antialiasados).
// Con { viewport: true } mide solo lo que se ve en pantalla en la posición de scroll actual (para fondos
// fijos, como el resplandor del póster), y descarta lo que queda debajo de una barra fija o sticky.
async function pixelAudit(page, { viewport = false } = {}) {
  const items = await page.evaluate((viewport) => {
    // Sin transiciones: si no, tras una medida anterior los colores se leen a medio volver (alfa parcial).
    const still = document.createElement('style')
    still.id = 'qa-still'
    still.textContent = '*, *::before, *::after { transition: none !important; animation: none !important; }'
    document.head.append(still)
    document.body.getBoundingClientRect()
    const out = []
    const nav = document.querySelector('.navbar')
    const navPos = nav ? getComputedStyle(nav).position : 'static'
    const navRect = nav && (navPos === 'sticky' || navPos === 'fixed') ? nav.getBoundingClientRect() : null
    const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
    for (const el of document.body.querySelectorAll('*')) {
      const text = [...el.childNodes]
        .filter((n) => n.nodeType === 3)
        .map((n) => n.textContent)
        .join('')
        .trim()
      if (!text || el.closest('[aria-hidden="true"], :disabled')) continue
      if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue
      const r = el.getBoundingClientRect()
      if (r.width <= 2 || r.height <= 2) continue
      if (viewport) {
        if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) continue
        if (navRect && !nav.contains(el) && overlaps(r, navRect)) continue
      }
      const s = getComputedStyle(el)
      const dx = viewport ? 0 : scrollX
      const dy = viewport ? 0 : scrollY
      out.push({ text: text.slice(0, 40), cls: String(el.className).slice(0, 40), color: s.color, size: parseFloat(s.fontSize), weight: Number(s.fontWeight), box: { x: r.x + dx, y: r.y + dy, w: r.width, h: r.height } })
    }
    const style = document.createElement('style')
    style.id = 'qa-hide-text'
    style.textContent = '*, *::before, *::after { color: transparent !important; text-shadow: none !important; transition: none !important; animation: none !important; caret-color: transparent !important; outline-color: transparent !important; text-decoration-color: transparent !important; } body svg { visibility: hidden !important; }'
    document.head.append(style)
    return { items: out, width: viewport ? innerWidth : document.documentElement.scrollWidth }
  }, viewport)
  await page.waitForTimeout(100)
  const shot = await page.screenshot({ fullPage: !viewport })
  await test.info().attach('auditoria-pixeles.png', { body: shot, contentType: 'image/png' })
  const result = await page.evaluate(
    async ({ b64, items, width }) => {
      document.getElementById('qa-hide-text')?.remove()
      document.getElementById('qa-still')?.remove()
      const img = new Image()
      img.src = `data:image/png;base64,${b64}`
      await img.decode()
      const c = document.createElement('canvas')
      c.width = img.width
      c.height = img.height
      const ctx = c.getContext('2d', { willReadFrequently: true })
      ctx.drawImage(img, 0, 0)
      const scale = img.width / width
      const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
      const toRgba = (css) => {
        probe.clearRect(0, 0, 1, 1)
        probe.fillStyle = css
        probe.fillRect(0, 0, 1, 1)
        const [r, g, b, a] = probe.getImageData(0, 0, 1, 1).data
        return { r, g, b, a: a / 255 }
      }
      const ch = (v) => {
        const x = v / 255
        return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
      }
      const L = ({ r, g, b }) => 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b)
      const hex = ({ r, g, b }) => '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')
      const failures = []
      let checked = 0
      for (const it of items) {
        const fg = toRgba(it.color)
        // Solo la franja central, donde van las letras: así no cuentan las esquinas redondeadas de una píldora.
        const inset = it.box.w > it.box.h ? it.box.h / 2 : 1
        const x0 = Math.floor((it.box.x + inset) * scale)
        const y0 = Math.floor((it.box.y + it.box.h * 0.25) * scale)
        const w = Math.max(1, Math.floor((it.box.w - 2 * inset) * scale))
        const h = Math.max(1, Math.floor(it.box.h * 0.5 * scale))
        if (x0 < 0 || y0 < 0 || x0 + w > c.width || y0 + h > c.height) continue
        const d = ctx.getImageData(x0, y0, w, h).data
        const ratios = []
        let worstPx = null
        for (let i = 0; i < d.length; i += 4) {
          const bg = { r: d[i], g: d[i + 1], b: d[i + 2] }
          const f = { r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a) }
          const [a, b] = [L(f), L(bg)].sort((p, q) => q - p)
          ratios.push([(a + 0.05) / (b + 0.05), bg])
        }
        ratios.sort((p, q) => p[0] - q[0])
        const [ratio, bg] = ratios[Math.floor(ratios.length * 0.01)]
        worstPx = bg
        const large = it.size >= 24 || (it.size >= 18.66 && it.weight >= 700)
        const need = large ? 3 : 4.5
        checked++
        if (ratio < need) failures.push({ text: it.text, cls: it.cls, fg: hex(fg), bg: hex(worstPx), ratio: Math.round(ratio * 100) / 100, need })
      }
      return { checked, failures }
    },
    { b64: shot.toString('base64'), items: items.items, width: items.width },
  )
  return result
}

// Recorre la página de arriba abajo midiendo lo que se ve en cada tramo (fondo fijo detrás).
async function pixelAuditScrolling(page) {
  const failures = new Map()
  let checked = 0
  const { total, step } = await page.evaluate(() => ({ total: document.documentElement.scrollHeight, step: Math.floor(innerHeight * 0.7) }))
  for (let y = 0; ; y += step) {
    await page.evaluate((top) => window.scrollTo(0, top), y)
    await page.waitForTimeout(150)
    const r = await pixelAudit(page, { viewport: true })
    checked += r.checked
    for (const f of r.failures) {
      const key = `${f.cls}|${f.text}`
      if (!failures.has(key) || failures.get(key).ratio > f.ratio) failures.set(key, { ...f, scrollY: y })
    }
    if (y + step >= total) break
  }
  await page.evaluate(() => window.scrollTo(0, 0))
  return { checked, failures: [...failures.values()] }
}

test.describe('fondo de póster en la ficha', () => {
  // La ficha de Cowboy Bebop con una portada del mismo origen (el catálogo `fixture` no trae imágenes).
  async function withPoster(page, body = PNG) {
    await page.route(`**${POSTER}`, (route) => route.fulfill({ status: 200, contentType: 'image/png', body }))
    await page.route('**/api/anime/1', async (route) => {
      const res = await route.fetch()
      const body = await res.json()
      body.anime.imageUrl = new URL(POSTER, page.url() || 'http://localhost').href
      await route.fulfill({ response: res, json: body })
    })
  }

  // Elementos que pintan el póster (img, fondo o pseudo-elemento) y no son la portada con alt.
  const posterLayers = (path) =>
    [...document.querySelectorAll('body *')].flatMap((el) => {
      const out = []
      const s = getComputedStyle(el)
      const blurred = (node) => {
        for (let n = node; n && n.nodeType === 1; n = n.parentElement) if (/blur\(/.test(getComputedStyle(n).filter)) return true
        return false
      }
      const shown = el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && el.getBoundingClientRect().width > 0
      if (el.tagName === 'IMG' && (el.currentSrc || el.src).includes(path)) {
        out.push({ kind: 'img', alt: el.getAttribute('alt'), hidden: !!el.closest('[aria-hidden="true"]'), blurred: blurred(el), shown, rect: el.getBoundingClientRect().toJSON() })
      }
      if (s.backgroundImage.includes(path)) {
        out.push({ kind: 'background', hidden: !!el.closest('[aria-hidden="true"]'), blurred: blurred(el), shown })
      }
      for (const pseudo of ['::before', '::after']) {
        const ps = getComputedStyle(el, pseudo)
        if (ps.backgroundImage.includes(path) && ps.display !== 'none') {
          out.push({ kind: `background${pseudo}`, hidden: true, blurred: /blur\(/.test(ps.filter) || blurred(el), shown: shown && ps.opacity !== '0' && ps.visibility !== 'hidden' })
        }
      }
      return out
    })

  test('oscuro: póster desenfocado detrás de la ficha, con aria-hidden; claro: no aparece', async ({ page }, testInfo) => {
    await seedUser(page, uniqueUser(testInfo, 'e2p'))
    await page.goto('/login') // fija el origen para la URL del póster
    await withPoster(page)

    await test.step('oscuro', async () => {
      await page.evaluate((key) => localStorage.setItem(key, 'dark'), THEME_KEY)
      await page.goto('/anime/1')
      await expectTheme(page, 'dark')
      await expect(page.getByRole('heading', { level: 1, name: 'Cowboy Bebop' })).toBeVisible()
      // La portada de verdad sigue con su texto alternativo.
      await expect(page.getByRole('img', { name: /Cowboy Bebop/ })).toBeVisible()
      await page.waitForFunction((p) => [...document.images].some((i) => i.src.includes(p) && i.complete), POSTER)
      const layers = await page.evaluate(posterLayers, POSTER)
      const decorative = layers.filter((l) => l.blurred || l.hidden || l.alt === '')
      expect(decorative.filter((l) => l.shown), `capas: ${JSON.stringify(layers)}`).not.toHaveLength(0)
      for (const l of decorative) expect(l.hidden, `capa decorativa sin aria-hidden: ${JSON.stringify(l)}`).toBe(true)
      expect(decorative.some((l) => l.shown && l.blurred), 'el póster va desenfocado').toBe(true)
      // El lector de pantalla solo encuentra una imagen de la portada.
      await expect(page.getByRole('img', { name: /Cowboy Bebop/ })).toHaveCount(1)
      await expectNoHorizontalScroll(page, 'ficha con póster (oscuro)')
    })

    await test.step('oscuro: el texto de la ficha llega a AA sobre el fondo real con un póster claro (píxeles)', async () => {
      await settle(page)
      const px = await pixelAudit(page)
      expect(px.checked, 'textos medidos en píxeles').toBeGreaterThan(5)
      expect.soft(splitKnown('ficha con póster', px.failures), 'textos por debajo de AA sobre el póster').toEqual([])
    })

    await test.step('claro', async () => {
      await page.evaluate((key) => localStorage.setItem(key, 'light'), THEME_KEY)
      await page.goto('/anime/1')
      await expectTheme(page, 'light')
      await expect(page.getByRole('img', { name: /Cowboy Bebop/ })).toBeVisible()
      const layers = await page.evaluate(posterLayers, POSTER)
      const decorative = layers.filter((l) => l.blurred || l.hidden || l.alt === '')
      expect(decorative.filter((l) => l.shown), `en claro no debe verse el póster: ${JSON.stringify(layers)}`).toEqual([])
      await expectNoHorizontalScroll(page, 'ficha con póster (claro)')
    })
  })

  for (const [name, body] of Object.entries(POSTERS)) {
    test(`oscuro con póster ${name}: todo el texto de la ficha llega a AA sobre el fondo real (píxeles)`, async ({ page }, testInfo) => {
      await seedUser(page, uniqueUser(testInfo, `e2x${name[0]}`))
      await page.goto('/login')
      await withPoster(page, body)
      await page.evaluate((key) => localStorage.setItem(key, 'dark'), THEME_KEY)
      await page.goto('/anime/1')
      await expectTheme(page, 'dark')
      await expect(page.getByRole('heading', { level: 1, name: 'Cowboy Bebop' })).toBeVisible()
      await page.waitForFunction((p) => [...document.images].every((i) => !i.src.includes(p) || i.complete), POSTER)
      await settle(page)
      const px = await pixelAudit(page)
      expect(px.checked, 'textos medidos en píxeles').toBeGreaterThan(5)
      expect.soft(splitKnown(`ficha con póster ${name}`, px.failures), `textos por debajo de AA con póster ${name}`).toEqual([])
      // El resplandor es fijo: también al hacer scroll, tramo a tramo.
      const scrolled = await pixelAuditScrolling(page)
      expect(scrolled.checked).toBeGreaterThan(5)
      expect.soft(splitKnown(`ficha con póster ${name} (scroll)`, scrolled.failures), `con scroll, póster ${name}`).toEqual([])
      await expectNoHorizontalScroll(page, `ficha con póster ${name}`)

      // Menú compacto abierto sobre el resplandor (solo donde existe: a 375 px).
      const menu = page.getByRole('button', { name: /^menú$/i })
      if (await menu.isVisible().catch(() => false)) {
        await page.evaluate(() => window.scrollTo(0, 0))
        if ((await menu.getAttribute('aria-expanded')) !== 'true') await menu.click()
        await expect(menu).toHaveAttribute('aria-expanded', 'true')
        await expect(page.getByRole('button', { name: 'Cerrar sesión' })).toBeVisible()
        const open = await pixelAudit(page)
        expect(splitKnown(`menú abierto, póster ${name}`, open.failures), `menú abierto con póster ${name}`).toEqual([])
      }
    })
  }

  test('R9-Q2 (regresión): «Quitar nota» llega a 4,5:1 en oscuro sobre un póster claro', async ({ page }, testInfo) => {
    await seedUser(page, uniqueUser(testInfo, 'e2q2'))
    await page.goto('/login')
    await withPoster(page)
    await page.evaluate((key) => localStorage.setItem(key, 'dark'), THEME_KEY)
    await page.goto('/anime/1')
    await expect(page.getByRole('button', { name: 'Quitar nota' })).toBeVisible()
    await settle(page)
    const px = await pixelAudit(page)
    expect(px.failures.filter((f) => /star-rating-clear/.test(f.cls))).toEqual([])
  })
})

test('R9-Q1 (regresión): «Sin imagen» de la ficha llega a 4,5:1 en claro', async ({ page }, testInfo) => {
  await useTheme(page, 'light')
  await seedUser(page, uniqueUser(testInfo, 'e2q1'))
  await page.goto('/anime/1')
  await expect(page.locator('.anime-detail-cover .cover-placeholder')).toBeVisible()
  await settle(page)
  const r = await page.evaluate(auditContrast)
  expect(r.failures.filter((f) => /cover-placeholder/.test(f.cls))).toEqual([])
})

test('fuentes autoalojadas: Bricolage Grotesque y Onest del mismo origen; ninguna petición a otro dominio', async ({ page }, testInfo) => {
  const requests = []
  page.on('request', (r) => requests.push({ url: r.url(), type: r.resourceType() }))
  await seedUser(page, uniqueUser(testInfo, 'e2t'))
  let origin

  for (const theme of ['light', 'dark']) {
    await page.goto('/login')
    origin ??= new URL(page.url()).origin
    await page.evaluate(([key, value]) => localStorage.setItem(key, value), [THEME_KEY, theme])
    for (const path of ['/', '/anime/1', '/mi-lista?estado=visto']) {
      await page.goto(path)
      await expectTheme(page, theme)
      await settle(page)
    }
  }

  await test.step('las dos familias se cargaron y se usan', async () => {
    const fonts = await page.evaluate(async () => {
      await document.fonts.ready
      const loaded = [...document.fonts].filter((f) => f.status === 'loaded').map((f) => `${f.family.replaceAll('"', '')} ${f.weight}`)
      return {
        loaded,
        body: getComputedStyle(document.body).fontFamily,
        h1: getComputedStyle(document.querySelector('h1')).fontFamily,
        preload: [...document.querySelectorAll('link[rel="preload"][as="font"]')].map((l) => ({ href: l.href, crossorigin: l.getAttribute('crossorigin') })),
      }
    })
    expect(fonts.body).toMatch(/Onest/)
    expect(fonts.h1).toMatch(/Bricolage Grotesque/)
    expect(fonts.loaded.some((f) => f.startsWith('Onest'))).toBe(true)
    expect(fonts.loaded.some((f) => f.startsWith('Bricolage Grotesque'))).toBe(true)
    expect(fonts.preload.length, 'preload de las fuentes más usadas').toBeGreaterThanOrEqual(2)
    for (const p of fonts.preload) {
      expect(new URL(p.href).origin).toBe(origin)
      expect(p.href).toMatch(/\.woff2$/)
      expect(p.crossorigin, 'un preload de fuente sin crossorigin se descarga dos veces').not.toBeNull()
    }
  })

  await test.step('todas las peticiones salen del mismo origen; las fuentes son woff2 de /fonts/', async () => {
    const foreign = requests.filter((r) => !r.url.startsWith('data:') && !r.url.startsWith('blob:') && new URL(r.url).origin !== origin)
    expect(foreign, 'peticiones a otros dominios').toEqual([])
    const fontRequests = requests.filter((r) => r.type === 'font')
    expect(fontRequests.length).toBeGreaterThan(0)
    for (const f of fontRequests) expect(new URL(f.url).pathname, f.url).toMatch(/^\/fonts\/.+\.woff2$/)
    const html = await (await page.context().request.get('/')).text()
    expect(html).not.toMatch(/fonts\.googleapis\.com|fonts\.gstatic\.com|use\.typekit|fonts\.bunny/)
  })

  await test.step('la licencia OFL se publica junto a las fuentes', async () => {
    const res = await page.context().request.get('/fonts/LICENSE-OFL.txt')
    expect(res.status()).toBe(200)
    expect(await res.text()).toMatch(/SIL OPEN FONT LICENSE/i)
  })
})

test.describe('esqueletos de carga en el navegador', () => {
  // Retiene la respuesta de la ficha hasta que la prueba la suelte, para ver el esqueleto.
  async function holdDetail(page) {
    const held = []
    await page.route('**/api/anime/1', (route) => {
      held.push(route)
    })
    return async () => {
      await page.unroute('**/api/anime/1')
      // Una petición ya cancelada (React repite la carga en desarrollo) no se puede continuar.
      for (const r of held.splice(0)) await r.continue().catch(() => {})
    }
  }
  const skeleton = (page) => page.locator('[role="status"]').filter({ hasText: /^Cargando ficha/ })
  const running = (loc) => loc.evaluate((el) => el.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length)

  test('el brillo se anima sin reduced-motion y se queda quieto con reduced-motion', async ({ page }, testInfo) => {
    await seedUser(page, uniqueUser(testInfo, 'e2s'))
    for (const motion of ['no-preference', 'reduce']) {
      await page.emulateMedia({ reducedMotion: motion })
      const release = await holdDetail(page)
      await page.goto('/anime/1')
      await expect(skeleton(page)).toHaveCount(1)
      await expect(page.locator('.spinner')).toHaveCount(0)
      const n = await running(skeleton(page))
      if (motion === 'reduce') expect(n, 'animaciones con reduced-motion').toBe(0)
      else expect(n, 'animaciones sin reduced-motion').toBeGreaterThan(0)
      await release()
      await expect(page.getByRole('heading', { level: 1, name: 'Cowboy Bebop' })).toBeVisible()
      await expect(skeleton(page)).toHaveCount(0)
    }
  })

  test('sin saltos al cargar: CLS < 0,1 en la ficha, la búsqueda y Mi lista', async ({ page }, testInfo) => {
    await seedUser(page, uniqueUser(testInfo, 'e2c'))
    await page.addInitScript(() => {
      window.__cls = 0
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) if (!e.hadRecentInput) window.__cls += e.value
      }).observe({ type: 'layout-shift', buffered: true })
    })
    const pages = [
      ['ficha', '/anime/1', '**/api/anime/1', () => page.getByRole('heading', { level: 1, name: 'Cowboy Bebop' })],
      ['búsqueda', '/buscar?q=bebop', '**/api/anime/search?**', () => page.getByRole('link', { name: /Cowboy Bebop/ }).first()],
      ['Mi lista', '/mi-lista?estado=visto', '**/api/me/list?**', () => page.getByRole('link', { name: 'Cowboy Bebop' })],
    ]
    for (const [where, url, pattern, ready] of pages) {
      const held = []
      await page.route(pattern, (route) => held.push(route))
      await page.goto(url)
      await expect(page.locator('[role="status"]').filter({ hasText: /^Cargando/ }).first()).toBeAttached()
      await page.waitForTimeout(300)
      await page.unroute(pattern)
      for (const r of held.splice(0)) await r.continue().catch(() => {})
      await expect(ready()).toBeVisible()
      await page.waitForTimeout(500)
      const cls = await page.evaluate(() => window.__cls)
      expect.soft(cls, `${where}: CLS al pasar del esqueleto al contenido`).toBeLessThan(0.1)
    }
  })
})

test('oscuro con prefers-reduced-transparency: bloques opacos y sin desenfoque de fondo', async ({ page }, testInfo) => {
  await seedUser(page, uniqueUser(testInfo, 'e2r'))
  await useTheme(page, 'dark')
  const cdp = await page.context().newCDPSession(page)
  const blocks = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('.block, .list-controls, .my-list-item, .anime-detail > section, .anime-detail-main')].map((el) => {
        const s = getComputedStyle(el)
        return { cls: String(el.className).slice(0, 30) || el.tagName.toLowerCase(), bg: s.backgroundColor, backdrop: s.backdropFilter, ficha: el.matches('.anime-detail > *') }
      }),
    )
  // Alfa de un color calculado: rgba(r, g, b, a) o la sintaxis con barra (color(srgb … / a), oklch(… / a)…).
  const alpha = (css) => {
    const m = /rgba\([^)]*,\s*([\d.]+)\)$/.exec(css) ?? /\/\s*([\d.]+%?)\s*\)$/.exec(css)
    if (!m) return 1
    return m[1].endsWith('%') ? parseFloat(m[1]) / 100 : Number(m[1])
  }

  await page.goto('/anime/1')
  await expect(page.getByRole('heading', { level: 1, name: 'Cowboy Bebop' })).toBeVisible()
  const normal = await blocks()
  expect(normal.length).toBeGreaterThan(0)
  expect(normal.some((b) => b.backdrop !== 'none'), `cristal en oscuro: ${JSON.stringify(normal)}`).toBe(true)

  await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-transparency', value: 'reduce' }] })
  expect(await page.evaluate(() => matchMedia('(prefers-reduced-transparency: reduce)').matches)).toBe(true)
  for (const path of ['/anime/1', '/mi-lista?estado=visto']) {
    await page.goto(path)
    await settle(page)
    const reduced = await blocks()
    expect(reduced.length, path).toBeGreaterThan(0)
    for (const b of reduced) {
      expect(b.backdrop, `${path} ${b.cls}: sin desenfoque`).toBe('none')
      expect(alpha(b.bg), `${path} ${b.cls}: fondo opaco (${b.bg})`).toBe(1)
    }
  }
})

test('R9-L3 (regresión): con prefers-reduced-transparency, los bloques de la ficha en oscuro son opacos', async ({ page }, testInfo) => {
  await seedUser(page, uniqueUser(testInfo, 'e2l3'))
  await useTheme(page, 'dark')
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-transparency', value: 'reduce' }] })
  await page.goto('/anime/1')
  await expect(page.getByRole('heading', { level: 1, name: 'Cowboy Bebop' })).toBeVisible()
  const translucent = await page.evaluate(() =>
    [...document.querySelectorAll('.anime-detail > *')]
      .filter((el) => el.checkVisibility() && !el.matches('.anime-backdrop, .anime-detail-cover'))
      .map((el) => ({ cls: String(el.className) || el.tagName.toLowerCase(), bg: getComputedStyle(el).backgroundColor }))
      .filter((b) => /\/\s*0?\.\d+\s*\)$|rgba\([^)]*,\s*0?\.\d+\)$/.test(b.bg)),
  )
  expect(translucent).toEqual([])
})

test('R9-L4 (regresión): en oscuro, el bloque «Mi lista» de la ficha conserva el tinte del acento y su base opaca', async ({ page }, testInfo) => {
  await seedUser(page, uniqueUser(testInfo, 'e2l4'))
  await useTheme(page, 'dark')
  await page.goto('/anime/1')
  await expect(page.getByRole('heading', { level: 1, name: 'Cowboy Bebop' })).toBeVisible()
  const s = await page.getByRole('region', { name: 'Mi lista' }).evaluate((el) => {
    const c = getComputedStyle(el)
    return { image: c.backgroundImage, color: c.backgroundColor }
  })
  // C-8: «cristal con tinte del acento» (#ff4d5e = rgb(255, 77, 94)).
  expect(s.image).toMatch(/gradient\(.*255, 77, 94/)
  // R9-Q2: base opaca debajo del tinte.
  expect(s.color).not.toMatch(/\/\s*0?\.\d+\s*\)$|rgba\([^)]*,\s*0?\.\d+\)$/)
})

test('R9-L5 (regresión): los datos de la ficha tienen un encabezado real «Datos» / «Details» en el bloque MyAnimeList', async ({ page }, testInfo) => {
  await seedUser(page, uniqueUser(testInfo, 'e2l5'))
  for (const [locale, name] of [
    ['es', 'Datos'],
    ['en', 'Details'],
  ]) {
    await page.evaluate((l) => localStorage.setItem('animestack_lang', l), locale).catch(() => {})
    await page.goto('/anime/1')
    await page.evaluate((l) => localStorage.setItem('animestack_lang', l), locale)
    await page.reload()
    const block = page.locator('.anime-mal')
    const heading = block.getByRole('heading', { name, exact: true })
    await expect(heading).toBeVisible()
    // El encabezado va antes de la lista de datos y la lista ya no lleva aria-label.
    const facts = block.locator('dl.facts')
    await expect(facts).toBeVisible()
    await expect(facts).not.toHaveAttribute('aria-label', /.+/)
    const before = await heading.evaluate((h, dl) => Boolean(h.compareDocumentPosition(dl) & Node.DOCUMENT_POSITION_FOLLOWING), await facts.elementHandle())
    expect(before, 'el encabezado va antes de los datos').toBe(true)
  }
})
