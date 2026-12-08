// QA-35: «Dónde verlo» por HTTP (contrato C-17). GET /api/anime/:malId con el proveedor fixture real:
// 1 trae Crunchyroll (#F47521) y Netflix (#E50914); 21 trae Crunchyroll; 5114 trae []. El http: y el
// desactivado del fixture no salen. El catálogo es un delegado que usa el fixture; no sale nada a la red.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import { createFixtureProvider } from '../src/services/catalog/fixture.js';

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

beforeEach(() => {
  __state.provider = createFixtureProvider();
});

// La ficha es abierta (C-10/C-11): sin cookie también la ven los visitantes.
const detail = async (malId) => {
  const res = await request(app).get(`/api/anime/${malId}`);
  expect(res.status).toBe(200);
  return res.body.anime;
};

describe('GET /api/anime/:malId: streaming (C-17)', () => {
  it('1 (Cowboy Bebop) trae Crunchyroll y Netflix con sus colores y https', async () => {
    const anime = await detail(1);
    expect(anime.streaming).toEqual([
      { site: 'Crunchyroll', url: 'https://www.crunchyroll.com/series/GYQ4MW246/cowboy-bebop', color: '#F47521' },
      { site: 'Netflix', url: 'https://www.netflix.com/title/80001', color: '#E50914' },
    ]);
    for (const s of anime.streaming) expect(s.url.startsWith('https://')).toBe(true);
  });

  it('21 (One Piece) trae una plataforma', async () => {
    const anime = await detail(21);
    expect(anime.streaming).toHaveLength(1);
    expect(anime.streaming[0]).toMatchObject({ site: 'Crunchyroll', color: '#F47521' });
  });

  it('5114 (Fullmetal Alchemist: Brotherhood) trae []', async () => {
    const anime = await detail(5114);
    expect(anime.streaming).toEqual([]);
  });

  it('el http: y el desactivado del fixture no salen en la respuesta', async () => {
    const anime = await detail(1);
    const sites = anime.streaming.map((s) => s.site);
    expect(sites).not.toContain('Viejo');
    expect(sites).not.toContain('Wiki');
    expect(anime.streaming.some((s) => s.url.startsWith('http:'))).toBe(false);
  });

  it('la ficha conserva el resto de campos (malId, title) junto a streaming', async () => {
    const anime = await detail(1);
    expect(anime).toMatchObject({ malId: 1, title: 'Cowboy Bebop' });
  });
});
