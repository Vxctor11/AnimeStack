// BACK-34: catálogo con filtros y orden, GET /api/anime/browse (C-18).
import { describe, it, expect, vi, beforeEach, beforeAll, afterAll } from 'vitest';
import { createFixtureProvider } from '../src/services/catalog/fixture.js';
import { createAniListProvider, browseVariables } from '../src/services/catalog/anilist.js';
import { createJikanProvider } from '../src/services/catalog/jikan.js';
import { createRapidApiProvider } from '../src/services/catalog/rapidapi.js';

const { catalog } = vi.hoisted(() => ({ catalog: {} }));
vi.mock('../src/services/catalog/index.js', () => ({ catalog }));
import request from 'supertest';
import { app } from '../src/app.js';
import { es } from '../src/i18n/es.js';
import { en } from '../src/i18n/en.js';

const get = (qs, lang = 'es') => request(app).get(`/api/anime/browse?${qs}`).set('Accept-Language', lang);

// ---------- Validación y ruta ----------

describe('GET /api/anime/browse: ruta y validación', () => {
  beforeEach(() => {
    for (const k of Object.keys(catalog)) delete catalog[k];
    catalog.browse = vi.fn().mockResolvedValue({ items: [], pagination: { page: 1, lastPage: null, hasNextPage: false } });
    catalog.detail = vi.fn();
  });

  it('sin parámetros: popularidad, página 1, sin filtros; abierta a visitantes y antes que /:malId', async () => {
    const res = await get('');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ items: [], pagination: { page: 1, lastPage: null, hasNextPage: false } });
    expect(catalog.browse).toHaveBeenCalledWith({ sort: 'popularity', genres: [] }, 1);
    expect(catalog.detail).not.toHaveBeenCalled();
  });

  it('normaliza valores (mayúsculas, espacios, vacíos) y pasa todo al proveedor', async () => {
    const year = new Date().getUTCFullYear();
    await get(`sort=SCORE&genres=action,%20Sci-fi&format=Movie&status=FINISHED&year=${year}&page=3&otro=1`);
    expect(catalog.browse).toHaveBeenCalledWith({ sort: 'score', genres: ['Action', 'Sci-Fi'], format: 'movie', status: 'finished', year }, 3);
    catalog.browse.mockClear();
    await get('sort=&genres=&format=&status=&year=');
    expect(catalog.browse).toHaveBeenCalledWith({ sort: 'popularity', genres: [] }, 1);
  });

  it.each([
    ['sort=nope', 'sort', 'validation.browse.sort'],
    ['sort=a&sort=b', 'sort', 'validation.browse.sort'],
    ['format=film', 'format', 'validation.browse.format'],
    ['status=done', 'status', 'validation.browse.status'],
    ['year=1959', 'year', 'validation.browse.year'],
    ['year=abc', 'year', 'validation.browse.year'],
    ['year=20.5', 'year', 'validation.browse.year'],
    ['year=2020abc', 'year', 'validation.browse.year'],
    [`year=${new Date().getUTCFullYear() + 3}`, 'year', 'validation.browse.year'],
    ['genres=Nope', 'genres', 'validation.search.genres'],
    ['genres=Action,Action', 'genres', 'validation.search.genres'],
    ['genres=Action,Drama,Comedy,Fantasy', 'genres', 'validation.search.genres'],
    ['genres=Hentai', 'genres', 'validation.search.genres'],
  ])('%s → 400 con la clave traducida en es y en', async (qs, field, key) => {
    const resEs = await get(qs);
    expect(resEs.status).toBe(400);
    expect(resEs.body.fields[field]).toBe(es[key]);
    expect((await get(qs, 'en-US')).body.fields[field]).toBe(en[key]);
    expect(catalog.browse).not.toHaveBeenCalled();
  });

  it('año en los límites: 1960 y año actual + 2 valen', async () => {
    expect((await get('year=1960')).status).toBe(200);
    expect((await get(`year=${new Date().getUTCFullYear() + 2}`)).status).toBe(200);
  });

  it('página inválida → 400', async () => {
    expect((await get('page=0')).status).toBe(400);
  });

  it('proveedor sin browse → 501 browse.unavailable', async () => {
    delete catalog.browse;
    const res = await get('sort=score');
    expect(res.status).toBe(501);
    expect(res.body.error).toBe(es['browse.unavailable']);
    expect((await get('', 'en')).body.error).toBe(en['browse.unavailable']);
  });

  it('las claves nuevas existen en es y en', () => {
    for (const key of ['validation.browse.sort', 'validation.browse.format', 'validation.browse.status', 'validation.browse.year', 'browse.unavailable']) {
      expect(es[key], key).toBeTruthy();
      expect(en[key], key).toBeTruthy();
    }
  });
});

