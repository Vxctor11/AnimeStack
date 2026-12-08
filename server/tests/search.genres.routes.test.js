// QA-33: filtro por géneros en GET /api/anime/search (contrato C-16; BACK-28).
// Validación (q o genres, lista fija, máximo 3, sin repetir, mayúsculas), paso de los géneros al
// proveedor, 501 por HTTP con jikan/rapidapi, fixture con lógica Y y cupo de visitante por IP.
// El catálogo es un delegado que cambia de proveedor por caso; no sale nada a la red.
import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { createFixtureProvider } from '../src/services/catalog/fixture.js';
import { createJikanProvider } from '../src/services/catalog/jikan.js';
import { createRapidApiProvider } from '../src/services/catalog/rapidapi.js';
import { useTestDb } from './helpers/testDb.js';
import { newUser } from './helpers/users.js';
import { es } from '../src/i18n/es.js';
import { en } from '../src/i18n/en.js';

vi.mock('../src/services/catalog/index.js', async () => {
  const { createFixtureProvider: fixture } = await import('../src/services/catalog/fixture.js');
  const state = { provider: fixture() };
  const delegate = (name) => (...args) => state.provider[name](...args);
  return {
    __state: state,
    catalog: { search: delegate('search'), seasonNow: delegate('seasonNow'), top: delegate('top'), detail: delegate('detail'), recommendations: delegate('recommendations'), clearCache: () => {} },
  };
});
vi.mock('../src/services/news.js', async (importOriginal) => ({
  ...(await importOriginal()),
  news: { getFeed: vi.fn(), getAnimeNews: vi.fn() },
}));

const { app } = await import('../src/app.js');
const { __state } = await import('../src/services/catalog/index.js');

useTestDb();

let agent;
const get = (url, lang) => {
  const req = agent ? agent.get(url) : request(app).get(url);
  return lang ? req.set('Accept-Language', lang) : req;
};
const ids = (res) => res.body.items.map((a) => a.malId).sort((a, b) => a - b);

beforeEach(async () => {
  __state.provider = createFixtureProvider();
  agent = await newUser(app);
});

describe('validación de q o genres (C-16)', () => {
  it.each([
    ['sin q ni genres', '/api/anime/search'],
    ['genres vacío y sin q', '/api/anime/search?genres='],
    ['genres solo con espacios', '/api/anime/search?genres=%20%20'],
    ['q vacía y genres vacío', '/api/anime/search?q=&genres='],
  ])('400 validation.search.required si %s', async (_, url) => {
    const res = await get(url, 'en');
    expect(res.status).toBe(400);
    // El error general es «Check the information…»; el motivo va en fields.q.
    expect(res.body.fields.q).toBe(en['validation.search.required']);
  });

  it('solo géneros, sin texto: 200 y se pasan al proveedor', async () => {
    const spy = vi.spyOn(__state.provider, 'search');
    const res = await get('/api/anime/search?genres=Action');
    expect(res.status).toBe(200);
    expect(spy).toHaveBeenCalledWith('', 1, ['Action']);
  });

  it('q sin géneros sigue llamando como antes: search(q, page), sin tercer argumento', async () => {
    const spy = vi.spyOn(__state.provider, 'search');
    const res = await get('/api/anime/search?q=bebop&page=2');
    expect(res.status).toBe(200);
    expect(spy).toHaveBeenCalledWith('bebop', 2);
  });

  it('q y genres juntos: se pasan los dos', async () => {
    const spy = vi.spyOn(__state.provider, 'search');
    await get('/api/anime/search?q=bebop&genres=Action,Sci-Fi');
    expect(spy).toHaveBeenCalledWith('bebop', 1, ['Action', 'Sci-Fi']);
  });
});

describe('validación de genres (C-16)', () => {
  it.each([
    ['género desconocido', '/api/anime/search?q=a&genres=Foo'],
    ['Hentai (fuera de la lista)', '/api/anime/search?q=a&genres=Hentai'],
    ['más de 3', '/api/anime/search?q=a&genres=Action,Comedy,Drama,Fantasy'],
    ['repetidos exactos', '/api/anime/search?q=a&genres=Action,Action'],
    ['repetidos con otra mayúscula', '/api/anime/search?q=a&genres=action,ACTION'],
    ['vacío en la lista (coma final)', '/api/anime/search?q=a&genres=Action,'],
    ['parámetro repetido', '/api/anime/search?q=a&genres=Action&genres=Drama'],
  ])('400 validation.search.genres: %s', async (_, url) => {
    const res = await get(url, 'es');
    expect(res.status).toBe(400);
    expect(res.body.fields.genres).toBe(es['validation.search.genres']);
  });

  it('no llega a llamar al proveedor cuando falla la validación', async () => {
    const spy = vi.spyOn(__state.provider, 'search');
    await get('/api/anime/search?q=a&genres=Hentai');
    expect(spy).not.toHaveBeenCalled();
  });

  it('las mayúsculas se normalizan al nombre exacto antes de llegar al proveedor', async () => {
    const spy = vi.spyOn(__state.provider, 'search');
    const res = await get('/api/anime/search?genres=action,SCI-FI,slice%20of%20life');
    expect(res.status).toBe(200);
    expect(spy).toHaveBeenCalledWith('', 1, ['Action', 'Sci-Fi', 'Slice of Life']);
  });

  it('los 18 géneros de la lista son válidos (un género por petición)', async () => {
    const list = ['Action', 'Adventure', 'Comedy', 'Drama', 'Ecchi', 'Fantasy', 'Horror', 'Mahou Shoujo', 'Mecha',
      'Music', 'Mystery', 'Psychological', 'Romance', 'Sci-Fi', 'Slice of Life', 'Sports', 'Supernatural', 'Thriller'];
    for (const g of list) {
      const res = await get(`/api/anime/search?genres=${encodeURIComponent(g)}`);
      expect(res.status, g).toBe(200);
    }
  });
});

