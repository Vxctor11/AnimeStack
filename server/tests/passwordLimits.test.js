// QA-25: límites de recuperar la contraseña (contrato C-9; BACK-21).
// forgot-password: 3 por email y 10 por IP cada 15 min; reset-password: 10 por IP → 429 con limit.reset.
// Los contadores viven en memoria y todas las peticiones salen de la misma IP: los casos de este
// archivo van EN ORDEN y cada uno cuenta con lo que gastó el anterior (vitest aísla cada archivo).
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { setMailer } from '../src/services/mailer.js';
import { whenIdle } from '../src/services/passwordReset.js';
import { es } from '../src/i18n/es.js';
import { en } from '../src/i18n/en.js';
import { useTestDb } from './helpers/testDb.js';
import { newUser } from './helpers/users.js';

useTestDb();

let sent;
beforeEach(() => {
  sent = [];
  setMailer(async (m) => sent.push(m));
});
afterEach(async () => {
  await whenIdle();
  setMailer();
});
// Con llaves: beforeAll toma una función devuelta como limpieza, y app.set() devuelve la app.
beforeAll(() => {
  app.set('enableRateLimits', true);
});
afterAll(() => {
  app.set('enableRateLimits', false);
});

const forgot = (email, lang) => {
  const req = request(app).post('/api/auth/forgot-password');
  if (lang) req.set('Accept-Language', lang);
  return req.send({ email });
};

describe('límites de forgot-password y reset-password (C-9)', () => {
  it('por email: 3 en 15 min; la 4.ª → 429 traducido y sin correo (cuenta que existe)', async () => {
    app.set('enableRateLimits', false);
    await newUser(app, 'otaku'); // el registro no debe gastar cupo
    app.set('enableRateLimits', true);

    const statuses = [];
    for (const email of ['otaku@example.com', 'OTAKU@example.com', ' otaku@EXAMPLE.com']) statuses.push((await forgot(email)).status);
    expect(statuses).toEqual([204, 204, 204]);

    const blocked = await forgot('otaku@example.com');
    await whenIdle();
    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toBe(es['limit.reset']);
    expect(sent).toHaveLength(3);
    // IP: 4 gastadas.
  });

  it('por email: igual con un correo sin cuenta (el 429 no delata nada), y en inglés', async () => {
    for (let i = 0; i < 3; i++) expect((await forgot('nadie@example.com')).status).toBe(204);
    const blocked = await forgot('nadie@example.com', 'en');
    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toBe(en['limit.reset']);
    expect(blocked.headers['content-language']).toBe('en');
    // IP: 8 gastadas.
  });

  it('por IP: 10 en 15 min aunque cada email sea distinto; la 11.ª → 429', async () => {
    expect((await forgot('uno@example.com')).status).toBe(204);
    expect((await forgot('dos@example.com')).status).toBe(204);
    // IP: 10 gastadas.
    const blocked = await forgot('tres@example.com');
    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toBe(es['limit.reset']);
    expect(blocked.headers['ratelimit-policy'] ?? blocked.headers.ratelimit).toBeTruthy();
  });

  it('reset-password: 10 por IP en 15 min (cupo aparte del de forgot); la 11.ª → 429', async () => {
    const token = 'A'.repeat(43);
    for (let i = 0; i < 10; i++) {
      const res = await request(app).post('/api/auth/reset-password').send({ token, password: 'nueva-clave-456' });
      expect(res.status, `petición ${i + 1}`).toBe(400);
    }
    const blocked = await request(app).post('/api/auth/reset-password').send({ token, password: 'nueva-clave-456' });
    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toBe(es['limit.reset']);
  });
});
