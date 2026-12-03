import { describe, it, expect, vi } from 'vitest';
import { createRateLimiter } from '../src/services/rateLimiter.js';

// Reloj falso: sleep() avanza el tiempo en vez de esperar de verdad.
function fakeTime() {
  let t = 0;
  const sleeps = [];
  return {
    now: () => t,
    sleep: vi.fn(async (ms) => {
      sleeps.push(ms);
      t += ms;
    }),
    sleeps,
    advance: (ms) => (t += ms),
  };
}

describe('cola con límite de velocidad (QA-02)', () => {
  it('la primera llamada sale sin esperar', async () => {
    const time = fakeTime();
    const acquire = createRateLimiter({ minIntervalMs: 500, maxPerWindow: 10, windowMs: 60_000, ...time });
    await acquire();
    expect(time.sleep).not.toHaveBeenCalled();
  });

  it('si ya pasó el intervalo mínimo no espera', async () => {
    const time = fakeTime();
    const acquire = createRateLimiter({ minIntervalMs: 500, maxPerWindow: 10, windowMs: 60_000, ...time });
    await acquire();
    time.advance(600);
    await acquire();
    expect(time.sleep).not.toHaveBeenCalled();
  });

  it('llena la ventana y espera hasta que sale la llamada más antigua', async () => {
    const time = fakeTime();
    const acquire = createRateLimiter({ minIntervalMs: 0, maxPerWindow: 3, windowMs: 1000, ...time });
    const stamps = [];
    for (let i = 0; i < 4; i++) {
      await acquire();
      stamps.push(time.now());
    }
    expect(stamps).toEqual([0, 0, 0, 1000]);
  });

  it('respeta el orden de llegada', async () => {
    const time = fakeTime();
    const acquire = createRateLimiter({ minIntervalMs: 100, maxPerWindow: 10, windowMs: 60_000, ...time });
    const order = [];
    await Promise.all([1, 2, 3, 4].map((n) => acquire().then(() => order.push(n))));
    expect(order).toEqual([1, 2, 3, 4]);
    expect(time.now()).toBe(300);
  });

  it('si una espera falla, la cola no se queda bloqueada', async () => {
    const time = fakeTime();
    time.sleep.mockRejectedValueOnce(new Error('abortado'));
    const acquire = createRateLimiter({ minIntervalMs: 100, maxPerWindow: 10, windowMs: 60_000, ...time });
    await acquire();
    await expect(acquire()).rejects.toThrow('abortado');
    await expect(acquire()).resolves.toBeUndefined();
  });
});