// ---------- AniList ----------

describe('anilist.browse', () => {
  function provider(media = []) {
    const calls = [];
    const fetchImpl = async (url, init) => {
      calls.push(JSON.parse(init.body));
      return { ok: true, json: async () => ({ data: { Page: { media, pageInfo: { hasNextPage: true } } } }) };
    };
    // Reloj falso: la cola de AniList espera 2 s entre consultas y `sleep` lo adelanta sin esperar.
    let clock = 1_000_000;
    const sleep = async (ms) => {
      clock += ms;
    };
    return { calls, p: createAniListProvider({ fetchImpl, sleep, now: () => clock }) };
  }

  it('sin filtros: solo page y sort (nada de null: AniList los tomaría como filtro)', () => {
    expect(browseVariables({}, 1)).toEqual({ page: 1, sort: ['POPULARITY_DESC'] });
  });

  it.each([
    [{ sort: 'popularity' }, { sort: ['POPULARITY_DESC'] }],
    [{ sort: 'score' }, { sort: ['SCORE_DESC'] }],
    [{ sort: 'title' }, { sort: ['TITLE_ROMAJI'] }],
    [{ sort: 'recent' }, { sort: ['START_DATE_DESC'], statusNot: 'NOT_YET_RELEASED', startAfter: 19600000 }],
    [{ sort: 'recent', status: 'upcoming' }, { sort: ['START_DATE_DESC'], status: 'NOT_YET_RELEASED', startAfter: 19600000 }],
    [{ sort: 'recent', status: 'finished' }, { sort: ['START_DATE_DESC'], status: 'FINISHED', startAfter: 19600000 }],
    [{ format: 'tv' }, { format: 'TV' }],
    [{ format: 'movie' }, { format: 'MOVIE' }],
    [{ format: 'ova' }, { format: 'OVA' }],
    [{ format: 'ona' }, { format: 'ONA' }],
    [{ format: 'special' }, { format: 'SPECIAL' }],
    [{ status: 'airing' }, { status: 'RELEASING' }],
    [{ status: 'finished' }, { status: 'FINISHED' }],
    [{ status: 'upcoming' }, { status: 'NOT_YET_RELEASED' }],
    [{ year: 2023 }, { startDate: '2023%' }],
    [{ genres: ['Drama', 'Action'] }, { genres: ['Action', 'Drama'] }],
  ])('%j → variables de AniList', (filters, expected) => {
    const { page, sort, ...rest } = browseVariables(filters, 4);
    expect(page).toBe(4);
    expect({ sort, ...rest }).toEqual({ sort: ['POPULARITY_DESC'], ...expected });
  });

  it('el texto de la consulta es fijo, con LIST_ARGS, y los filtros van solo en variables', async () => {
    const { p, calls } = provider();
    await p.browse({ sort: 'score', genres: ['Action'], format: 'tv', year: 2020 }, 2);
    await p.browse({ sort: 'recent' }, 1);
    expect(calls[0].query).toBe(calls[1].query);
    expect(calls[0].query).toMatch(/type: ANIME, isAdult: false/);
    expect(calls[0].query).toMatch(/genre_in: \$genres/);
    expect(calls[0].query).not.toMatch(/Action|2020|SCORE_DESC/);
    expect(calls[0].variables).toEqual({ page: 2, sort: ['SCORE_DESC'], genres: ['Action'], format: 'TV', startDate: '2020%' });
  });

  it('devuelve items y paginación como /search; descarta los que no tienen idMal', async () => {
    const { p } = provider([
      { idMal: 5, title: { romaji: 'Uno' }, format: 'TV', status: 'FINISHED', averageScore: 80 },
      { idMal: null, title: { romaji: 'Sin id' } },
    ]);
    const res = await p.browse({}, 1);
    expect(res.items.map((i) => i.malId)).toEqual([5]);
    expect(res.items[0]).toMatchObject({ title: 'Uno', type: 'TV', score: 8, airingStatus: 'finished' });
    expect(res.pagination).toEqual({ page: 1, lastPage: null, hasNextPage: true });
  });

  it('caché con clave normalizada: el orden de los géneros y las mayúsculas del filtro no repiten la consulta', async () => {
    const { p, calls } = provider();
    await p.browse({ genres: ['Drama', 'Action'], sort: 'score' }, 1);
    await p.browse({ genres: ['Action', 'Drama'], sort: 'score' }, 1);
    expect(calls).toHaveLength(1);
    await p.browse({ genres: ['Action', 'Drama'], sort: 'score' }, 2); // otra página
    await p.browse({ genres: ['Action', 'Drama'], sort: 'recent' }, 1); // otro orden
    await p.browse({ genres: ['Action', 'Drama'], sort: 'score', year: 2020 }, 1); // otro año
    expect(calls).toHaveLength(4);
  });
});

