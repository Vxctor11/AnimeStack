// QA-31: IP del visitante firmada por el proxy (contrato C-14; BACK-26).
// El Worker manda x-animestack-client-ip + x-animestack-proxy-secret; el back toma esa IP para los
// cupos solo si el secreto coincide y la IP es válida. Si no, usa req.ip. Las dos cabeceras no
// llegan nunca a los handlers.
// Cupo usado: POST /api/auth/login (authLimiter, 20 cada 15 min por IP). Las credenciales son
// falsas: no hace falta ningún usuario.
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest'
import express from 'express'
import request from 'supertest'
import { config } from '../src/config.js'
import { clientIp, secretMatches, CLIENT_IP_HEADER, PROXY_SECRET_HEADER } from '../src/middleware/clientIp.js'
import { es } from '../src/i18n/es.js'

const { app } = await import('../src/app.js')

const SECRET = 'secreto-de-prueba-de-32-caracteres!!'
const LIMIT = 20 // authLimiter

const savedSecret = config.proxySecret
beforeEach(() => {
  config.proxySecret = SECRET
  app.set('enableRateLimits', true)
})
afterEach(() => {
  config.proxySecret = savedSecret
  app.set('enableRateLimits', false)
})
beforeAll(() => {
  app.set('enableRateLimits', false)
})
afterAll(() => {
  config.proxySecret = savedSecret
  app.set('enableRateLimits', false)
})

// Una petición de login falsa (cuenta en authLimiter). `headers` son las cabeceras del Worker.
const login = (headers = {}) => {
  const req = request(app).post('/api/auth/login')
  for (const [k, v] of Object.entries(headers)) req.set(k, v)
  return req.send({ login: 'nadie', password: 'contraseña123' })
}
const signed = (ip, secret = SECRET) => ({ [CLIENT_IP_HEADER]: ip, [PROXY_SECRET_HEADER]: secret })

// Gasta `n` peticiones con las cabeceras dadas y devuelve los estados.
async function spend(n, headers) {
  const statuses = []
  for (let i = 0; i < n; i++) statuses.push((await login(headers)).status)
  return statuses
}

describe('con el secreto correcto y una IP válida, el cupo cuenta por esa IP', () => {
  it('IPv4 firmada: 20 peticiones → 401, la 21.ª → 429 con el mensaje en español', async () => {
    const statuses = await spend(LIMIT, signed('198.51.100.7'))
    expect(statuses.every((s) => s === 401)).toBe(true)
    const blocked = await login(signed('198.51.100.7'))
    expect(blocked.status).toBe(429)
    expect(blocked.body.error).toBe(es['limit.attempts'])
  })

  it('IPv6 firmada también cuenta (y se normaliza)', async () => {
    expect((await spend(LIMIT, signed('2001:db8::abcd'))).every((s) => s === 401)).toBe(true)
    expect((await login(signed('2001:db8::abcd'))).status).toBe(429)
  })

  it('dos IPs firmadas distintas no comparten cupo', async () => {
    await spend(LIMIT, signed('198.51.100.1'))
    expect((await login(signed('198.51.100.1'))).status).toBe(429)
    expect((await login(signed('198.51.100.2'))).status).toBe(401)
  })

  it('una IP con espacios alrededor se acepta (se recorta)', async () => {
    await spend(LIMIT, signed('  198.51.100.9 '))
    expect((await login(signed('198.51.100.9'))).status).toBe(429)
  })

  it('la IP firmada cuenta, no la del socket: 20 IPs firmadas distintas desde el mismo socket no se bloquean', async () => {
    for (let i = 1; i <= LIMIT + 5; i++) {
      expect((await login(signed(`203.0.113.${i}`))).status).toBe(401)
    }
  })
})

