// QA-26: ver sin cuenta (contrato C-10, PLAN-R11 §1; BACK-22).
// Abiertas con optionalAuth: season, top, la ficha, sus noticias y /api/news. La búsqueda y todo lo
// personal siguen con requireAuth. Una cookie inválida, caducada o revocada en una ruta abierta
// cuenta como visitante (200, sin tocar la cookie). Catálogo y noticias simulados: sin red.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { animeDetail } from './helpers/fixtures.js';
import { useTestDb } from './helpers/testDb.js';
import { newUser, PASSWORD } from './helpers/users.js';

vi.mock('../src/services/catalog/index.js', () => ({
  catalog: { search: vi.fn(), seasonNow: vi.fn(), top: vi.fn(), detail: vi.fn() },
}));
vi.mock('../src/services/news.js', async (importOriginal) => ({
  ...(await importOriginal()),
  news: { getFeed: vi.fn(), getAnimeNews: vi.fn() },
}));

const { app } = await import('../src/app.js');
const { catalog } = await import('../src/services/catalog/index.js');
const { news } = await import('../src/services/news.js');
const { pool } = await import('../src/db.js');
const { config } = await import('../src/config.js');

useTestDb();

const COOKIE = config.cookieName;
const page = (items) => ({ items, pagination: { page: 1, lastPage: 1, hasNextPage: false } });
// La búsqueda de anime es abierta desde BACK-23 (C-11).
const OPEN = ['/api/anime/search?q=bebop', '/api/anime/season', '/api/anime/top', '/api/anime/5114', '/api/anime/5114/news', '/api/news'];
const PRIVATE = [
  ['get', '/api/me/list'],
  ['get', '/api/me/list/5114'],
  ['put', '/api/me/list/5114', { status: 'watching' }],
  ['get', '/api/me/share-links'],
  ['get', '/api/users/beto'],
  ['get', '/api/users/beto/list'],
  ['get', '/api/users/search?q=be'],
  ['get', '/api/friends'],
  ['get', '/api/friends/beto/compare'],
  ['get', '/api/auth/me'],
];

function tokenFrom(res) {
  const raw = (res.headers['set-cookie'] ?? []).find((c) => c.startsWith(`${COOKIE}=`));
  return raw ? raw.split(';')[0].slice(COOKIE.length + 1) : null;
}

async function register(username) {
  const res = await request(app).post('/api/auth/register').send({ username, email: `${username}@example.com`, password: PASSWORD });
  expect(res.status).toBe(201);
  return { token: tokenFrom(res), id: res.body.user.id };
}

const withCookie = (method, url, token, body) => {
  let req = request(app)[method](url);
  if (token !== undefined) req = req.set('Cookie', `${COOKIE}=${token}`);
  return body ? req.send(body) : req;
};

beforeEach(() => {
  vi.resetAllMocks();
  catalog.search.mockResolvedValue(page([{ malId: 1, title: 'Cowboy Bebop' }]));
  catalog.seasonNow.mockResolvedValue(page([{ malId: 21, title: 'One Piece' }]));
  catalog.top.mockResolvedValue(page([{ malId: 5114, title: 'Fullmetal Alchemist: Brotherhood' }]));
  catalog.detail.mockResolvedValue(animeDetail());
  news.getAnimeNews.mockResolvedValue([{ title: 'Noticia de FMA' }]);
  news.getFeed.mockResolvedValue([{ title: 'Noticia general' }]);
});

describe('visitante: rutas abiertas (C-10)', () => {
  it.each(OPEN)('%s sin cookie → 200 con datos', async (url) => {
    const res = await request(app).get(url);
    expect(res.status).toBe(200);
    expect(res.headers['set-cookie']).toBeUndefined();
    expect(JSON.stringify(res.body).length).toBeGreaterThan(10);
  });

  it('la respuesta es la misma con y sin sesión, y no lleva datos del usuario', async () => {
    const agent = await newUser(app, 'otaku');
    for (const url of OPEN) {
      const anon = await request(app).get(url);
      const mine = await agent.get(url);
      expect(mine.status, url).toBe(200);
      expect(anon.body, url).toEqual(mine.body);
      expect(JSON.stringify(mine.body), url).not.toMatch(/otaku/);
    }
  });

  it('la ficha y sus noticias de un visitante llaman al proveedor con el id', async () => {
    await request(app).get('/api/anime/5114');
    await request(app).get('/api/anime/5114/news');
    expect(catalog.detail).toHaveBeenCalledWith(5114);
    expect(news.getAnimeNews).toHaveBeenCalledWith(5114);
  });

  it('los parámetros se siguen validando para el visitante (400, sin llamar al proveedor)', async () => {
    expect((await request(app).get('/api/anime/abc')).status).toBe(400);
    expect((await request(app).get('/api/anime/top?page=0')).status).toBe(400);
    expect((await request(app).get('/api/news?page=-1')).status).toBe(400);
    expect(catalog.detail).not.toHaveBeenCalled();
    expect(catalog.top).not.toHaveBeenCalled();
  });
});

