// QA-25: POST /api/auth/reset-password (contrato C-9, PLAN-R10 §1; BACK-21).
// Los tokens se crean aquí directamente en password_resets (solo el SHA-256, como manda C-9), así
// estas pruebas no dependen del correo. Lo que pasa por forgot-password está en passwordForgot.test.js.
import { createHash, randomBytes } from 'node:crypto';
import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { pool } from '../src/db.js';
import { useTestDb } from './helpers/testDb.js';
import { newUser, PASSWORD } from './helpers/users.js';

useTestDb();

const NEW_PASSWORD = 'nueva-clave-456';
const INVALID_ES = 'El enlace no es válido o ya caducó';

const sha256 = (value) => createHash('sha256').update(value).digest('hex');
const newToken = () => randomBytes(32).toString('base64url');

async function userId(username) {
  const [[row]] = await pool.query('SELECT id FROM users WHERE username = ?', [username]);
  return row.id;
}

// Crea un token para el usuario. minutes: cuánto le queda (negativo = ya caducó), en UTC.
async function issueToken(id, { minutes = 30, used = false } = {}) {
  const token = newToken();
  await pool.query(
    `INSERT INTO password_resets (user_id, token_hash, expires_at, used_at)
     VALUES (?, ?, UTC_TIMESTAMP() + INTERVAL ? SECOND, ${used ? 'UTC_TIMESTAMP()' : 'NULL'})`,
    [id, sha256(token), Math.round(minutes * 60)],
  );
  return token;
}

const reset = (token, password = NEW_PASSWORD, lang) => {
  const req = request(app).post('/api/auth/reset-password');
  if (lang) req.set('Accept-Language', lang);
  return req.send({ token, password });
};

const login = (password, username = 'otaku') =>
  request(app).post('/api/auth/login').send({ login: username, password });

async function resetRow(token) {
  const [[row]] = await pool.query('SELECT * FROM password_resets WHERE token_hash = ?', [sha256(token)]);
  return row;
}

describe('reset-password con un token válido (C-9)', () => {
  it('204, cambia la contraseña: la nueva entra y la vieja ya no', async () => {
    await newUser(app, 'otaku');
    const token = await issueToken(await userId('otaku'));

    const res = await reset(token);
    expect(res.status).toBe(204);
    expect(res.text).toBe('');

    expect((await login(NEW_PASSWORD)).status).toBe(200);
    expect((await login(PASSWORD)).status).toBe(401);

    const [[row]] = await pool.query('SELECT password_hash FROM users WHERE username = ?', ['otaku']);
    expect(row.password_hash).toMatch(/^\$2[aby]\$/);
    expect(row.password_hash).not.toContain(NEW_PASSWORD);
  });

  it('no inicia sesión: no manda la cookie de sesión', async () => {
    await newUser(app, 'otaku');
    const res = await reset(await issueToken(await userId('otaku')));
    expect(res.status).toBe(204);
    const cookies = res.headers['set-cookie'] ?? [];
    expect(cookies.some((c) => /^animestack_session=[^;]+/.test(c))).toBe(false);
  });

  it('sube token_version: las sesiones abiertas antes dan 401', async () => {
    const agent = await newUser(app, 'otaku');
    expect((await agent.get('/api/auth/me')).status).toBe(200);
    const [[before]] = await pool.query('SELECT token_version FROM users WHERE username = ?', ['otaku']);

    expect((await reset(await issueToken(await userId('otaku')))).status).toBe(204);

    const [[after]] = await pool.query('SELECT token_version FROM users WHERE username = ?', ['otaku']);
    expect(after.token_version).toBe(before.token_version + 1);
    expect((await agent.get('/api/auth/me')).status).toBe(401);
    expect((await agent.get('/api/me/list')).status).toBe(401);
  });

  it('marca el token como usado y lo deja guardado solo como hash', async () => {
    await newUser(app, 'otaku');
    const token = await issueToken(await userId('otaku'));
    expect((await reset(token)).status).toBe(204);

    const row = await resetRow(token);
    expect(row.used_at).not.toBeNull();
    const [rows] = await pool.query('SELECT token_hash FROM password_resets');
    for (const r of rows) {
      expect(r.token_hash).toMatch(/^[0-9a-f]{64}$/);
      expect(r.token_hash).not.toBe(token);
    }
  });

  it('invalida los demás tokens sin usar del mismo usuario, pero no los de otros', async () => {
    await newUser(app, 'otaku');
    await newUser(app, 'beto');
    const id = await userId('otaku');
    const older = await issueToken(id);
    const current = await issueToken(id);
    const others = await issueToken(await userId('beto'));

    expect((await reset(current)).status).toBe(204);
    expect((await reset(older, 'otra-clave-789')).status).toBe(400);
    expect((await login(NEW_PASSWORD)).status).toBe(200);

    expect((await reset(others, 'clave-de-beto-1')).status).toBe(204);
    expect((await login('clave-de-beto-1', 'beto')).status).toBe(200);
  });

  it('un solo uso: el mismo token por segunda vez → 400', async () => {
    await newUser(app, 'otaku');
    const token = await issueToken(await userId('otaku'));
    expect((await reset(token)).status).toBe(204);

    const again = await reset(token, 'otra-clave-789');
    expect(again.status).toBe(400);
    expect(again.body.error).toBe(INVALID_ES);
    expect((await login(NEW_PASSWORD)).status).toBe(200);
  });
});

