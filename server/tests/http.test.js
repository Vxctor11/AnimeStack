import { describe, it, expect, vi } from 'vitest';
import {
  createHttpClient,
  youtubeIdFromUrl,
  dedupeById,
  UNAVAILABLE,
  NOT_FOUND,
} from '../src/services/catalog/http.js';
import { HttpError } from '../src/errors.js';

const ok = (body) => ({ ok: true, status: 200, json: async () => body, headers: new Headers() });
const fail = (status, headers = {}) => ({ ok: false, status, json: async () => ({}), headers: new Headers(headers) });

function client(fetchImpl, extra = {}) {
  const sleep = vi.fn(async () => {});
  const request = createHttpClient({
    baseUrl: 'https://api.test',
    headers: { 'X-Key': 'k' },
    minIntervalMs: 0,
    maxPerWindow: 1000,
    fetchImpl,
    sleep,
    ...extra,
  });
  return { request, sleep };
}

// Esperas pedidas por los reintentos (sin las de la cola, que con minIntervalMs = 0 no hay).
const waits = (sleep) => sleep.mock.calls.map(([ms]) => ms);

describe('cliente HTTP del catálogo (QA-02)', () => {
  it('compone la URL, manda Accept + cabeceras propias y una señal de timeout', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(ok({ data: 1 }));
    const { request } = client(fetchImpl);
    expect(await request('/anime/1')).toEqual({ data: 1 });

    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe('https://api.test/anime/1');
    expect(init.headers).toMatchObject({ Accept: 'application/json', 'X-Key': 'k' });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('503 repetido: backoff 1 s, 2 s, 4 s y luego 502 con mensaje en español', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(fail(503));
    const { request, sleep } = client(fetchImpl);
    const err = await request('/x').catch((e) => e);
    expect(err).toBeInstanceOf(HttpError);
    expect(err.status).toBe(502);
    expect(err.message).toBe(UNAVAILABLE);
    expect(fetchImpl).toHaveBeenCalledTimes(4);
    expect(waits(sleep)).toEqual([1000, 2000, 4000]);
  });

  it('Retry-After se respeta pero con tope de 10 s', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(fail(429, { 'Retry-After': '2' }))
      .mockResolvedValueOnce(fail(429, { 'Retry-After': '3600' }))
      .mockResolvedValueOnce(ok({ fin: true }));
    const { request, sleep } = client(fetchImpl);
    expect(await request('/x')).toEqual({ fin: true });
    expect(waits(sleep)).toEqual([2000, 10_000]);
  });

  it('Retry-After no numérico usa el backoff normal', async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(fail(429, { 'Retry-After': 'mañana' })).mockResolvedValueOnce(ok(1));
    const { request, sleep } = client(fetchImpl);
    await request('/x');
    expect(waits(sleep)).toEqual([1000]);
  });

  it('404 → 404 y 400 → 400, sin reintentar', async () => {
    const f404 = vi.fn().mockResolvedValue(fail(404));
    await expect(client(f404).request('/x')).rejects.toMatchObject({ status: 404, message: NOT_FOUND });
    expect(f404).toHaveBeenCalledTimes(1);

    const f400 = vi.fn().mockResolvedValue(fail(400));
    await expect(client(f400).request('/x')).rejects.toMatchObject({ status: 400 });
    expect(f400).toHaveBeenCalledTimes(1);
  });

  it('500 del proveedor → 502 sin reintentar', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(fail(500));
    await expect(client(fetchImpl).request('/x')).rejects.toMatchObject({ status: 502 });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('cuota agotada → 503 inmediato, sin reintentos', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(fail(429));
    const { request, sleep } = client(fetchImpl, { isQuotaExhausted: (res) => res.status === 429 });
    await expect(request('/x')).rejects.toMatchObject({ status: 503 });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('timeout o error de red → 502', async () => {
    const timeout = new DOMException('The operation was aborted due to timeout', 'TimeoutError');
    const fetchImpl = vi.fn().mockRejectedValue(timeout);
    await expect(client(fetchImpl).request('/x')).rejects.toMatchObject({ status: 502, message: UNAVAILABLE });
  });

  // BUG H-13: res.json() sin try → un cuerpo no-JSON con 200 sale como SyntaxError (500), no como 502.
  it.skip('[BUG H-13] una respuesta 200 que no es JSON → 502', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers(),
      json: async () => JSON.parse('<html>'),
    });
    await expect(client(fetchImpl).request('/x')).rejects.toMatchObject({ status: 502 });
  });
});

describe('utilidades de normalización (QA-02)', () => {
  it('youtubeIdFromUrl reconoce embed, watch y youtu.be', () => {
    expect(youtubeIdFromUrl('https://www.youtube.com/embed/--IcmZkvL0Q?x=1')).toBe('--IcmZkvL0Q');
    expect(youtubeIdFromUrl('https://www.youtube.com/watch?v=abcdefghijk')).toBe('abcdefghijk');
    expect(youtubeIdFromUrl('https://youtu.be/abcdefghijk')).toBe('abcdefghijk');
    expect(youtubeIdFromUrl(null)).toBeNull();
    expect(youtubeIdFromUrl('https://example.com/video')).toBeNull();
  });

  it('dedupeById conserva la primera aparición y el orden', () => {
    const items = [{ malId: 1, n: 'a' }, { malId: 2 }, { malId: 1, n: 'b' }];
    expect(dedupeById(items)).toEqual([{ malId: 1, n: 'a' }, { malId: 2 }]);
    expect(dedupeById([])).toEqual([]);
  });
});
