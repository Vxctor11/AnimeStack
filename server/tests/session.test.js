// QA-08: sesiones (BACK-07 y BACK-09). JWT sin username, tokens antiguos válidos,
// token_version: cambiar el nombre invalida los tokens anteriores. Desde BACK-10 el logout
// solo borra la cookie del dispositivo actual y no sube token_version (PLAN-R3 §0).
import { describe, it, expect } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { useTestDb } from './helpers/testDb.js';
import { newUser, PASSWORD } from './helpers/users.js';

const { app } = await import('../src/app.js');
const { pool } = await import('../src/db.js');
const { config } = await import('../src/config.js');

useTestDb();

const COOKIE = config.cookieName;

function tokenFrom(res) {
  const raw = (res.headers['set-cookie'] ?? []).find((c) => c.startsWith(`${COOKIE}=`));
  return raw ? raw.split(';')[0].slice(COOKIE.length + 1) : null;
}

const withToken = (token) => ({ get: (url) => request(app).get(url).set('Cookie', `${COOKIE}=${token}`) });

async function register(username = 'ana') {
  const res = await request(app).post('/api/auth/register').send({ username, email: `${username}@example.com`, password: PASSWORD });
  expect(res.status).toBe(201);
  return { token: tokenFrom(res), id: res.body.user.id };
}

async function login(username = 'ana') {
  const res = await request(app).post('/api/auth/login').send({ login: username, password: PASSWORD });
  expect(res.status).toBe(200);
  return tokenFrom(res);
}

const legacyToken = (id, username) =>
  jwt.sign({ sub: String(id), username }, config.jwtSecret, { algorithm: 'HS256', expiresIn: '7d' });

describe('contenido del JWT (BACK-07, H-26)', () => {
  it('un registro o login emite {sub, tv, iat, exp}, sin username', async () => {
    const { token, id } = await register();
    const payload = jwt.decode(token);
    expect(Object.keys(payload).sort()).toEqual(['exp', 'iat', 'sub', 'tv']);
    expect(payload.sub).toBe(String(id));
    expect(payload.tv).toBe(0);
    expect(Object.keys(jwt.decode(await login())).sort()).toEqual(['exp', 'iat', 'sub', 'tv']);
  });

  it('un token antiguo (con username y sin tv) sigue autenticando si la versión es 0', async () => {
    const { id } = await register();
    const res = await withToken(legacyToken(id, 'ana')).get('/api/me/list');
    expect(res.status).toBe(200);
  });

  it('el username viejo del token no importa: tras renombrar, /auth/me da el nombre real', async () => {
    const agent = await newUser(app, 'ana');
    await agent.patch('/api/me/account/username').send({ username: 'ana_2', password: PASSWORD });
    expect((await agent.get('/api/auth/me')).body.user.username).toBe('ana_2');
  });
});

// Cambia el nombre desde una sesión nueva: sube token_version y revoca las demás.
async function renameFromAnotherSession(username = 'ana', newName = 'ana_x') {
  const current = await login(username);
  const res = await request(app)
    .patch('/api/me/account/username')
    .set('Cookie', `${COOKIE}=${current}`)
    .send({ username: newName, password: PASSWORD });
  expect(res.status).toBe(200);
  return tokenFrom(res);
}

describe('logout solo en el dispositivo actual (BACK-10, decisión R2-B3)', () => {
  it('logout en A: responde 204, borra la cookie y A queda sin sesión (401)', async () => {
    const agentA = await newUser(app, 'ana');
    expect((await agentA.get('/api/auth/me')).status).toBe(200);
    const out = await agentA.post('/api/auth/logout');
    expect(out.status).toBe(204);
    const cleared = (out.headers['set-cookie'] ?? []).find((c) => c.startsWith(`${COOKIE}=`));
    expect(cleared).toMatch(/Expires=Thu, 01 Jan 1970/i);
    expect((await agentA.get('/api/auth/me')).status).toBe(401);
  });

  it('logout en A no cierra la sesión B del mismo usuario', async () => {
    const agentA = await newUser(app, 'ana');
    const deviceB = await login();
    await agentA.post('/api/auth/logout');
    expect((await withToken(deviceB).get('/api/auth/me')).status).toBe(200);
    expect((await withToken(deviceB).get('/api/me/list')).status).toBe(200);
  });

  it('logout no toca token_version', async () => {
    const { token, id } = await register();
    await request(app).post('/api/auth/logout').set('Cookie', `${COOKIE}=${token}`);
    await request(app).post('/api/auth/logout').set('Cookie', `${COOKIE}=${token}`);
    const [[row]] = await pool.query('SELECT token_version FROM users WHERE id = ?', [id]);
    expect(row.token_version).toBe(0);
  });

  it('logout sin cookie o con una cookie inválida → 204', async () => {
    expect((await request(app).post('/api/auth/logout')).status).toBe(204);
    expect((await request(app).post('/api/auth/logout').set('Cookie', `${COOKIE}=basura`)).status).toBe(204);
  });

  // Consecuencia aceptada de la decisión: el servidor no revoca nada al cerrar sesión, así que
  // una copia del token (fuera del navegador) sigue valiendo hasta que caduque o se cambie el nombre.
  it('una copia del token sigue siendo válida tras el logout (el servidor no la revoca)', async () => {
    const { token } = await register();
    await request(app).post('/api/auth/logout').set('Cookie', `${COOKIE}=${token}`);
    expect((await withToken(token).get('/api/auth/me')).status).toBe(200);
  });
});