describe('reset-password con un token que no vale → 400 con un único mensaje (C-9)', () => {
  it.each([
    ['caducado hace 1 min', { minutes: -1 }],
    ['caducado hace 3 s', { minutes: -0.05 }],
    ['ya usado', { used: true }],
  ])('%s', async (_name, opts) => {
    await newUser(app, 'otaku');
    const token = await issueToken(await userId('otaku'), opts);

    const res = await reset(token);
    expect(res.status).toBe(400);
    expect(res.body.error).toBe(INVALID_ES);
    // Contrato con FRONT-21: 400 sin fields = enlace no válido; con fields = error de contraseña.
    expect(res.body).not.toHaveProperty('fields');
    expect((await login(PASSWORD)).status).toBe(200);
  });

  it('a 1 min de caducar todavía vale (la caducidad se cuenta en UTC)', async () => {
    await newUser(app, 'otaku');
    expect((await reset(await issueToken(await userId('otaku'), { minutes: 1 }))).status).toBe(204);
  });

  it.each([
    ['desconocido', () => newToken()],
    ['vacío', () => ''],
    ['muy largo', () => 'a'.repeat(5000)],
  ])('token %s → 400, sin 500', async (_name, make) => {
    await newUser(app, 'otaku');
    const res = await reset(make());
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: INVALID_ES });
    expect((await login(PASSWORD)).status).toBe(200);
  });

  it('el hash guardado no sirve como token', async () => {
    await newUser(app, 'otaku');
    const token = await issueToken(await userId('otaku'));
    expect((await reset(sha256(token))).status).toBe(400);
    expect((await resetRow(token)).used_at).toBeNull();
  });

  it.each([
    ['sin token', { password: NEW_PASSWORD }],
    ['token no string', { token: 123, password: NEW_PASSWORD }],
    ['sin contraseña', { token: 'x' }],
    ['cuerpo vacío', {}],
  ])('%s → 400, sin 500', async (_name, body) => {
    const res = await request(app).post('/api/auth/reset-password').send(body);
    expect(res.status).toBe(400);
  });

  it('el mensaje sale en inglés con Accept-Language: en, igual para todos los casos', async () => {
    await newUser(app, 'otaku');
    const id = await userId('otaku');
    const bodies = [];
    for (const token of [newToken(), await issueToken(id, { minutes: -1 }), await issueToken(id, { used: true })]) {
      const res = await reset(token, NEW_PASSWORD, 'en');
      expect(res.status).toBe(400);
      expect(res.headers['content-language']).toBe('en');
      bodies.push(res.body.error);
    }
    expect(new Set(bodies).size).toBe(1);
    expect(bodies[0]).toBeTruthy();
    expect(bodies[0]).not.toBe(INVALID_ES);
  });
});

describe('reset-password: reglas de la contraseña nueva = las del registro', () => {
  it.each([
    ['corta (7)', '1234567', 'La contraseña debe tener al menos 8 caracteres'],
    ['de más de 72 bytes', 'ñ'.repeat(40), 'La contraseña es demasiado larga (máx. 72 bytes)'],
  ])('%s → 400 en el campo password y el token sigue sin usar', async (_name, password, message) => {
    await newUser(app, 'otaku');
    const token = await issueToken(await userId('otaku'));

    const res = await reset(token, password);
    expect(res.status).toBe(400);
    expect(res.body.fields?.password).toBe(message);
    expect(Object.keys(res.body.fields)).toEqual(['password']);
    expect((await resetRow(token)).used_at).toBeNull();
    // El usuario puede corregirla con el mismo enlace.
    expect((await reset(token)).status).toBe(204);
  });

  it('acepta justo 8 caracteres y justo 72 bytes', async () => {
    await newUser(app, 'otaku');
    const id = await userId('otaku');
    expect((await reset(await issueToken(id), '12345678')).status).toBe(204);
    expect((await reset(await issueToken(id), 'a'.repeat(72))).status).toBe(204);
    expect((await login('a'.repeat(72))).status).toBe(200);
  });
});

describe('reset-password: concurrencia (FOR UPDATE, C-9)', () => {
  it('5 resets simultáneos con el mismo token → exactamente un 204, el resto 400, ningún 500', async () => {
    await newUser(app, 'otaku');
    const token = await issueToken(await userId('otaku'));
    const passwords = Array.from({ length: 5 }, (_, i) => `clave-paralela-${i}`);

    const results = await Promise.all(passwords.map((p) => reset(token, p)));
    const statuses = results.map((r) => r.status);
    expect(statuses.filter((s) => s >= 500), `estados: ${statuses}`).toEqual([]);
    expect(statuses.filter((s) => s === 204), `estados: ${statuses}`).toHaveLength(1);
    for (const s of statuses) expect([204, 400, 409]).toContain(s);

    // Gana la contraseña de la petición que dio 204; las demás no entran.
    const winner = passwords[statuses.indexOf(204)];
    for (const p of passwords) expect((await login(p)).status).toBe(p === winner ? 200 : 401);

    const [[{ tv }]] = await pool.query('SELECT token_version AS tv FROM users WHERE username = ?', ['otaku']);
    expect(tv).toBe(1);
  });

  it('dos tokens distintos del mismo usuario a la vez → solo uno 204', async () => {
    await newUser(app, 'otaku');
    const id = await userId('otaku');
    const [a, b] = [await issueToken(id), await issueToken(id)];

    const results = await Promise.all([reset(a, 'clave-del-a-1'), reset(b, 'clave-del-b-1')]);
    const statuses = results.map((r) => r.status);
    expect(statuses.filter((s) => s >= 500)).toEqual([]);
    expect(statuses.filter((s) => s === 204), `estados: ${statuses}`).toHaveLength(1);
  });
});
