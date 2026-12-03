import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { pool } from '../src/db.js';
import { useTestDb } from './helpers/testDb.js';

useTestDb();

const valid = { username: 'naruto_fan', email: 'Naruto@Example.com', password: 'contraseña123' };

function sessionCookie(res) {
  const cookies = res.headers['set-cookie'] ?? [];
  return cookies.find((c) => c.startsWith('animestack_session='));
}

describe('POST /api/auth/register', () => {
  it('crea el usuario, guarda la contraseña con hash y abre sesión', async () => {
    const res = await request(app).post('/api/auth/register').send(valid);

    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ username: 'naruto_fan', email: 'naruto@example.com' });
    expect(res.body.user).not.toHaveProperty('password_hash');

    const cookie = sessionCookie(res);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);

    const [[row]] = await pool.query('SELECT password_hash FROM users WHERE username = ?', ['naruto_fan']);
    expect(row.password_hash).not.toBe(valid.password);
    expect(row.password_hash).toMatch(/^\$2[aby]\$/);
  });

  it('rechaza email y username repetidos (sin distinguir mayúsculas)', async () => {
    await request(app).post('/api/auth/register').send(valid);
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...valid, username: 'NARUTO_FAN', email: 'naruto@example.com' });

    expect(res.status).toBe(409);
    expect(res.body.fields).toHaveProperty('username');
    expect(res.body.fields).toHaveProperty('email');
  });

  it.each([
    ['username corto', { username: 'ab' }, 'username'],
    ['username con espacios', { username: 'con espacio' }, 'username'],
    ['email inválido', { email: 'no-es-email' }, 'email'],
    ['contraseña corta', { password: '1234567' }, 'password'],
    ['contraseña de más de 72 bytes', { password: 'ñ'.repeat(40) }, 'password'],
    ['username no string', { username: 123 }, 'username'],
  ])('valida: %s', async (_name, override, field) => {
    const res = await request(app).post('/api/auth/register').send({ ...valid, ...override });
    expect(res.status).toBe(400);
    expect(res.body.fields).toHaveProperty(field);
  });

  it('responde 400 con JSON mal formado', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .set('Content-Type', 'application/json')
      .send('{"username":');
    expect(res.status).toBe(400);
  });
});

describe('POST /api/auth/login', () => {
  it('inicia sesión con credenciales correctas (email sin importar mayúsculas)', async () => {
    await request(app).post('/api/auth/register').send(valid);
    const res = await request(app)
      .post('/api/auth/login')
      .send({ login: 'NARUTO@example.com', password: valid.password });

    expect(res.status).toBe(200);
    expect(res.body.user.username).toBe('naruto_fan');
    expect(sessionCookie(res)).toBeDefined();
  });

  it('también inicia sesión con el nombre de usuario (sin importar mayúsculas)', async () => {
    await request(app).post('/api/auth/register').send(valid);
    const res = await request(app).post('/api/auth/login').send({ login: 'Naruto_Fan', password: valid.password });
    expect(res.status).toBe(200);
    expect(res.body.user.username).toBe('naruto_fan');
  });

  it('rechaza contraseña incorrecta y usuario inexistente con el mismo mensaje', async () => {
    await request(app).post('/api/auth/register').send(valid);
    const wrongPass = await request(app).post('/api/auth/login').send({ login: valid.email, password: 'otra-clave-1' });
    const noUser = await request(app).post('/api/auth/login').send({ login: 'nadie', password: 'otra-clave-1' });

    expect(wrongPass.status).toBe(401);
    expect(noUser.status).toBe(401);
    expect(wrongPass.body.error).toBe(noUser.body.error);
    expect(sessionCookie(wrongPass)).toBeUndefined();
  });
});

describe('sesión: /api/auth/me y logout', () => {
  it('sin cookie responde 401', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
  });

  it('con un token manipulado responde 401', async () => {
    const res = await request(app).get('/api/auth/me').set('Cookie', 'animestack_session=abc.def.ghi');
    expect(res.status).toBe(401);
  });

  it('con sesión devuelve el usuario, y tras logout la cookie se borra', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send(valid);

    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.user.username).toBe('naruto_fan');

    const out = await agent.post('/api/auth/logout');
    expect(out.status).toBe(204);
    expect(sessionCookie(out)).toMatch(/Expires=Thu, 01 Jan 1970/);

    const after = await agent.get('/api/auth/me');
    expect(after.status).toBe(401);
  });

  it('si el usuario fue borrado, el token deja de servir', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send(valid);
    await pool.query('DELETE FROM users');
    const res = await agent.get('/api/auth/me');
    expect(res.status).toBe(401);
  });
});
