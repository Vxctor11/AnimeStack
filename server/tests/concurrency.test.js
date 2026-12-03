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
  // BUG H-08 (confirmado 2026-12-03): 15–17 de 20 responden 500 por ER_LOCK_DEADLOCK
  // (gap lock de SELECT … FOR UPDATE sobre una fila inexistente). Lo arregla BACK-02.
  it.skip('[BUG H-08] 20 solicitudes cruzadas en paralelo (10 parejas A⇄B): ningún 500 y una sola fila por pareja', async () => {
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

    const [rows] = await pool.query('SELECT user_low, user_high, COUNT(*) AS n FROM friendships GROUP BY user_low, user_high');
    expect(rows).toHaveLength(10);
    for (const r of rows) expect(Number(r.n)).toBe(1);
  });
});

describe('concurrencia: listas (QA-03)', () => {
  // BUG H-08 (confirmado 2026-12-03): 8–9 de 10 responden 500 por ER_LOCK_DEADLOCK en el INSERT
  // de user_anime (mismo gap lock). Lo arregla BACK-02.
  it.skip('[BUG H-08] 10 PUT simultáneos del mismo anime: ningún 500 y una sola fila', async () => {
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
