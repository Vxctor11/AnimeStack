import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import { HttpError } from '../src/errors.js';
import { useTestDb } from './helpers/testDb.js';
import { newUser } from './helpers/users.js';

vi.mock('../src/services/news.js', async (importOriginal) => ({
  ...(await importOriginal()),
  news: { getFeed: vi.fn(), getAnimeNews: vi.fn() },
}));

const { app } = await import('../src/app.js');
const { news } = await import('../src/services/news.js');

const feed = (n) => Array.from({ length: n }, (_, i) => ({ title: `Noticia ${i + 1}` }));
useTestDb();

let agent;
const get = (url) => agent.get(url);

beforeEach(async () => {
  agent = await newUser(app);
  vi.resetAllMocks();
  news.getFeed.mockResolvedValue(feed(45));
});

describe('GET /api/news (QA-03)', () => {
  it('pagina de 20 en 20', async () => {
    const res = await get('/api/news');
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(20);
    expect(res.body.items[0].title).toBe('Noticia 1');
    expect(res.body.pagination).toEqual({ page: 1, lastPage: 3, hasNextPage: true });
  });

  it('la última página trae el resto y no tiene siguiente', async () => {
    const res = await get('/api/news?page=3');
    expect(res.body.items.map((n) => n.title)).toEqual(feed(45).slice(40).map((n) => n.title));
    expect(res.body.pagination).toEqual({ page: 3, lastPage: 3, hasNextPage: false });
  });

  it('una página más allá de la última → 200 vacío (no error)', async () => {
    const res = await get('/api/news?page=9');
    expect(res.status).toBe(200);
    expect(res.body.items).toEqual([]);
    expect(res.body.pagination.lastPage).toBe(3);
  });

  it('feed vacío → lastPage 1 y lista vacía', async () => {
    news.getFeed.mockResolvedValue([]);
    const res = await get('/api/news');
    expect(res.body).toEqual({ items: [], pagination: { page: 1, lastPage: 1, hasNextPage: false } });
  });

  it('exactamente 20 noticias → una sola página', async () => {
    news.getFeed.mockResolvedValue(feed(20));
    const res = await get('/api/news');
    expect(res.body.pagination).toEqual({ page: 1, lastPage: 1, hasNextPage: false });
  });

  it.each(['0', '-1', 'x', '1.5'])('page=%s → 400', async (p) => {
    expect((await get(`/api/news?page=${p}`)).status).toBe(400);
    expect(news.getFeed).not.toHaveBeenCalled();
  });

  it('ANN caído → 502 con el mensaje del servicio', async () => {
    news.getFeed.mockRejectedValue(new HttpError(502, 'Las noticias no están disponibles ahora mismo.'));
    const res = await get('/api/news');
    expect(res.status).toBe(502);
    expect(res.body.error).toMatch(/noticias/i);
  });

  // Abierta para visitantes desde BACK-22 (C-10): la misma respuesta que con sesión.
  it('sin sesión → 200 como visitante, igual que con sesión', async () => {
    const anon = await request(app).get('/api/news?page=2');
    expect(anon.status).toBe(200);
    expect(anon.body).toEqual((await get('/api/news?page=2')).body);
  });
});
