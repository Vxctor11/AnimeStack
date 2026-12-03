import { describe, it, expect, vi } from 'vitest';
import { createRapidApiProvider, currentSeason, toAnimeDetail } from '../src/services/catalog/rapidapi.js';
import { createCatalog } from '../src/services/catalog/index.js';

// Forma real de /anime/details de myanimelist5 (recortada).
const rapidAnime = (overrides = {}) => ({
  anime_id: 5114,
  title: 'Fullmetal Alchemist: Brotherhood',
  title_english: 'Fullmetal Alchemist: Brotherhood',
  image: 'https://cdn.myanimelist.net/images/anime/1208/94745l.jpg',
  type: 'tv',
  status: 'finished_airing',
  episodes: 64,
  episode_duration_minutes: 24,
  start_date: '2009-04-05',
  season: 'spring 2009',
  score: 9.11,
  scored_by: 2356567,
  rank: 2,
  genres: ['Action', 'Adventure', 'Drama'],
  nsfw: false,
  synopsis: 'After a horrific alchemy experiment…',
  videos: [{ title: 'PV', url: 'https://youtu.be/1ac3_YdSSy0' }],
  ...overrides,
});

const fakeClock = () => {
  let t = Date.UTC(2026, 11, 2);
  return { now: () => t, sleep: async (ms) => { t += ms; } };
};

const jsonResponse = (body, status = 200, headers = {}) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: (name) => headers[name.toLowerCase()] ?? null },
  json: async () => body,
});

const provider = (fetchImpl) => createRapidApiProvider({ host: 'myanimelist5.p.rapidapi.com', key: 'test-key', fetchImpl, ...fakeClock() });

describe('RapidAPI: normalización al mismo modelo que Jikan', () => {
  it('convierte tipos, estado, temporada, duración y tráiler', () => {
    expect(toAnimeDetail(rapidAnime())).toMatchObject({
      malId: 5114,
      type: 'TV',
      status: 'Finished Airing',
      season: 'spring',
      year: 2009,
      durationMinutes: 24,
      genres: ['Action', 'Adventure', 'Drama'],
      trailerYoutubeId: '1ac3_YdSSy0',
    });
  });

  it('0 episodios (en emisión) se trata como desconocido', () => {
    expect(toAnimeDetail(rapidAnime({ episodes: 0, status: 'currently_airing' }))).toMatchObject({ episodes: null, airing: true });
  });
});

describe('RapidAPI: proveedor', () => {
  it('manda las cabeceras de RapidAPI y filtra contenido para adultos', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      jsonResponse({ page: 1, has_next_page: true, results: [rapidAnime(), rapidAnime({ anime_id: 9, nsfw: true })] }),
    );
    const page = await provider(fetchImpl).search('fullmetal', 1);

    const [url, options] = fetchImpl.mock.calls[0];
    expect(url).toBe('https://myanimelist5.p.rapidapi.com/api/myanimelist/v1/search/anime?query=fullmetal&page=1');
    expect(options.headers).toMatchObject({ 'x-rapidapi-host': 'myanimelist5.p.rapidapi.com', 'x-rapidapi-key': 'test-key' });
    expect(page.items.map((a) => a.malId)).toEqual([5114]);
    expect(page.pagination).toEqual({ page: 1, lastPage: null, hasNextPage: true });
  });

  it('una búsqueda sin resultados (404 de la API) es una lista vacía, no un error', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ error: true, message: 'Not found' }, 404));
    const page = await provider(fetchImpl).search('sololeveling', 1);
    expect(page).toEqual({ items: [], pagination: { page: 1, lastPage: 1, hasNextPage: false } });
  });

  it('pide la temporada actual según la fecha', async () => {
    expect(currentSeason(new Date(Date.UTC(2026, 11, 2)))).toEqual({ season: 'fall', year: 2026 });
    expect(currentSeason(new Date(Date.UTC(2027, 0, 15)))).toEqual({ season: 'winter', year: 2027 });

    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ has_next_page: false, anime: [rapidAnime()] }));
    await provider(fetchImpl).seasonNow(1);
    expect(fetchImpl.mock.calls[0][0]).toContain('/anime/seasonal?season=fall&year=2026&page=1');
  });

  it('"Del momento": primero los estrenos de la temporada y luego los que continúan', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      jsonResponse({
        has_next_page: false,
        anime: [
          rapidAnime({ anime_id: 21, title: 'One Piece', season: 'fall 1999' }),
          rapidAnime({ anime_id: 235, title: 'Meitantei Conan', season: 'winter 1996' }),
          rapidAnime({ anime_id: 61987, title: 'Kusuriya no Hitorigoto 3rd Season', season: 'fall 2026' }),
          rapidAnime({ anime_id: 62000, title: 'Black Clover 2nd Season', season: 'fall 2026' }),
        ],
      }),
    );
    const page = await provider(fetchImpl).seasonNow(1);
    expect(page.items.map((a) => a.malId)).toEqual([61987, 62000, 21, 235]);
  });

  it('cuota mensual agotada: no reintenta y responde 503', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({}, 429, { 'x-ratelimit-requests-remaining': '0' }));
    await expect(provider(fetchImpl).top(1)).rejects.toMatchObject({ status: 503 });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('no ofrece noticias por anime (las pone el RSS de ANN)', () => {
    expect(provider(vi.fn()).animeNews).toBeUndefined();
  });

  it('sin key no arranca', () => {
    expect(() => createRapidApiProvider({ host: 'x', key: '' })).toThrow(/RAPIDAPI_KEY/);
  });
});

describe('selección de proveedor', () => {
  it('jikan por defecto y rapidapi si se pide', () => {
    expect(createCatalog({ provider: 'jikan' }).name).toBe('jikan');
    expect(createCatalog({ provider: 'rapidapi', rapidapi: { host: 'h', key: 'k' } }).name).toBe('rapidapi');
  });
});
