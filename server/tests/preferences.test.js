// QA-29: idioma guardado y preferencias de correo (contrato C-12; BACK-24).
// PATCH /api/me/account/preferences: validación, solo el propio usuario y el límite de la cuenta.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { useTestDb } from './helpers/testDb.js';
import { newUser, PASSWORD } from './helpers/users.js';
import { pool } from '../src/db.js';
import { es } from '../src/i18n/es.js';

const { app } = await import('../src/app.js');

useTestDb();

// Con llaves: beforeAll toma una función devuelta como limpieza, y app.set() devuelve la app.
beforeAll(() => {
  app.set('enableRateLimits', false);
});
afterAll(() => {
  app.set('enableRateLimits', false);
});

const patch = (agent, body) => agent.patch('/api/me/account/preferences').send(body);
const dbRow = async (username) => (await pool.query('SELECT lang, email_notifications FROM users WHERE username = ?', [username]))[0][0];

describe('idioma guardado al registrarse y al entrar', () => {
  it('register guarda el idioma del dispositivo (Accept-Language) y devuelve lang y emailNotifications', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .set('Accept-Language', 'en-US,en;q=0.9')
      .send({ username: 'ana', email: 'ana@example.com', password: PASSWORD });
    expect(res.status).toBe(201);
    expect(res.body.user.lang).toBe('en');
    expect(res.body.user.emailNotifications).toBe(true);
    expect((await dbRow('ana')).lang).toBe('en');
  });

  it('sin cabecera ni idioma soportado, el registro guarda es', async () => {
    const res = await request(app).post('/api/auth/register').send({ username: 'beto', email: 'beto@example.com', password: PASSWORD });
    expect(res.status).toBe(201);
    expect(res.body.user.lang).toBe('es');
    expect((await dbRow('beto')).lang).toBe('es');
  });

  it('login desde un dispositivo en inglés pisa el idioma guardado (gana el último dispositivo)', async () => {
    await newUser(app, 'caro');
    const res = await request(app)
      .post('/api/auth/login')
      .set('Accept-Language', 'en')
      .send({ login: 'caro', password: PASSWORD });
    expect(res.status).toBe(200);
    expect(res.body.user.lang).toBe('en');
    expect((await dbRow('caro')).lang).toBe('en');
  });

  it('GET /api/auth/me trae lang y emailNotifications', async () => {
    const agent = await newUser(app, 'dani');
    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.user).toMatchObject({ lang: 'es', emailNotifications: true });
  });
});

describe('PATCH /api/me/account/preferences', () => {
  it('sin sesión → 401', async () => {
    const res = await request(app).patch('/api/me/account/preferences').send({ lang: 'en' });
    expect(res.status).toBe(401);
  });

  it('cambia el idioma y responde con el usuario actualizado; se guarda en la base', async () => {
    const agent = await newUser(app, 'ana');
    const res = await patch(agent, { lang: 'en' });
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ username: 'ana', lang: 'en', emailNotifications: true });
    expect((await dbRow('ana')).lang).toBe('en');
    expect((await agent.get('/api/auth/me')).body.user.lang).toBe('en');
  });

  it('apaga y vuelve a encender los avisos', async () => {
    const agent = await newUser(app, 'ana');
    const off = await patch(agent, { emailNotifications: false });
    expect(off.status).toBe(200);
    expect(off.body.user.emailNotifications).toBe(false);
    expect((await dbRow('ana')).email_notifications).toBe(0);

    const on = await patch(agent, { emailNotifications: true });
    expect(on.body.user.emailNotifications).toBe(true);
    expect((await dbRow('ana')).email_notifications).toBe(1);
  });

  it('cambia los dos campos a la vez', async () => {
    const agent = await newUser(app, 'ana');
    const res = await patch(agent, { lang: 'en', emailNotifications: false });
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ lang: 'en', emailNotifications: false });
  });

  it('cuerpo vacío → 400 con fields._', async () => {
    const agent = await newUser(app, 'ana');
    const res = await patch(agent, {});
    expect(res.status).toBe(400);
    expect(res.body.fields).toHaveProperty('_');
  });

  it('campo de más → 400 con fields._ (strictObject)', async () => {
    const agent = await newUser(app, 'ana');
    const res = await patch(agent, { lang: 'en', username: 'otra' });
    expect(res.status).toBe(400);
    expect(res.body.fields).toHaveProperty('_');
    expect((await dbRow('ana')).lang).toBe('es'); // nada se guardó
  });

  it('idioma no soportado → 400 con fields.lang', async () => {
    const agent = await newUser(app, 'ana');
    const res = await patch(agent, { lang: 'fr' });
    expect(res.status).toBe(400);
    expect(res.body.fields).toHaveProperty('lang');
    expect(res.body.fields).not.toHaveProperty('emailNotifications');
  });

  it('emailNotifications no booleano → 400 con fields.emailNotifications', async () => {
    const agent = await newUser(app, 'ana');
    for (const value of ['si', 1, null]) {
      const res = await patch(agent, { emailNotifications: value });
      expect(res.status, JSON.stringify(value)).toBe(400);
      expect(res.body.fields).toHaveProperty('emailNotifications');
    }
    expect((await dbRow('ana')).email_notifications).toBe(1);
  });

  it('solo toca al usuario de la sesión: el otro conserva su idioma y sus avisos', async () => {
    const ana = await newUser(app, 'ana');
    await newUser(app, 'beto');
    await patch(ana, { lang: 'en', emailNotifications: false });
    expect(await dbRow('beto')).toEqual({ lang: 'es', email_notifications: 1 });
  });

  it('con los límites activos: la cuenta se bloquea con 429 y el mensaje en español', async () => {
    const agent = await newUser(app, 'ana');
    app.set('enableRateLimits', true);
    try {
      const statuses = [];
      for (let i = 0; i < 10; i++) statuses.push((await patch(agent, { emailNotifications: true })).status);
      expect(statuses.every((s) => s === 200)).toBe(true);

      const blocked = await patch(agent, { emailNotifications: true });
      expect(blocked.status).toBe(429);
      expect(blocked.body.error).toBe(es['limit.attempts']);
    } finally {
      app.set('enableRateLimits', false);
    }
  });
});
