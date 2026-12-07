import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { HttpError } from '../src/errors.js';
import { animeDetail } from './helpers/fixtures.js';
import { useTestDb } from './helpers/testDb.js';
import { newUser } from './helpers/users.js';

// Catálogo y noticias simulados: sin red. La sesión es de un usuario real (requireAuth puede consultar la BD).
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

const page = (items, extra = {}) => ({ items, pagination: { page: 1, lastPage: 1, hasNextPage: false }, ...extra });
useTestDb();

let agent;
const get = (url) => agent.get(url);

beforeEach(async () => {
  agent = await newUser(app);
  vi.resetAllMocks();
  catalog.search.mockResolvedValue(page([{ malId: 1, title: 'Cowboy Bebop' }]));
  catalog.seasonNow.mockResolvedValue(page([]));
  catalog.top.mockResolvedValue(page([]));
  catalog.detail.mockResolvedValue(animeDetail());
  news.getAnimeNews.mockResolvedValue([]);
});

describe('/api/anime: sesión (QA-03; C-10 desde BACK-22)', () => {
  const OPEN = ['/api/anime/season', '/api/anime/top', '/api/anime/5114', '/api/anime/5114/news'];

  it('sin cookie: la búsqueda responde 401 y no llama al proveedor; el resto es abierto (200)', async () => {
    expect((await request(app).get('/api/anime/search?q=bebop')).status).toBe(401);
    expect(catalog.search).not.toHaveBeenCalled();
    for (const url of OPEN) expect((await request(app).get(url)).status, url).toBe(200);
  });

  it('cookie basura, firmada con otra clave, con alg none o vencida → 401 en la búsqueda, 200 como visitante en el resto', async () => {
    const forged = jwt.sign({ sub: '1', username: 'x' }, 'otra-clave-de-al-menos-32-caracteres!!');
    const none = jwt.sign({ sub: '1' }, null, { algorithm: 'none' });
    const expired = jwt.sign({ sub: '1', exp: Math.floor(Date.now() / 1000) - 10 }, process.env.JWT_SECRET);
    for (const token of ['basura', forged, none, expired]) {
      const cookie = `animestack_session=${token}`;
      expect((await request(app).get('/api/anime/search?q=bebop').set('Cookie', cookie)).status).toBe(401);
      expect((await request(app).get('/api/anime/top').set('Cookie', cookie)).status).toBe(200);
    }
    expect(catalog.search).not.toHaveBeenCalled();
  });
});

describe('GET /api/anime/search (QA-03)', () => {
  it('devuelve lo que da el proveedor y pasa q recortada y la página', async () => {
    const res = await get('/api/anime/search?q=%20%20bebop%20&page=2');
    expect(res.status).toBe(200);
    expect(res.body.items[0].malId).toBe(1);
    expect(catalog.search).toHaveBeenCalledWith('bebop', 2);
  });

  it('página por defecto = 1', async () => {
    await get('/api/anime/search?q=bebop');
    expect(catalog.search).toHaveBeenCalledWith('bebop', 1);
  });

  it('sin resultados → 200 con lista vacía', async () => {
    catalog.search.mockResolvedValue(page([]));
    const res = await get('/api/anime/search?q=zzzzzz');
    expect(res.status).toBe(200);
    expect(res.body.items).toEqual([]);
  });

  it('caracteres especiales llegan tal cual al proveedor (sin romper la ruta)', async () => {
    const q = 'Re:Zero & 100% <b>';
    const res = await get(`/api/anime/search?q=${encodeURIComponent(q)}`);
    expect(res.status).toBe(200);
    expect(catalog.search).toHaveBeenCalledWith(q, 1);
  });

  it.each([
    ['sin q', '/api/anime/search', 'q'],
    ['q vacía', '/api/anime/search?q=', 'q'],
    ['q solo espacios', '/api/anime/search?q=%20%20%20', 'q'],
    ['q de 101 caracteres', `/api/anime/search?q=${'a'.repeat(101)}`, 'q'],
    ['página 0', '/api/anime/search?q=a&page=0', 'page'],
    ['página no numérica', '/api/anime/search?q=a&page=dos', 'page'],
    ['página > 1000', '/api/anime/search?q=a&page=1001', 'page'],
  ])('400 si %s', async (_, url, field) => {
    const res = await get(url);
    expect(res.status).toBe(400);
    expect(res.body.fields).toHaveProperty(field);
    expect(catalog.search).not.toHaveBeenCalled();
  });

  it('q repetida (?q=a&q=b) → 400, no 500', async () => {
    const res = await get('/api/anime/search?q=a&q=b');
    expect(res.status).toBe(400);
  });

  it.each([
    [429, 'proveedor saturado tras reintentos', new HttpError(502, 'El catálogo de anime no responde ahora mismo.'), 502],
    [503, 'cuota agotada', new HttpError(503, 'Se agotó la cuota mensual'), 503],
  ])('error del proveedor (%s, %s) se propaga con su estado', async (_, __, err, status) => {
    catalog.search.mockRejectedValue(err);
    const res = await get('/api/anime/search?q=bebop');
    expect(res.status).toBe(status);
    expect(res.body.error).toBe(err.message);
  });

  it('un error inesperado → 500 genérico sin filtrar detalles', async () => {
    catalog.search.mockRejectedValue(new Error('ECONNRESET secreto interno'));
    const res = await get('/api/anime/search?q=bebop');
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain('secreto');
  });
});

describe('temporada, top y detalle (QA-03)', () => {
  it('season y top pasan la página', async () => {
    expect((await get('/api/anime/season?page=3')).status).toBe(200);
    expect(catalog.seasonNow).toHaveBeenCalledWith(3);
    expect((await get('/api/anime/top')).status).toBe(200);
    expect(catalog.top).toHaveBeenCalledWith(1);
  });

  it('detalle envuelve el anime en { anime }', async () => {
    const res = await get('/api/anime/5114');
    expect(res.status).toBe(200);
    expect(res.body.anime.malId).toBe(5114);
    expect(catalog.detail).toHaveBeenCalledWith(5114);
  });

  it.each(['0', 'abc', '1e3', '-5', '1234567890'])('id inválido %s → 400', async (id) => {
    const res = await get(`/api/anime/${id}`);
    expect(res.status).toBe(400);
    expect(catalog.detail).not.toHaveBeenCalled();
  });

  it('anime inexistente → 404 con mensaje en español', async () => {
    catalog.detail.mockRejectedValue(new HttpError(404, 'No encontramos ese anime'));
    const res = await get('/api/anime/999999');
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('No encontramos ese anime');
  });

  it('proveedor caído en el detalle → 502', async () => {
    catalog.detail.mockRejectedValue(new HttpError(502, 'El catálogo de anime no responde ahora mismo.'));
    expect((await get('/api/anime/5114')).status).toBe(502);
  });

  it('noticias de un anime: { items } y 400 con id inválido', async () => {
    news.getAnimeNews.mockResolvedValue([{ title: 'n' }]);
    const res = await get('/api/anime/21/news');
    expect(res.status).toBe(200);
    expect(res.body.items).toEqual([{ title: 'n' }]);
    expect(news.getAnimeNews).toHaveBeenCalledWith(21);
    expect((await get('/api/anime/x/news')).status).toBe(400);
  });
});
