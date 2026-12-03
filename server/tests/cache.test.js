import { describe, it, expect, vi } from 'vitest';
import { createCache } from '../src/services/cache.js';

function clock(start = 1_000) {
  let t = start;
  return { now: () => t, advance: (ms) => (t += ms) };
}

describe('caché en memoria (QA-02)', () => {
  it('justo al llegar al TTL la entrada ya vence y se vuelve a cargar', async () => {
    const c = clock();
    const cache = createCache({ now: c.now });
    const loader = vi.fn().mockResolvedValueOnce('v1').mockResolvedValueOnce('v2');

    expect(await cache.getOrLoad('k', 100, loader)).toBe('v1');
    c.advance(99);
    expect(await cache.getOrLoad('k', 100, loader)).toBe('v1');
    expect(loader).toHaveBeenCalledTimes(1);

    c.advance(1); // expiresAt === now → vencida
    await cache.getOrLoad('k', 100, loader);
    await new Promise((r) => setTimeout(r, 0)); // por si la recarga es en segundo plano
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('claves distintas no se pisan', async () => {
    const cache = createCache();
    expect(await cache.getOrLoad('a', 1000, async () => 1)).toBe(1);
    expect(await cache.getOrLoad('b', 1000, async () => 2)).toBe(2);
    expect(await cache.getOrLoad('a', 1000, async () => 99)).toBe(1);
    expect(cache.size).toBe(2);
  });

  it('un error sin valor previo se propaga y no se guarda: la siguiente llamada reintenta', async () => {
    const cache = createCache();
    const loader = vi.fn().mockRejectedValueOnce(new Error('caído')).mockResolvedValueOnce('ok');

    await expect(cache.getOrLoad('k', 1000, loader)).rejects.toThrow('caído');
    expect(cache.size).toBe(0);
    expect(await cache.getOrLoad('k', 1000, loader)).toBe('ok');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('cargas simultáneas que fallan: todas reciben el error y la carga en curso se libera', async () => {
    const cache = createCache();
    let reject;
    const loader = vi.fn(() => new Promise((_, rej) => (reject = rej)));

    const p1 = cache.getOrLoad('k', 1000, loader);
    const p2 = cache.getOrLoad('k', 1000, loader);
    reject(new Error('503'));
    await expect(p1).rejects.toThrow('503');
    await expect(p2).rejects.toThrow('503');
    expect(loader).toHaveBeenCalledTimes(1);

    expect(await cache.getOrLoad('k', 1000, async () => 'recuperado')).toBe('recuperado');
  });

  it('con un valor vencido y el proveedor caído sirve lo vencido sin lanzar', async () => {
    const c = clock();
    const cache = createCache({ now: c.now });
    await cache.getOrLoad('k', 100, async () => 'viejo');
    c.advance(500);

    const failing = vi.fn().mockRejectedValue(new Error('caído'));
    expect(await cache.getOrLoad('k', 100, failing)).toBe('viejo');
  });

  it('con maxEntries = 1 solo queda la última clave', async () => {
    const cache = createCache({ maxEntries: 1 });
    await cache.getOrLoad('a', 1000, async () => 'A');
    await cache.getOrLoad('b', 1000, async () => 'B');
    expect(cache.size).toBe(1);
    const loaderA = vi.fn(async () => 'A2');
    expect(await cache.getOrLoad('a', 1000, loaderA)).toBe('A2');
    expect(loaderA).toHaveBeenCalledTimes(1);
  });
});
