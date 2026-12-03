import { describe, it, expect, vi } from 'vitest';
import { createJikanProvider, toAnimeDetail, parseDurationMinutes } from '../src/services/catalog/jikan.js';
import { createRateLimiter } from '../src/services/rateLimiter.js';
import { createCache } from '../src/services/cache.js';
import { animeFixture } from './helpers/fixtures.js';

// Reloj falso: sleep() avanza el tiempo al instante en lugar de esperar.
function fakeClock() {
  let t = 1_000_000;
  const sleeps = [];
  return {
    now: () => t,
    sleep: async (ms) => {
      sleeps.push(ms);
      t += ms;
    },
    advance: (ms) => {
      t += ms;
    },
    sleeps,
  };
}

const jsonResponse = (body, status = 200, headers = {}) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: (name) => headers[name.toLowerCase()] ?? null },
  json: async () => body,
});

describe('normalización de Jikan', () => {
  it('extrae solo los campos que usa la app', () => {
    const detail = toAnimeDetail(animeFixture({ mal_id: 5114 }));
    expect(detail).toMatchObject({
      malId: 5114,
      title: 'Fullmetal Alchemist: Brotherhood',
      episodes: 64,
      score: 9.1,
      genres: ['Action', 'Adventure', 'Drama'],
      trailerYoutubeId: '--IcmZkvL0Q',
    });
    expect(detail.imageUrl).toMatch(/^https:\/\//);
  });

  it('saca el id de YouTube del embed_url si falta youtube_id', () => {
    const a = animeFixture({ trailer: { youtube_id: null, embed_url: 'https://www.youtube-nocookie.com/embed/abcDEF12345?enablejsapi=1' } });
    expect(toAnimeDetail(a).trailerYoutubeId).toBe('abcDEF12345');
    expect(toAnimeDetail(animeFixture({ trailer: null })).trailerYoutubeId).toBeNull();
  });
});

describe('caché', () => {
  it('reutiliza el valor dentro del TTL y recarga al vencer', async () => {
    const clock = fakeClock();
    const cache = createCache({ now: clock.now });
    const loader = vi.fn().mockResolvedValueOnce('v1').mockResolvedValueOnce('v2');

    expect(await cache.getOrLoad('k', 1000, loader)).toBe('v1');
    expect(await cache.getOrLoad('k', 1000, loader)).toBe('v1');
    clock.advance(1001);
    expect(await cache.getOrLoad('k', 1000, loader)).toBe('v2');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('peticiones simultáneas iguales hacen una sola carga', async () => {
    const cache = createCache();
    const loader = vi.fn(async () => 'v');
    await Promise.all([cache.getOrLoad('k', 1000, loader), cache.getOrLoad('k', 1000, loader)]);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('no guarda errores y, si hay un valor vencido, lo usa de respaldo', async () => {
    const clock = fakeClock();
    const cache = createCache({ now: clock.now });
    await expect(cache.getOrLoad('a', 1000, async () => { throw new Error('caído'); })).rejects.toThrow('caído');

    await cache.getOrLoad('b', 1000, async () => 'viejo');
    clock.advance(2000);
    expect(await cache.getOrLoad('b', 1000, async () => { throw new Error('caído'); })).toBe('viejo');
  });

  it('respeta el máximo de entradas', async () => {
    const cache = createCache({ maxEntries: 2 });
    for (const k of ['a', 'b', 'c']) await cache.getOrLoad(k, 1000, async () => k);
    expect(cache.size).toBe(2);
  });
});

describe('cola de peticiones', () => {
  it('separa las llamadas al menos el intervalo mínimo', async () => {
    const clock = fakeClock();
    const acquire = createRateLimiter({ minIntervalMs: 400, maxPerWindow: 55, windowMs: 60_000, ...clock });
    const times = [];
    for (let i = 0; i < 4; i++) {
      await acquire();
      times.push(clock.now());
    }
    for (let i = 1; i < times.length; i++) expect(times[i] - times[i - 1]).toBeGreaterThanOrEqual(400);
  });

  it('no pasa de 55 llamadas por minuto', async () => {
    const clock = fakeClock();
    const acquire = createRateLimiter({ minIntervalMs: 0, maxPerWindow: 55, windowMs: 60_000, ...clock });
    const start = clock.now();
    for (let i = 0; i < 56; i++) await acquire();
    expect(clock.now() - start).toBeGreaterThanOrEqual(60_000);
  });
});

describe('proveedor Jikan', () => {
  it('reintenta con backoff ante 429 y 503, y luego responde', async () => {
    const clock = fakeClock();
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({}, 429))
      .mockResolvedValueOnce(jsonResponse({}, 503))
      .mockResolvedValueOnce(jsonResponse({ data: animeFixture() }));
    const client = createJikanProvider({ fetchImpl, ...clock });

    const anime = await client.detail(5114);
    expect(anime.title).toBe('Fullmetal Alchemist: Brotherhood');
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(clock.sleeps).toEqual(expect.arrayContaining([1000, 2000]));
  });

  it('respeta Retry-After', async () => {
    const clock = fakeClock();
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({}, 429, { 'retry-after': '3' }))
      .mockResolvedValueOnce(jsonResponse({ data: animeFixture() }));
    await createJikanProvider({ fetchImpl, ...clock }).detail(1);
    expect(clock.sleeps).toContain(3000);
  });

  it('tras 3 reintentos fallidos responde 502 con mensaje en español', async () => {
    const clock = fakeClock();
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({}, 429));
    await expect(createJikanProvider({ fetchImpl, ...clock }).detail(1)).rejects.toMatchObject({ status: 502 });
    expect(fetchImpl).toHaveBeenCalledTimes(4);
  });

  it('un 404 de Jikan es un 404 para el usuario y no se reintenta', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({}, 404));
    await expect(createJikanProvider({ fetchImpl, ...fakeClock() }).detail(999999)).rejects.toMatchObject({ status: 404 });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('cachea: dos peticiones iguales = una llamada a Jikan', async () => {
    const page = { data: [animeFixture(), animeFixture()], pagination: { last_visible_page: 3, has_next_page: true } };
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(page));
    const client = createJikanProvider({ fetchImpl, ...fakeClock() });

    const first = await client.search('  Fullmetal ', 1);
    await client.search('fullmetal', 1);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl.mock.calls[0][0]).toContain('/anime?q=Fullmetal&page=1');
    // quita duplicados de mal_id
    expect(first.items).toHaveLength(1);
    expect(first.pagination).toEqual({ page: 1, lastPage: 3, hasNextPage: true });
  });

  it('un fallo de red se convierte en 502', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new TypeError('fetch failed'));
    await expect(createJikanProvider({ fetchImpl, ...fakeClock() }).top(1)).rejects.toMatchObject({ status: 502 });
  });
});