describe('sin secreto válido se usa req.ip (como antes)', () => {
  // req.ip del socket de supertest: lo que cuenta cuando no hay cabecera de confianza.
  it('secreto incorrecto + IP falsa: el cupo se gasta igual, cambiar la IP no escapa', async () => {
    const statuses = []
    for (let i = 0; i < LIMIT; i++) statuses.push((await login(signed(`10.0.0.${i + 1}`, 'mal-secreto'))).status)
    expect(statuses.every((s) => s === 401)).toBe(true)
    const blocked = await login(signed('10.99.99.99', 'mal-secreto'))
    expect(blocked.status).toBe(429)
  })

  it('secreto vacío', async () => {
    await spend(LIMIT, signed('10.1.1.1', ''))
    expect((await login(signed('10.2.2.2', ''))).status).toBe(429)
  })

  it('sin cabecera de secreto', async () => {
    await spend(LIMIT, { [CLIENT_IP_HEADER]: '10.3.3.3' })
    expect((await login({ [CLIENT_IP_HEADER]: '10.4.4.4' })).status).toBe(429)
  })

  it('secreto correcto pero IP inválida: se usa req.ip', async () => {
    for (const bad of ['no-es-ip', '999.1.1.1', '1.2.3', '', 'a'.repeat(200), '1.2.3.4:80', 'fe80::1%eth0x']) {
      await spend(1, signed(bad))
    }
    // Las IP inválidas cuentan todas como la IP del socket: el cupo se agota igual.
    await spend(LIMIT - 7, signed('no-valida'))
    expect((await login(signed('tampoco-valida'))).status).toBe(429)
  })

  it('sin PROXY_SECRET en la config, las cabeceras se ignoran aunque lleguen', async () => {
    config.proxySecret = ''
    await spend(LIMIT, signed('198.51.100.50'))
    expect((await login(signed('198.51.100.51'))).status).toBe(429)
  })
})

describe('las cabeceras de C-14 nunca llegan a los handlers', () => {
  it('express: req.headers no trae ninguna de las dos, con secreto correcto o sin él', async () => {
    const mini = express()
    mini.use(clientIp)
    mini.get('/', (req, res) => res.json({ headers: req.headers, clientIp: req.clientIp, ip: req.ip }))
    const ok = await request(mini).get('/').set(signed('198.51.100.60')).expect(200)
    expect(ok.body.headers[CLIENT_IP_HEADER]).toBeUndefined()
    expect(ok.body.headers[PROXY_SECRET_HEADER]).toBeUndefined()
    expect(ok.body.clientIp).toBe('198.51.100.60')

    const bad = await request(mini).get('/').set(signed('198.51.100.61', 'x')).expect(200)
    expect(bad.body.headers[CLIENT_IP_HEADER]).toBeUndefined()
    expect(bad.body.headers[PROXY_SECRET_HEADER]).toBeUndefined()
    expect(bad.body.clientIp).toBe(bad.body.ip)
  })

  it('clientIp con secreto correcto fija req.clientIp; con uno incorrecto, req.clientIp es req.ip', async () => {
    const mini = express()
    mini.use(clientIp)
    mini.get('/', (req, res) => res.json({ clientIp: req.clientIp, ip: req.ip }))
    const good = await request(mini).get('/').set(signed('2001:db8::1')).expect(200)
    expect(good.body.clientIp).toBe('2001:db8::1')
    const wrong = await request(mini).get('/').set(signed('2001:db8::2', 'no')).expect(200)
    expect(wrong.body.clientIp).toBe(wrong.body.ip)
  })
})

describe('secretMatches', () => {
  it('coincide solo con el mismo texto', () => {
    expect(secretMatches(SECRET, SECRET)).toBe(true)
    expect(secretMatches(SECRET + 'x', SECRET)).toBe(false)
    expect(secretMatches(SECRET.slice(1), SECRET)).toBe(false)
  })

  it('no lanza con longitudes distintas', () => {
    expect(() => secretMatches('a', 'abcdefghijklmnopqrstuvwxyz')).not.toThrow()
    expect(secretMatches('a', 'abcdefghijklmnopqrstuvwxyz')).toBe(false)
  })

  it('undefined, null, arrays y números → false, sin lanzar', () => {
    expect(secretMatches(undefined, SECRET)).toBe(false)
    expect(secretMatches(null, SECRET)).toBe(false)
    expect(secretMatches([SECRET], SECRET)).toBe(false)
    expect(secretMatches(SECRET, undefined)).toBe(false)
    expect(() => secretMatches(42, SECRET)).not.toThrow()
    expect(secretMatches(42, SECRET)).toBe(false)
  })

  it('sin secreto esperado (vacío o ausente), nunca coincide', () => {
    expect(secretMatches('', '')).toBe(false)
    expect(secretMatches(undefined, '')).toBe(false)
    expect(secretMatches('', undefined)).toBe(false)
  })
})