describe('fixture: lógica Y (C-16)', () => {
  it('Action → 1, 21, 5114', async () => {
    expect(ids(await get('/api/anime/search?genres=Action'))).toEqual([1, 21, 5114]);
  });
  it('Action,Adventure → 21, 5114', async () => {
    expect(ids(await get('/api/anime/search?genres=Action,Adventure'))).toEqual([21, 5114]);
  });
  it('Action,Drama → 5114', async () => {
    expect(ids(await get('/api/anime/search?genres=Action,Drama'))).toEqual([5114]);
  });
  it('Mecha → ninguno', async () => {
    const res = await get('/api/anime/search?genres=Mecha');
    expect(res.status).toBe(200);
    expect(res.body.items).toEqual([]);
  });
  it('Hentai no aparece aunque el fixture lo tenga (la validación lo corta antes)', async () => {
    expect((await get('/api/anime/search?genres=Hentai')).status).toBe(400);
  });
  it('q y género: solo lo que cumple las dos cosas', async () => {
    expect(ids(await get('/api/anime/search?q=fullmetal&genres=Drama'))).toEqual([5114]);
    expect((await get('/api/anime/search?q=fullmetal&genres=Mecha')).body.items).toEqual([]);
  });
  it('la respuesta tiene la misma forma que la búsqueda de siempre (items y paginación)', async () => {
    const res = await get('/api/anime/search?genres=Action');
    expect(res.body.pagination).toEqual({ page: 1, lastPage: 1, hasNextPage: false });
  });
});

describe('proveedores sin filtro por género: 501 por HTTP', () => {
  it('jikan con genres → 501 search.genresUnavailable (en y es)', async () => {
    __state.provider = createJikanProvider({ fetchImpl: vi.fn(), sleep: async () => {}, now: () => Date.now() });
    const res = await get('/api/anime/search?genres=Action', 'en');
    expect(res.status).toBe(501);
    expect(res.body.error).toBe(en['search.genresUnavailable']);
    const esRes = await get('/api/anime/search?genres=Action', 'es');
    expect(esRes.body.error).toBe(es['search.genresUnavailable']);
  });

  it('jikan con q sin géneros sigue funcionando (no es 501)', async () => {
    const fetchImpl = vi.fn(async () => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => ({ data: [], pagination: {} }) }));
    __state.provider = createJikanProvider({ fetchImpl, sleep: async () => {}, now: () => Date.now() });
    const res = await get('/api/anime/search?q=bebop');
    expect(res.status).toBe(200);
  });

  it('rapidapi con genres → 501 y no hace ninguna petición', async () => {
    const fetchImpl = vi.fn();
    __state.provider = createRapidApiProvider({ host: 'example.test', key: 'k', fetchImpl, sleep: async () => {}, now: () => Date.now() });
    const res = await get('/api/anime/search?q=bebop&genres=Drama', 'es');
    expect(res.status).toBe(501);
    expect(res.body.error).toBe(es['search.genresUnavailable']);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

// Con los límites activos, el visitante tiene 60 peticiones por hora y IP (C-10/C-11). Un filtro por
// géneros gasta ese mismo cupo que una búsqueda por texto. Va al final: los contadores viven en memoria.
describe('visitante: el filtro usa el cupo por IP de la búsqueda (C-11, C-16)', () => {
  beforeAll(() => {
    app.set('enableRateLimits', true);
  });
  afterAll(() => {
    app.set('enableRateLimits', false);
  });

  it('sin sesión: 60 búsquedas con géneros pasan y la 61.ª da 429 limit.catalog, también la búsqueda por texto', async () => {
    const anon = () => request(app).get('/api/anime/search?genres=Action').set('Accept-Language', 'en');
    for (let i = 0; i < 60; i++) expect((await anon()).status, `petición ${i + 1}`).toBe(200);
    const blocked = await anon();
    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toBe(en['limit.catalog']);
    // La búsqueda por texto comparte el mismo cupo de visitante.
    expect((await request(app).get('/api/anime/search?q=bebop')).status).toBe(429);
  });
});