describe('revocación con token_version (BACK-09, H-09)', () => {
  it('el token antiguo sin tv deja de valer cuando la versión sube (cambio de nombre)', async () => {
    const { id } = await register();
    expect((await withToken(legacyToken(id, 'ana')).get('/api/me/list')).status).toBe(200);
    await renameFromAnotherSession();
    expect((await withToken(legacyToken(id, 'ana')).get('/api/me/list')).status).toBe(401);
  });

  it('cambiar el nombre invalida las demás sesiones y la actual recibe un token nuevo válido', async () => {
    const { token: other } = await register();
    const current = await login();
    const res = await request(app)
      .patch('/api/me/account/username')
      .set('Cookie', `${COOKIE}=${current}`)
      .send({ username: 'ana_2', password: PASSWORD });
    expect(res.status).toBe(200);
    const renewed = tokenFrom(res);
    expect(renewed).toBeTruthy();
    expect(jwt.decode(renewed).tv).toBe(1);
    expect((await withToken(other).get('/api/me/list')).status).toBe(401);
    expect((await withToken(current).get('/api/me/list')).status).toBe(401);
    expect((await withToken(renewed).get('/api/me/list')).status).toBe(200);
  });

  it('un token válido de un usuario que ya no existe → 401 y borra la cookie', async () => {
    const { token, id } = await register();
    await pool.query('DELETE FROM users WHERE id = ?', [id]);
    const res = await withToken(token).get('/api/me/list');
    expect(res.status).toBe(401);
    const cleared = (res.headers['set-cookie'] ?? []).find((c) => c.startsWith(`${COOKIE}=`));
    expect(cleared).toMatch(/Expires=Thu, 01 Jan 1970/i);
  });

  it('un tv manipulado (firmado con otra clave) → 401', async () => {
    const { id } = await register();
    const forged = jwt.sign({ sub: String(id), tv: 0 }, 'otra-clave-de-al-menos-32-caracteres!!', { algorithm: 'HS256' });
    expect((await withToken(forged).get('/api/me/list')).status).toBe(401);
  });
});

describe('enlaces públicos: el token distingue mayúsculas (BACK-09, collation ascii_bin)', () => {
  it('el mismo token con las mayúsculas cambiadas → 404', async () => {
    const agent = await newUser(app, 'ana');
    let link;
    // Hace falta al menos una letra para que cambiar mayúsculas dé otro token.
    do {
      link = (await agent.post('/api/me/share-links').send({ status: null })).body.link;
    } while (!/[a-zA-Z]/.test(link.token));
    const swapped = [...link.token].map((c) => (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase())).join('');
    expect((await request(app).get(`/api/public/share/${link.token}`)).status).toBe(200);
    expect((await request(app).get(`/api/public/share/${swapped}`)).status).toBe(404);
  });

  it('la columna usa ascii_bin', async () => {
    const [[row]] = await pool.query(
      "SELECT COLLATION_NAME AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'share_links' AND COLUMN_NAME = 'token'",
    );
    expect(row.c).toBe('ascii_bin');
  });
});

describe('token revocado en todas las rutas con sesión (BACK-09)', () => {
  const ROUTES = [
    ['get', '/api/auth/me'],
    // La búsqueda de anime (abierta desde BACK-23, C-11), season, top, la ficha, sus noticias y /api/news son abiertas desde BACK-22 (C-10): con un
    // token revocado responden 200 como visitante. Eso se prueba en visitor.test.js (catálogo simulado).
    ['get', '/api/me/list'],
    ['get', '/api/me/list/1'],
    ['put', '/api/me/list/1', { status: 'watching' }],
    ['patch', '/api/me/list/1', { delta: 1 }],
    ['delete', '/api/me/list/1'],
    ['get', '/api/users/search?q=be'],
    ['get', '/api/users/beto'],
    ['get', '/api/users/beto/list'],
    ['get', '/api/users/beto/avatar'],
    ['get', '/api/friends'],
    ['get', '/api/friends/requests'],
    ['post', '/api/friends/requests', { username: 'beto' }],
    ['post', '/api/friends/requests/1/accept'],
    ['delete', '/api/friends/requests/1'],
    ['delete', '/api/friends/beto'],
    ['get', '/api/friends/beto/compare'],
    ['get', '/api/me/share-links'],
    ['post', '/api/me/share-links', { status: null }],
    ['delete', '/api/me/share-links/1'],
    ['patch', '/api/me/account/username', { username: 'otro_nombre', password: PASSWORD }],
    ['put', '/api/me/avatar'],
    ['delete', '/api/me/avatar'],
  ];

  it('todas responden 401 y no cambian nada', async () => {
    const { token, id } = await register('ana');
    await newUser(app, 'beto');
    // Desde BACK-10 el logout no revoca: el token se revoca cambiando el nombre en otra sesión.
    await renameFromAnotherSession('ana', 'ana_x');

    for (const [method, url, body] of ROUTES) {
      let req = request(app)[method](url).set('Cookie', `${COOKIE}=${token}`);
      if (body) req = req.send(body);
      const res = await req;
      expect(res.status, `${method.toUpperCase()} ${url}`).toBe(401);
    }

    const [[counts]] = await pool.query(
      `SELECT (SELECT COUNT(*) FROM user_anime WHERE user_id = ?) AS anime,
              (SELECT COUNT(*) FROM friendships) AS friends,
              (SELECT COUNT(*) FROM share_links) AS links,
              (SELECT username FROM users WHERE id = ?) AS name`,
      [id, id],
    );
    expect(counts).toEqual({ anime: 0, friends: 0, links: 0, name: 'ana_x' });
  });
});