// ---------- Fixture ----------

describe('fixture.browse', () => {
  const f = createFixtureProvider();
  const ids = async (filters, page = 1) => (await f.browse(filters, page)).items.map((i) => i.malId);
  const thisYear = new Date().getUTCFullYear();

  it('hay al menos un anime por cada tipo y por cada estado, y años distintos', async () => {
    for (const format of ['tv', 'movie', 'ova', 'ona', 'special']) expect((await ids({ format })).length, format).toBeGreaterThan(0);
    for (const status of ['airing', 'finished', 'upcoming']) expect((await ids({ status })).length, status).toBeGreaterThan(0);
    const all = (await f.browse({}, 1)).items;
    expect(new Set(all.map((i) => i.year)).size).toBeGreaterThanOrEqual(2);
  });

  it('cada orden', async () => {
    expect(await ids({ sort: 'popularity' })).toEqual([5114, 21, 1, 9001, 9003, 9002, 9004, 9005]);
    expect(await ids({ sort: 'score' })).toEqual([5114, 9001, 1, 21, 9003, 9002, 9004, 9005]);
    expect((await ids({ sort: 'title' }))[0]).toBe(9001); // Browse Movie, antes que Cowboy Bebop
    const recent = await ids({ sort: 'recent' });
    expect(recent[0]).toBe(9003); // este año; el próximamente (9005, año que viene) no sale sin status
    expect(recent).not.toContain(9005);
    expect(await ids({ sort: 'recent', status: 'upcoming' })).toContain(9005);
  });

  it('filtros: tipo, estado, año y género con lógica Y', async () => {
    expect(await ids({ format: 'movie' })).toEqual([9001]);
    expect(await ids({ status: 'airing' })).toEqual([21, 9003]);
    expect(await ids({ year: thisYear })).toEqual([9003]);
    expect(await ids({ year: 2009 })).toEqual([5114, 9004]);
    expect(await ids({ genres: ['Comedy'] })).toEqual([9003, 9004]);
    expect(await ids({ genres: ['Comedy', 'Slice of Life'] })).toEqual([9003]);
    expect(await ids({ genres: ['Mecha'] })).toEqual([]);
    expect(await ids({ format: 'tv', status: 'finished', genres: ['Action'] })).toEqual([1]);
  });

  it('segunda página vacía; los extras tienen ficha; el adulto no sale', async () => {
    expect(await ids({}, 2)).toEqual([]);
    expect((await f.detail(9001)).type).toBe('Movie');
    expect(await ids({})).not.toContain(99001);
  });

  it('no cambia lo que ya ven los E2E: temporada, top y búsqueda siguen con los tres de siempre', async () => {
    expect((await f.seasonNow()).items.map((i) => i.malId)).toEqual([1, 21, 5114]);
    expect((await f.top()).items.map((i) => i.malId)).toEqual([1, 21, 5114]);
    expect((await f.search('a')).items.every((i) => [1, 21, 5114].includes(i.malId))).toBe(true);
  });
});