describe('visitante: lo demás sigue pidiendo sesión (C-10)', () => {
  it.each(PRIVATE)('%s %s sin cookie → 401 traducido', async (method, url, body) => {
    const res = await withCookie(method, url, undefined, body);
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'Necesitas iniciar sesión' });
  });

  it('la búsqueda sin sesión (C-11) se resuelve antes que /:malId: 200, llama a search y nunca a detail', async () => {
    const res = await request(app).get('/api/anime/search?q=bebop').set('Accept-Language', 'en');
    expect(res.status).toBe(200);
    expect(res.body.items[0]).toMatchObject({ malId: 1, title: 'Cowboy Bebop' });
    expect(catalog.search).toHaveBeenCalledWith('bebop', 1);
    expect(catalog.detail).not.toHaveBeenCalled();
  });

  it('la búsqueda sin sesión valida igual: q vacía → 400 sin llamar al proveedor', async () => {
    const res = await request(app).get('/api/anime/search?q=%20');
    expect(res.status).toBe(400);
    expect(catalog.search).not.toHaveBeenCalled();
  });

  it('con sesión la búsqueda funciona', async () => {
    const agent = await newUser(app, 'otaku');
    const res = await agent.get('/api/anime/search?q=bebop');
    expect(res.status).toBe(200);
    expect(catalog.search).toHaveBeenCalledWith('bebop', 1);
  });
});

describe('cookie que no vale en una ruta abierta → visitante (C-10)', () => {
  async function badTokens() {
    const { token: revoked } = await register('ana');
    // Cambiar el nombre desde otra sesión sube token_version: el token de arriba queda revocado.
    const login = await request(app).post('/api/auth/login').send({ login: 'ana', password: PASSWORD });
    const fresh = tokenFrom(login);
    const rename = await request(app)
      .patch('/api/me/account/username')
      .set('Cookie', `${COOKIE}=${fresh}`)
      .send({ username: 'ana_nueva', password: PASSWORD });
    expect(rename.status).toBe(200);

    const { token: ghostToken, id: ghostId } = await register('fantasma');
    await pool.query('DELETE FROM users WHERE id = ?', [ghostId]);

    return {
      basura: 'basura',
      'firmada con otra clave': jwt.sign({ sub: '1', tv: 0 }, 'otra-clave-de-al-menos-32-caracteres!!'),
      'alg none': jwt.sign({ sub: '1', tv: 0 }, null, { algorithm: 'none' }),
      caducada: jwt.sign({ sub: '1', tv: 0, exp: Math.floor(Date.now() / 1000) - 10 }, config.jwtSecret),
      revocada: revoked,
      'de un usuario borrado': ghostToken,
    };
  }

  it('cada una: 200 en las rutas abiertas, sin tocar la cookie; 401 en las privadas', async () => {
    const tokens = await badTokens();
    for (const [name, token] of Object.entries(tokens)) {
      for (const url of OPEN) {
        const res = await withCookie('get', url, token);
        expect(res.status, `${name} ${url}`).toBe(200);
        // Sin tocar la cookie: ni la borra ni pone otra.
        expect(res.headers['set-cookie'], `${name} ${url}`).toBeUndefined();
      }
      for (const [method, url, body] of PRIVATE.slice(0, 3)) {
        expect((await withCookie(method, url, token, body)).status, `${name} ${method} ${url}`).toBe(401);
      }
    }
  });

  it('una petición abierta con cookie revocada no cambia nada en la base', async () => {
    const tokens = await badTokens();
    const before = await pool.query('SELECT id, username, token_version FROM users ORDER BY id');
    await withCookie('get', '/api/anime/5114', tokens.revocada);
    const after = await pool.query('SELECT id, username, token_version FROM users ORDER BY id');
    expect(after[0]).toEqual(before[0]);
  });
});
