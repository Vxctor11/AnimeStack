import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { useTestDb } from './helpers/testDb.js';
import { detectImageType } from '../src/services/avatar.js';

const { app } = await import('../src/app.js');

useTestDb();

const PASSWORD = 'contraseña123';
// PNG de 1×1 válido.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

async function newUser(username) {
  const agent = request.agent(app);
  await agent.post('/api/auth/register').send({ username, email: `${username}@example.com`, password: PASSWORD });
  return agent;
}

describe('cambiar el nombre de usuario', () => {
  it('con la contraseña correcta cambia el nombre y la sesión sigue funcionando', async () => {
    const agent = await newUser('ana');
    const res = await agent.patch('/api/me/account/username').send({ username: 'ana_2', password: PASSWORD });
    expect(res.status).toBe(200);
    expect(res.body.user.username).toBe('ana_2');
    expect((await agent.get('/api/auth/me')).body.user.username).toBe('ana_2');
    expect((await agent.post('/api/auth/login').send({ login: 'ana_2', password: PASSWORD })).status).toBe(200);
    expect((await agent.get('/api/users/ana')).status).toBe(404);
  });

  it('rechaza contraseña incorrecta, nombre inválido y nombre ocupado', async () => {
    const agent = await newUser('ana');
    await newUser('beto');

    const wrong = await agent.patch('/api/me/account/username').send({ username: 'ana_2', password: 'otra-clave' });
    expect(wrong.status).toBe(400);
    expect(wrong.body.fields.password).toBeDefined();

    expect((await agent.patch('/api/me/account/username').send({ username: 'a b', password: PASSWORD })).status).toBe(400);

    const taken = await agent.patch('/api/me/account/username').send({ username: 'BETO', password: PASSWORD });
    expect(taken.status).toBe(409);
    expect(taken.body.fields.username).toBeDefined();
    expect((await agent.get('/api/auth/me')).body.user.username).toBe('ana');
  });

  it('se puede cambiar solo las mayúsculas del propio nombre', async () => {
    const agent = await newUser('ana');
    const res = await agent.patch('/api/me/account/username').send({ username: 'Ana', password: PASSWORD });
    expect(res.status).toBe(200);
    expect(res.body.user.username).toBe('Ana');
  });

  it('sin sesión responde 401', async () => {
    expect((await request(app).patch('/api/me/account/username').send({ username: 'x_y_z', password: PASSWORD })).status).toBe(401);
  });
});

describe('avatar', () => {
  it('subir, verlo en el perfil, descargarlo y quitarlo', async () => {
    const ana = await newUser('ana');
    const beto = await newUser('beto');

    const up = await ana.put('/api/me/avatar').set('Content-Type', 'image/png').send(PNG);
    expect(up.status).toBe(200);
    expect(up.body.user.avatarUrl).toMatch(/^\/api\/users\/ana\/avatar\?v=\d+$/);

    const profile = await beto.get('/api/users/ana');
    expect(profile.body.user.avatarUrl).toBe(up.body.user.avatarUrl);

    const img = await beto.get('/api/users/ana/avatar');
    expect(img.status).toBe(200);
    expect(img.headers['content-type']).toBe('image/png');
    expect(Buffer.compare(img.body, PNG)).toBe(0);

    const removed = await ana.delete('/api/me/avatar');
    expect(removed.body.user.avatarUrl).toBeNull();
    expect((await beto.get('/api/users/ana/avatar')).status).toBe(404);
  });

  it('rechaza archivos que no son imágenes aunque digan serlo, y los demasiado grandes', async () => {
    const ana = await newUser('ana');
    expect((await ana.put('/api/me/avatar').set('Content-Type', 'image/png').send(Buffer.from('<svg onload=alert(1)>'))).status).toBe(415);
    expect((await ana.put('/api/me/avatar').set('Content-Type', 'image/svg+xml').send('<svg/>')).status).toBe(415);
    expect((await ana.put('/api/me/avatar').set('Content-Type', 'image/png').send(Buffer.alloc(400 * 1024))).status).toBe(413);
  });

  it('detecta el tipo por los primeros bytes', () => {
    expect(detectImageType(PNG)).toBe('image/png');
    expect(detectImageType(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe('image/jpeg');
    expect(detectImageType(Buffer.from('RIFF\0\0\0\0WEBPVP8 '))).toBe('image/webp');
    expect(detectImageType(Buffer.from('GIF89a......'))).toBeNull();
  });
});
