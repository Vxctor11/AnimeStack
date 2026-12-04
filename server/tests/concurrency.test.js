import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useTestDb } from './helpers/testDb.js';
import { animeDetail } from './helpers/fixtures.js';
import { newUser } from './helpers/users.js';

vi.mock('../src/services/catalog/index.js', () => ({
  catalog: { detail: vi.fn() },
}));

const { app } = await import('../src/app.js');
const { catalog } = await import('../src/services/catalog/index.js');
const { pool } = await import('../src/db.js');

useTestDb();

beforeEach(() => {
  catalog.detail.mockReset();
  catalog.detail.mockResolvedValue(animeDetail({ malId: 1, title: 'Cowboy Bebop', episodes: 26 }));
});

describe('concurrencia: solicitudes de amistad cruzadas (QA-03, H-08 / BACK-02)', () => {
  // Regresión de H-08 (arreglado en BACK-02: reintento ante ER_LOCK_DEADLOCK). Si una transacción
  // agota los reintentos, el contrato responde 409 «Inténtalo otra vez» (pasa en ~1 de cada 60
  // rondas de 20 peticiones simultáneas: QA-18). Así que una pareja puede quedar sin fila, pero
  // nunca con dos, nunca con un 500, y cada fila sale de exactamente un 201.
  it('20 solicitudes cruzadas en paralelo (10 parejas A⇄B): ningún 500 y como mucho una fila por pareja', async () => {
    const pairs = [];
    for (let i = 0; i < 10; i++) {
      pairs.push([await newUser(app, `a_${i}`), await newUser(app, `b_${i}`), i]);
    }

    const results = await Promise.all(
      pairs.flatMap(([a, b, i]) => [
        a.post('/api/friends/requests').send({ username: `b_${i}` }),
        b.post('/api/friends/requests').send({ username: `a_${i}` }),
      ]),
    );

    const statuses = results.map((r) => r.status);
    expect(statuses.filter((s) => s >= 500), `estados: ${statuses.join(',')}`).toEqual([]);
    for (const s of statuses) expect([200, 201, 409]).toContain(s);
    for (const r of results.filter((x) => x.status === 409)) {
      expect(r.body.error).toMatch(/^(Hubo otra operación al mismo tiempo\. Inténtalo otra vez\.|Ya hay una solicitud entre ustedes\. Recarga la página\.)$/);
    }

    const [rows] = await pool.query('SELECT user_low, user_high, COUNT(*) AS n FROM friendships GROUP BY user_low, user_high');
    expect(rows.length).toBeLessThanOrEqual(10);
    for (const r of rows) expect(Number(r.n)).toBe(1);
    // Cada fila la creó un único 201 (el otro lado aceptó con 200 o recibió 409).
    expect(statuses.filter((s) => s === 201)).toHaveLength(rows.length);
    // Una pareja sin fila solo puede deberse a que sus dos peticiones agotaron los reintentos.
    const lostPairs = 10 - rows.length;
    const retry409 = results.filter((x) => x.status === 409 && /Inténtalo otra vez/.test(x.body.error)).length;
    expect(retry409).toBeGreaterThanOrEqual(2 * lostPairs);
  });
});

describe('concurrencia: listas (QA-03)', () => {
  // Regresión de H-08 en el INSERT de user_anime (BACK-02).
  it('10 PUT simultáneos del mismo anime: ningún 500 y una sola fila', async () => {
    const agent = await newUser(app, 'otaku');
    const results = await Promise.all(
      Array.from({ length: 10 }, () => agent.put('/api/me/list/1').send({ status: 'plan_to_watch' })),
    );
    const statuses = results.map((r) => r.status);
    expect(statuses.filter((s) => s >= 500), `estados: ${statuses.join(',')}`).toEqual([]);

    const [[{ n }]] = await pool.query('SELECT COUNT(*) AS n FROM user_anime WHERE mal_id = 1');
    expect(Number(n)).toBe(1);
  });

  it('10 "+1" simultáneos suman exactamente 10 episodios (sin actualizaciones perdidas)', async () => {
    const agent = await newUser(app, 'otaku');
    expect((await agent.put('/api/me/list/1').send({ status: 'watching' })).status).toBeLessThan(300);

    const results = await Promise.all(Array.from({ length: 10 }, () => agent.patch('/api/me/list/1').send({ delta: 1 })));
    const statuses = results.map((r) => r.status);
    expect(statuses.filter((s) => s >= 500), `estados: ${statuses.join(',')}`).toEqual([]);

    const ok = statuses.filter((s) => s === 200).length;
    const entry = (await agent.get('/api/me/list')).body.items.find((e) => e.malId === 1);
    expect(entry.episodesWatched).toBe(ok);
    expect(ok).toBe(10);
  });
});

describe('concurrencia: límite de 10 enlaces públicos (QA-16, BACK-14)', () => {
  const create = (agent) => agent.post('/api/me/share-links').send({ status: null });
  const activeLinks = async () => {
    const [[{ n }]] = await pool.query('SELECT COUNT(*) AS n FROM share_links WHERE revoked_at IS NULL');
    return Number(n);
  };
  const expectNoServerErrors = (statuses) => {
    expect(statuses.filter((s) => s >= 500), `estados: ${statuses.join(',')}`).toEqual([]);
    for (const s of statuses) expect([201, 409]).toContain(s);
  };

  it('con 9 activos, 8 POST simultáneos: ningún 500, un solo 201, el resto 409 y quedan 10 activos', async () => {
    const agent = await newUser(app, 'ana');
    for (let i = 0; i < 9; i++) expect((await create(agent)).status).toBe(201);
    expect(await activeLinks()).toBe(9);

    const results = await Promise.all(Array.from({ length: 8 }, () => create(agent)));
    const statuses = results.map((r) => r.status);
    expectNoServerErrors(statuses);
    expect(statuses.filter((s) => s === 201)).toHaveLength(1);
    expect(statuses.filter((s) => s === 409)).toHaveLength(7);
    for (const r of results.filter((r) => r.status === 409)) expect(r.body.error).toMatch(/10 enlaces activos/);

    expect(await activeLinks()).toBe(10);
    expect((await agent.get('/api/me/share-links')).body.items.filter((l) => !l.revokedAt)).toHaveLength(10);
  });

  it('desde cero, 15 POST simultáneos: exactamente 10 creados y 5 rechazados con 409', async () => {
    const agent = await newUser(app, 'ana');
    const results = await Promise.all(Array.from({ length: 15 }, () => create(agent)));
    const statuses = results.map((r) => r.status);
    expectNoServerErrors(statuses);
    expect(statuses.filter((s) => s === 201)).toHaveLength(10);
    expect(statuses.filter((s) => s === 409)).toHaveLength(5);
    expect(await activeLinks()).toBe(10);
  });

  it('el límite es por usuario: dos usuarios con 9 activos crean uno cada uno en paralelo', async () => {
    const ana = await newUser(app, 'ana');
    const beto = await newUser(app, 'beto');
    for (let i = 0; i < 9; i++) {
      await create(ana);
      await create(beto);
    }
    const results = await Promise.all([...Array(4)].flatMap(() => [create(ana), create(beto)]));
    const statuses = results.map((r) => r.status);
    expectNoServerErrors(statuses);
    expect(statuses.filter((s) => s === 201)).toHaveLength(2);
    const [rows] = await pool.query('SELECT user_id, COUNT(*) AS n FROM share_links WHERE revoked_at IS NULL GROUP BY user_id');
    expect(rows.map((r) => Number(r.n))).toEqual([10, 10]);
  });
});
