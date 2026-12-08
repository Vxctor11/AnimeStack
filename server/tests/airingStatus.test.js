// QA-21: estado de emisión del catálogo (contrato C-6, PLAN-R6 §1; BACK-19).
// airingStatus: 'airing' | 'finished' | 'upcoming' | null, en el resumen y en el detalle de los
// tres proveedores. Un estado desconocido o ausente → null. `airing` (booleano) se mantiene.
import request from 'supertest';
import { describe, it, expect, vi } from 'vitest';
import * as jikan from '../src/services/catalog/jikan.js';
import * as rapidapi from '../src/services/catalog/rapidapi.js';
import { createFixtureProvider } from '../src/services/catalog/fixture.js';
import { useTestDb } from './helpers/testDb.js';
import { newUser } from './helpers/users.js';
import { animeFixture } from './helpers/fixtures.js';

// La API completa con el catálogo `fixture` (el mismo que usa el E2E).
vi.mock('../src/services/catalog/index.js', async () => {
  const { createFixtureProvider: create } = await import('../src/services/catalog/fixture.js');
  return { catalog: create() };
});
const { app } = await import('../src/app.js');

useTestDb();

const STATUSES = ['airing', 'finished', 'upcoming'];
// Valores raros: mayúsculas, espacios, el formato del otro proveedor y nombres heredados de Object.
const ODD = ['', ' ', 'Airing', 'currently airing', 'CURRENTLY_AIRING', 'Hiatus', 'Discontinued', 'toString', 'constructor', '__proto__', 0, 1, true, {}];

const jsonResponse = (body, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: () => null },
  json: async () => body,
});
const clock = () => {
  let t = Date.UTC(2026, 11, 4);
  return { now: () => t, sleep: async (ms) => { t += ms; } };
};

describe('Jikan', () => {
  it.each([
    ['Currently Airing', 'airing', true],
    ['Finished Airing', 'finished', false],
    ['Not yet aired', 'upcoming', false],
  ])('status %j → %s, en el resumen y en el detalle (airing sigue igual)', (status, expected, airing) => {
    const raw = animeFixture({ status, airing });
    expect(jikan.toAnimeSummary(raw)).toMatchObject({ airingStatus: expected, airing });
    expect(jikan.toAnimeDetail(raw)).toMatchObject({ airingStatus: expected, airing, status });
  });

  it.each([...ODD, 'currently_airing', 'finished_airing', 'not_yet_aired', null, undefined])('status %j → null', (status) => {
    const raw = animeFixture({ status });
    expect(jikan.toAnimeSummary(raw).airingStatus).toBeNull();
    expect(jikan.toAnimeDetail(raw).airingStatus).toBeNull();
  });

  it('sin la clave status → null', () => {
    const raw = animeFixture();
    delete raw.status;
    expect(jikan.toAnimeSummary(raw).airingStatus).toBeNull();
  });

  it('las listas (temporada) y la ficha del proveedor llevan airingStatus', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          data: [
            animeFixture({ mal_id: 1, status: 'Finished Airing' }),
            animeFixture({ mal_id: 2, status: 'Currently Airing', airing: true }),
            animeFixture({ mal_id: 3, status: 'Not yet aired' }),
            animeFixture({ mal_id: 4, status: 'Algo nuevo' }),
          ],
          pagination: { current_page: 1, last_visible_page: 1, has_next_page: false },
        }),
      )
      .mockResolvedValueOnce(jsonResponse({ data: animeFixture({ mal_id: 3, status: 'Not yet aired' }) }));
    const provider = jikan.createJikanProvider({ fetchImpl, ...clock() });
    const page = await provider.seasonNow(1);
    expect(page.items.map((a) => [a.malId, a.airingStatus])).toEqual([
      [1, 'finished'],
      [2, 'airing'],
      [3, 'upcoming'],
      [4, null],
    ]);
    expect((await provider.detail(3)).airingStatus).toBe('upcoming');
  });
});

