// QA-26: límites del catálogo con y sin sesión (contrato C-10; BACK-22).
// Con sesión: catalogLimiter, 60/min por usuario. Visitante: 60/hora por IP (clave ip:<ip>), con
// limit.catalog. Los cupos no se mezclan. Los contadores viven en memoria y todo sale de la misma
// IP: los casos van EN ORDEN y cada uno cuenta con lo que gastó el anterior (vitest aísla el archivo).
import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { animeDetail } from './helpers/fixtures.js';
import { useTestDb } from './helpers/testDb.js';
import { newUser } from './helpers/users.js';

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
const { es } = await import('../src/i18n/es.js');
const { en } = await import('../src/i18n/en.js');

// La base se vacía antes de cada caso: los usuarios se crean dentro de cada uno.
useTestDb();

const page = { items: [], pagination: { page: 1, lastPage: 1, hasNextPage: false } };
catalog.top.mockResolvedValue(page);
catalog.seasonNow.mockResolvedValue(page);
catalog.search.mockResolvedValue(page);
catalog.detail.mockResolvedValue(animeDetail());
news.getFeed.mockResolvedValue([]);
news.getAnimeNews.mockResolvedValue([]);

// Con llaves: beforeAll toma una función devuelta como limpieza, y app.set() devuelve la app.
beforeAll(() => {
  app.set('enableRateLimits', true);
});
afterAll(() => {
  app.set('enableRateLimits', false);
});

// El registro tiene su propio límite: no debe gastar nada de lo que se mide aquí.
async function userWithoutLimits(name) {
  app.set('enableRateLimits', false);
  try {
    return await newUser(app, name);
  } finally {
    app.set('enableRateLimits', true);
  }
}

const anon = (url, lang) => {
  const req = request(app).get(url);
  return lang ? req.set('Accept-Language', lang) : req;
};

async function statuses(n, fn) {
  const out = [];
  for (let i = 0; i < n; i++) out.push((await fn(i)).status);
  return out;
}

describe('límites del catálogo con y sin sesión (C-10)', () => {
  it('1) con sesión: 60 por minuto por usuario; la 61.ª → 429 limit.catalog', async () => {
    const agent = await userWithoutLimits('uno');
    const s = await statuses(60, (i) => agent.get(i % 2 ? '/api/anime/top' : '/api/anime/5114'));
    expect(s.every((x) => x === 200), `estados: ${s}`).toBe(true);
    const blocked = await agent.get('/api/anime/top');
    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toBe(es['limit.catalog']);
  });

  it('2) lo que gastaron los usuarios no cuenta para el visitante de la misma IP: tiene sus 60', async () => {
    // Las 61 peticiones del caso 1 salieron de esta IP con sesión.
    // Desde BACK-23 (C-11) la búsqueda también es abierta y gasta este mismo cupo.
    const urls = ['/api/anime/season', '/api/anime/top', '/api/anime/5114', '/api/anime/5114/news', '/api/news', '/api/anime/search?q=bebop'];
    const s = await statuses(60, (i) => anon(urls[i % urls.length]));
    expect(s.every((x) => x === 200), `estados: ${s}`).toBe(true);
  });

  it('3) visitante: la 61.ª en la hora → 429 con limit.catalog en es y en', async () => {
    const blocked = await anon('/api/anime/top');
    expect(blocked.status).toBe(429);
    expect(blocked.body).toEqual({ error: es['limit.catalog'] });
    const blockedEn = await anon('/api/anime/5114', 'en');
    expect(blockedEn.status).toBe(429);
    expect(blockedEn.body).toEqual({ error: en['limit.catalog'] });
    expect(blockedEn.headers['content-language']).toBe('en');
  });

  it('4) el cupo de visitante es uno para catálogo y noticias: /api/news también da 429', async () => {
    expect((await anon('/api/news')).status).toBe(429);
    expect((await anon('/api/anime/5114/news')).status).toBe(429);
  });

  it('5) con la IP agotada para visitantes, un usuario con sesión de esa IP sigue entrando', async () => {
    // useTestDb vacía la base (TRUNCATE reinicia los id): sin un usuario antes, «dos» tendría el id 1,
    // el mismo cupo user:1 que agotó «uno» en el caso 1.
    await userWithoutLimits('relleno');
    const agent = await userWithoutLimits('dos');
    const s = await statuses(10, () => agent.get('/api/anime/top'));
    expect(s.every((x) => x === 200), `estados: ${s}`).toBe(true);
    expect((await agent.get('/api/anime/search?q=bebop')).status).toBe(200);
  });

  it('6) una cookie que no vale cuenta como visitante: también 429', async () => {
    const res = await request(app).get('/api/anime/top').set('Cookie', 'animestack_session=basura');
    expect(res.status).toBe(429);
  });

  it('7) la búsqueda sin sesión es del mismo cupo (C-11): con la IP agotada → 429 sin llamar al proveedor', async () => {
    const calls = catalog.search.mock.calls.length;
    const res = await anon('/api/anime/search?q=bebop', 'en');
    expect(res.status).toBe(429);
    expect(res.body).toEqual({ error: en['limit.catalog'] });
    // Una búsqueda inválida tampoco llega a validarse: el límite va antes.
    expect((await anon('/api/anime/search?q=')).status).toBe(429);
    expect(catalog.search.mock.calls.length).toBe(calls);
  });
});
