// QA-29: avisos de amistad por correo y preferencias de la cuenta (contrato C-12; BACK-24 + FRONT-24).
// Dos usuarios (contextos distintos): solicitud → línea `friend-request` en el log del back → aceptar →
// línea `friend-accepted`. Con los avisos apagados no sale nada. El idioma elegido se guarda en la cuenta,
// y el visitante puede cambiarlo sin pedir nada de /api/me/*.
// Los correos salen por el transporte `log` (e2e/.logs/back.log, ver support/back-with-log.js).
import { readFileSync, statSync } from 'node:fs'
import { test, expect } from '@playwright/test'
import { BACK_LOG } from '../support/paths.js'
import { FRONT_PORT } from '../ports.js'

const PASSWORD = 'contraseña123'
const BASE = `http://localhost:${FRONT_PORT}`

function uniqueUser(testInfo, prefix) {
  const suffix = `${Date.now().toString(36)}${testInfo.project.name.length}${testInfo.repeatEachIndex}`
  return `${prefix}_${suffix}`.slice(0, 30)
}

const logSize = () => statSync(BACK_LOG).size
// Líneas del log escritas desde `offset` (bytes) que empiezan igual que `prefix`.
function linesSince(offset, prefix) {
  const text = readFileSync(BACK_LOG).subarray(offset).toString('utf8')
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.startsWith(prefix))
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

// En móvil el selector y el interruptor pueden estar dentro del menú.
async function openNavIfCollapsed(page) {
  const toggle = page.locator('button.nav-toggle')
  if (await toggle.isVisible()) await toggle.click()
}

async function expectNoHorizontalScroll(page, where) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow, `scroll horizontal en ${where}`).toBeLessThanOrEqual(0)
}

// Envía una solicitud desde /amigos buscando por nombre de usuario.
async function sendFriendRequest(page, target) {
  await page.goto('/amigos')
  await page.getByLabel('Nombre de usuario').first().fill(target)
  await page.getByRole('button', { name: 'Agregar amigo' }).click()
  // Dos insignias a la vez: la de la búsqueda y la de «Solicitudes enviadas».
  await expect(page.getByText('Solicitud enviada', { exact: true }).first()).toBeVisible()
}

async function acceptIncoming(page) {
  await page.goto('/amigos')
  const accept = page.getByRole('button', { name: 'Aceptar' })
  await expect(accept).toBeVisible()
  await accept.click()
  await expect(accept).toHaveCount(0)
}

test('solicitud → correo al destinatario (log) → aceptar → correo a quien la envió (log)', async ({ browser }, testInfo) => {
  const ana = uniqueUser(testInfo, 'fma')
  const beto = uniqueUser(testInfo, 'fmb')
  const anaCtx = await browser.newContext()
  const betoCtx = await browser.newContext()
  const anaPage = await anaCtx.newPage()
  const betoPage = await betoCtx.newPage()
  await register(anaPage, ana)
  await register(betoPage, beto)

  const offset = logSize()
  await sendFriendRequest(anaPage, beto)
  await expect
    .poll(() => linesSince(offset, `[mail:log] friend-request ${beto}@example.com ${BASE}/amigos`).length)
    .toBe(1)

  const acceptOffset = logSize()
  await acceptIncoming(betoPage)
  await expect
    .poll(() => linesSince(acceptOffset, `[mail:log] friend-accepted ${ana}@example.com ${BASE}/u/${beto}`).length)
    .toBe(1)
  // El aviso de solicitud no se repite por la aceptación.
  expect(linesSince(acceptOffset, `[mail:log] friend-request`)).toEqual([])

  await anaCtx.close()
  await betoCtx.close()
})

test('con los avisos apagados no sale ningún correo; el interruptor se guarda al recargar', async ({ browser }, testInfo) => {
  const ana = uniqueUser(testInfo, 'fmo')
  const beto = uniqueUser(testInfo, 'fmq')
  const carla = uniqueUser(testInfo, 'fmc')
  const anaCtx = await browser.newContext()
  const betoCtx = await browser.newContext()
  const carlaCtx = await browser.newContext()
  const anaPage = await anaCtx.newPage()
  const betoPage = await betoCtx.newPage()
  const carlaPage = await carlaCtx.newPage()
  await register(anaPage, ana)
  await register(betoPage, beto)
  await register(carlaPage, carla)

  // Beto apaga los avisos desde su perfil.
  await betoPage.goto(`/u/${beto}`)
  await openNavIfCollapsed(betoPage)
  await betoPage.getByRole('button', { name: 'Editar perfil' }).click()
  const box = betoPage.getByRole('checkbox', { name: /avisarme por correo/i })
  await expect(box).toBeChecked()
  await expectNoHorizontalScroll(betoPage, 'ajustes del perfil')
  await box.click()
  await expect(betoPage.getByRole('status')).toHaveText('Guardado')

  // Tras recargar sigue apagado: se guardó en la cuenta.
  await betoPage.reload()
  await betoPage.getByRole('button', { name: 'Editar perfil' }).click()
  await expect(betoPage.getByRole('checkbox', { name: /avisarme por correo/i })).not.toBeChecked()

  // Ana le envía una solicitud a Beto: no sale correo para Beto.
  const offset = logSize()
  await sendFriendRequest(anaPage, beto)
  // Señal de que el back ya procesó los avisos en segundo plano: una solicitud a Carla, que sí avisa.
  await sendFriendRequest(anaPage, carla)
  await expect
    .poll(() => linesSince(offset, `[mail:log] friend-request ${carla}@example.com`).length)
    .toBe(1)
  expect(linesSince(offset, `[mail:log] friend-request ${beto}@example.com`)).toEqual([])

  await anaCtx.close()
  await betoCtx.close()
  await carlaCtx.close()
})

test('el idioma elegido con sesión se guarda en la cuenta (PATCH) y dura en la API', async ({ browser }, testInfo) => {
  const beto = uniqueUser(testInfo, 'fml')
  const ctx = await browser.newContext()
  const page = await ctx.newPage()
  await register(page, beto)

  await openNavIfCollapsed(page)
  const group = page.getByRole('group', { name: 'Idioma' }).first()
  const saved = page.waitForResponse((r) => r.url().endsWith('/api/me/account/preferences') && r.request().method() === 'PATCH')
  await group.getByRole('button', { name: 'English' }).click()
  expect((await saved).status()).toBe(200)

  await expect
    .poll(async () => (await (await ctx.request.get('/api/auth/me')).json()).user.lang)
    .toBe('en')
  await ctx.close()
})

test('visitante: cambiar de idioma no pide nada de /api/me/*', async ({ browser }) => {
  const ctx = await browser.newContext()
  const page = await ctx.newPage()
  const me = []
  page.on('request', (r) => {
    if (new URL(r.url()).pathname.startsWith('/api/me/')) me.push(`${r.method()} ${new URL(r.url()).pathname}`)
  })
  await page.goto('/')
  await openNavIfCollapsed(page)
  const group = page.getByRole('group', { name: 'Idioma' }).first()
  await group.getByRole('button', { name: 'English' }).click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  expect(me, 'peticiones a /api/me/* siendo visitante').toEqual([])
  await ctx.close()
})