describe('RapidAPI', () => {
  const rapidAnime = (overrides = {}) => ({
    anime_id: 5114,
    title: 'Fullmetal Alchemist: Brotherhood',
    title_english: 'Fullmetal Alchemist: Brotherhood',
    image: 'https://cdn.myanimelist.net/images/anime/1208/94745l.jpg',
    type: 'tv',
    status: 'finished_airing',
    episodes: 64,
    start_date: '2009-04-05',
    season: 'spring 2009',
    score: 9.11,
    genres: ['Action'],
    nsfw: false,
    ...overrides,
  });

  it.each([
    ['currently_airing', 'airing', true, 'Currently Airing'],
    ['finished_airing', 'finished', false, 'Finished Airing'],
    ['not_yet_aired', 'upcoming', false, 'Not yet aired'],
  ])('status %j → %s, en el resumen y en el detalle (airing y status de texto siguen igual)', (status, expected, airing, text) => {
    const raw = rapidAnime({ status });
    expect(rapidapi.toAnimeSummary(raw)).toMatchObject({ airingStatus: expected, airing });
    expect(rapidapi.toAnimeDetail(raw)).toMatchObject({ airingStatus: expected, airing, status: text });
  });

  it.each([...ODD, 'Currently Airing', 'Finished Airing', 'Not yet aired', null, undefined])('status %j → null', (status) => {
    const raw = rapidAnime({ status });
    expect(rapidapi.toAnimeSummary(raw).airingStatus).toBeNull();
    expect(rapidapi.toAnimeDetail(raw).airingStatus).toBeNull();
  });

  it('las listas (búsqueda) y la ficha del proveedor llevan airingStatus', async () => {
    const withoutStatus = rapidAnime({ anime_id: 4 });
    delete withoutStatus.status;
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          page: 1,
          has_next_page: false,
          results: [
            rapidAnime({ anime_id: 1, status: 'finished_airing' }),
            rapidAnime({ anime_id: 2, status: 'currently_airing' }),
            rapidAnime({ anime_id: 3, status: 'not_yet_aired' }),
            withoutStatus,
          ],
        }),
      )
      .mockResolvedValueOnce(jsonResponse(rapidAnime({ anime_id: 2, status: 'currently_airing' })));
    const provider = rapidapi.createRapidApiProvider({ host: 'h.example', key: 'k', fetchImpl, ...clock() });
    const page = await provider.search('x', 1);
    expect(page.items.map((a) => [a.malId, a.airingStatus])).toEqual([
      [1, 'finished'],
      [2, 'airing'],
      [3, 'upcoming'],
      [4, null],
    ]);
    expect((await provider.detail(2)).airingStatus).toBe('airing');
  });
});

describe('fixture (el del E2E)', () => {
  const provider = createFixtureProvider();
  const EXPECTED = { 1: 'finished', 21: 'airing', 5114: 'upcoming' };

  it('uno de cada estado, en las listas y en la ficha', async () => {
    for (const list of [await provider.seasonNow(1), await provider.top(1), await provider.search('a', 1)]) {
      for (const item of list.items) expect(item.airingStatus, `malId ${item.malId}`).toBe(EXPECTED[item.malId]);
    }
    expect(new Set((await provider.seasonNow(1)).items.map((a) => a.airingStatus))).toEqual(new Set(STATUSES));
    for (const [malId, status] of Object.entries(EXPECTED)) {
      expect((await provider.detail(Number(malId))).airingStatus).toBe(status);
    }
  });

  it('airing, status de texto y airingStatus no se contradicen', async () => {
    const TEXT = { airing: 'Currently Airing', finished: 'Finished Airing', upcoming: 'Not yet aired' };
    for (const malId of Object.keys(EXPECTED).map(Number)) {
      const a = await provider.detail(malId);
      expect(a.airing, `malId ${malId}`).toBe(a.airingStatus === 'airing');
      expect(a.status, `malId ${malId}`).toBe(TEXT[a.airingStatus]);
    }
  });

  it('el cambio del 5114 solo tocó su estado: mal_id, títulos, año, episodios y nota siguen', async () => {
    expect(await provider.detail(5114)).toMatchObject({
      malId: 5114,
      title: 'Fullmetal Alchemist: Brotherhood',
      titleEnglish: 'The Alchemist of Steel: Brotherhood',
      year: 2009,
      episodes: 64,
      score: 9.1,
      airing: false,
    });
    expect(await provider.detail(1)).toMatchObject({ title: 'Cowboy Bebop', titleEnglish: 'Cowboy Bebop', airing: false });
    expect(await provider.detail(21)).toMatchObject({ title: 'One Piece', airing: true });
  });
});

describe('API /api/anime (C-6)', () => {
  it('temporada, top, búsqueda y ficha devuelven airingStatus', async () => {
    const agent = await newUser(app, 'emision');
    for (const path of ['/api/anime/season', '/api/anime/top', '/api/anime/search?q=a']) {
      const res = await agent.get(path);
      expect(res.status, path).toBe(200);
      expect(res.body.items.length, path).toBeGreaterThan(0);
      for (const item of res.body.items) {
        expect(item, path).toHaveProperty('airingStatus');
        expect([...STATUSES, null]).toContain(item.airingStatus);
      }
    }
    const res = await agent.get('/api/anime/21');
    expect(res.body.anime).toMatchObject({ malId: 21, airingStatus: 'airing', airing: true });
  });

  it('Mi lista no cambia: las entradas no llevan airingStatus (no se guarda en la base)', async () => {
    const agent = await newUser(app, 'milista');
    const put = await agent.put('/api/me/list/21').send({ status: 'watching' });
    expect(put.status).toBe(201); // alta nueva
    expect(put.body.entry).not.toHaveProperty('airingStatus');
    const list = await agent.get('/api/me/list?status=watching');
    expect(list.body.items[0]).not.toHaveProperty('airingStatus');
  });

  // Desde BACK-23 (C-11) la búsqueda también es abierta: el visitante recibe airingStatus igual.
  it('sin sesión la búsqueda responde 200 con airingStatus', async () => {
    const res = await request(app).get('/api/anime/search?q=a');
    expect(res.status).toBe(200);
    expect(res.body.items.length).toBeGreaterThan(0);
    for (const item of res.body.items) expect(item).toHaveProperty('airingStatus');
  });
});