// ---------- Jikan y RapidAPI ----------

describe('jikan y rapidapi no tienen browse', () => {
  it('no implementan el método (la ruta responde 501)', () => {
    expect(createJikanProvider({ fetchImpl: async () => ({}) }).browse).toBeUndefined();
    expect(createRapidApiProvider({ host: 'h', key: 'k', fetchImpl: async () => ({}) }).browse).toBeUndefined();
  });
});

// ---------- Huecos de cobertura (QA-35 · C-18) ----------

import { app as limitedApp } from '../src/app.js';

describe('C-18: casos que faltaban', () => {
  beforeEach(() => {
    catalog.browse = vi.fn().mockResolvedValue({ items: [], pagination: { page: 1, lastPage: null, hasNextPage: false } });
  });

  it('sort=recent con status=airing: RELEASING y fecha mínima, sin statusNot (solo se quita lo no estrenado sin estado)', () => {
    expect(browseVariables({ sort: 'recent', status: 'airing' }, 1)).toEqual({
      page: 1,
      sort: ['START_DATE_DESC'],
      status: 'RELEASING',
      startAfter: 19600000,
    });
  });

  it('la clave de caché distingue formato y estado (misma búsqueda con otro tipo no reutiliza la respuesta)', async () => {
    const calls = [];
    const fetchImpl = async (url, init) => {
      calls.push(JSON.parse(init.body));
      return { ok: true, json: async () => ({ data: { Page: { media: [], pageInfo: { hasNextPage: false } } } }) };
    };
    let clock = 1_000_000;
    const p = createAniListProvider({ fetchImpl, sleep: async (ms) => { clock += ms; }, now: () => clock });
    await p.browse({ format: 'tv' }, 1);
    await p.browse({ format: 'movie' }, 1);
    await p.browse({ status: 'airing' }, 1);
    await p.browse({ status: 'finished' }, 1);
    await p.browse({ status: 'finished' }, 1); // repetida: sale de caché
    expect(calls).toHaveLength(4);
  });

  it('page=1001 → 400 (el máximo es 1000), con el campo page', async () => {
    const res = await get('page=1001');
    expect(res.status).toBe(400);
    expect(res.body.fields).toHaveProperty('page');
    expect(catalog.browse).not.toHaveBeenCalled();
  });
});

describe('C-18: visitante con el cupo por IP de catálogo (60/h)', () => {
  beforeAll(() => {
    limitedApp.set('enableRateLimits', true);
  });
  afterAll(() => {
    limitedApp.set('enableRateLimits', false);
  });

  it('sin sesión: 60 peticiones a browse pasan y la 61.ª da 429 con limit.catalog', async () => {
    catalog.browse = vi.fn().mockResolvedValue({ items: [], pagination: { page: 1, lastPage: null, hasNextPage: false } });
    for (let i = 0; i < 60; i++) {
      const ok = await request(limitedApp).get('/api/anime/browse?sort=score');
      expect(ok.status, `petición ${i + 1}`).toBe(200);
    }
    const blocked = await request(limitedApp).get('/api/anime/browse?sort=score').set('Accept-Language', 'en');
    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toBe(en['limit.catalog']);
  });
});
