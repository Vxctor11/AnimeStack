import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import { useTestDb } from './helpers/testDb.js';
import { animeDetail } from './helpers/fixtures.js';
import { newUser } from './helpers/users.js';
import { HttpError } from '../src/errors.js';

vi.mock('../src/services/catalog/index.js', () => ({
  catalog: { detail: vi.fn() },
}));

const { app } = await import('../src/app.js');
const { catalog } = await import('../src/services/catalog/index.js');
const { pool } = await import('../src/db.js');

useTestDb();

const animes = {
  1: animeDetail({ malId: 1, title: 'Cowboy Bebop', episodes: 26, genres: ['Action', 'Sci-Fi'] }),
  21: animeDetail({ malId: 21, title: 'One Piece', episodes: null, genres: ['Action', 'Adventure'] }),
  5114: animeDetail(),
  9253: animeDetail({ malId: 9253, title: 'Steins;Gate', episodes: 24, genres: ['Drama', 'Sci-Fi'] }),
};

beforeEach(() => {
  catalog.detail.mockReset();
  catalog.detail.mockImplementation(async (id) => {
    if (!animes[id]) throw new HttpError(404, 'No encontramos ese anime');
    return animes[id];
  });
});

const EMPTY_COUNTS = { watched: 0, watching: 0, plan_to_watch: 0, dropped: 0 };
const rowsFor = async (username) => {
  const [rows] = await pool.query(
    'SELECT ua.mal_id, ua.status, ua.episodes_watched, ua.score FROM user_anime ua JOIN users u ON u.id = ua.user_id WHERE u.username = ? ORDER BY ua.mal_id',
    [username],
  );
  return rows;
};

describe('lista vacía', () => {
  it('un usuario nuevo tiene la lista vacía y todos los contadores a 0', async () => {
    const agent = await newUser(app);
    const res = await agent.get('/api/me/list');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ items: [], counts: EMPTY_COUNTS });
  });

  it('filtrar una lista vacía por cada estado devuelve [] (no 404)', async () => {
    const agent = await newUser(app);
    for (const s of ['watched', 'watching', 'plan_to_watch', 'dropped']) {
      const res = await agent.get(`/api/me/list?status=${s}`);
      expect(res.status, s).toBe(200);
      expect(res.body.items).toEqual([]);
    }
  });

  it('consultar un anime que no está en mi lista → 200 con entry null', async () => {
    const agent = await newUser(app);
    const res = await agent.get('/api/me/list/1');
    expect(res.status).toBe(200);
    expect(res.body.entry).toBeNull();
  });
});

describe('CRUD: crear en cada lista (vistos / viendo / por ver / abandonados)', () => {
  it.each([
    ['watched', 1, { status: 'watched', episodesWatched: 26 }],
    ['watching', 1, { status: 'watching', episodesWatched: 0 }],
    ['plan_to_watch', 1, { status: 'plan_to_watch', episodesWatched: 0, score: null }],
    ['dropped', 1, { status: 'dropped', episodesWatched: 0 }],
  ])('PUT con status=%s → 201 y aparece en su pestaña', async (status, malId, expected) => {
    const agent = await newUser(app);
    const res = await agent.put(`/api/me/list/${malId}`).send({ status });
    expect(res.status).toBe(201);
    expect(res.body.entry).toMatchObject({ malId, title: 'Cowboy Bebop', episodesTotal: 26, ...expected });

    const tab = await agent.get(`/api/me/list?status=${status}`);
    expect(tab.body.items.map((e) => e.malId)).toEqual([malId]);
    expect(tab.body.counts).toEqual({ ...EMPTY_COUNTS, [status]: 1 });
  });

  it('cada entrada tiene la forma del contrato de GET /api/me/list', async () => {
    const agent = await newUser(app);
    await agent.put('/api/me/list/5114').send({ status: 'watching', episodesWatched: 3, score: 8 });
    const [item] = (await agent.get('/api/me/list')).body.items;
    expect(Object.keys(item).sort()).toEqual(
      ['episodesTotal', 'episodesWatched', 'genres', 'imageUrl', 'malId', 'score', 'status', 'title', 'titleEnglish', 'updatedAt'].sort(),
    );
    expect(new Date(item.updatedAt).toString()).not.toBe('Invalid Date');
  });

  it('el título y la imagen salen del catálogo, y se recortan a lo que cabe en la columna', async () => {
    animes[777] = animeDetail({ malId: 777, title: 'T'.repeat(400), imageUrl: `https://x.test/${'i'.repeat(600)}` });
    const agent = await newUser(app);
    const res = await agent.put('/api/me/list/777').send({ status: 'plan_to_watch' });
    expect(res.status).toBe(201);
    expect(res.body.entry.title).toHaveLength(255);
    expect(res.body.entry.imageUrl).toHaveLength(512);
    delete animes[777];
  });

  it('ordena del cambio más reciente al más antiguo', async () => {
    const agent = await newUser(app);
    await agent.put('/api/me/list/1').send({ status: 'watching' });
    await agent.put('/api/me/list/5114').send({ status: 'watching' });
    await agent.put('/api/me/list/9253').send({ status: 'watching' });
    await new Promise((r) => setTimeout(r, 1100)); // updated_at tiene resolución de segundos
    await agent.patch('/api/me/list/1').send({ delta: 1 });
    const ids = (await agent.get('/api/me/list')).body.items.map((e) => e.malId);
    expect(ids[0]).toBe(1);
    expect(ids).toHaveLength(3);
  });
});

describe('CRUD: actualizar y mover entre listas', () => {
  it('Viendo → Abandonado conserva episodios y nota; Abandonado → Viendo también', async () => {
    const agent = await newUser(app);
    await agent.put('/api/me/list/1').send({ status: 'watching', episodesWatched: 7, score: 6 });
    const dropped = await agent.put('/api/me/list/1').send({ status: 'dropped' });
    expect(dropped.body.entry).toMatchObject({ status: 'dropped', episodesWatched: 7, score: 6 });
    const back = await agent.put('/api/me/list/1').send({ status: 'watching' });
    expect(back.status).toBe(200);
    expect(back.body.entry).toMatchObject({ status: 'watching', episodesWatched: 7, score: 6 });
  });

  it('Visto con total conocido fija los episodios al total aunque se mande otro número', async () => {
    const agent = await newUser(app);
    await agent.put('/api/me/list/1').send({ status: 'watching', episodesWatched: 3 });
    const res = await agent.put('/api/me/list/1').send({ status: 'watched' });
    expect(res.body.entry.episodesWatched).toBe(26);
  });

  it('Visto sin total (en emisión) conserva los episodios que llevaba', async () => {
    const agent = await newUser(app);
    await agent.put('/api/me/list/21').send({ status: 'watching', episodesWatched: 50 });
    const res = await agent.put('/api/me/list/21').send({ status: 'watched' });
    expect(res.body.entry).toMatchObject({ status: 'watched', episodesWatched: 50, episodesTotal: null });
  });

  it('PATCH episodesWatched fija el número; score null quita la nota', async () => {
    const agent = await newUser(app);
    await agent.put('/api/me/list/1').send({ status: 'watching', score: 7 });
    expect((await agent.patch('/api/me/list/1').send({ episodesWatched: 12 })).body.entry.episodesWatched).toBe(12);
    expect((await agent.patch('/api/me/list/1').send({ score: null })).body.entry.score).toBeNull();
  });

  it('-1 con 0 episodios → 400 (nunca negativos) y no cambia nada', async () => {
    const agent = await newUser(app);
    await agent.put('/api/me/list/1').send({ status: 'watching' });
    const res = await agent.patch('/api/me/list/1').send({ delta: -1 });
    expect(res.status).toBe(400);
    expect((await agent.get('/api/me/list/1')).body.entry.episodesWatched).toBe(0);
  });

  it('en "Visto" o "Quiero ver" no se pueden contar episodios', async () => {
    const agent = await newUser(app);
    await agent.put('/api/me/list/1').send({ status: 'watched' });
    expect((await agent.patch('/api/me/list/1').send({ delta: -1 })).status).toBe(400);
    await agent.put('/api/me/list/5114').send({ status: 'plan_to_watch' });
    expect((await agent.patch('/api/me/list/5114').send({ delta: 1 })).status).toBe(400);
  });

  it('"Quiero ver" con nota → 400', async () => {
    const agent = await newUser(app);
    const res = await agent.put('/api/me/list/1').send({ status: 'plan_to_watch', score: 8 });
    expect(res.status).toBe(400);
    expect(res.body.fields).toHaveProperty('score');
    expect(await rowsFor('otaku')).toEqual([]);
  });
});

describe('duplicados', () => {
  it('agregar dos veces el mismo anime no duplica: el segundo PUT responde 200 y actualiza', async () => {
    const agent = await newUser(app);
    expect((await agent.put('/api/me/list/1').send({ status: 'plan_to_watch' })).status).toBe(201);
    const again = await agent.put('/api/me/list/1').send({ status: 'plan_to_watch' });
    expect(again.status).toBe(200);
    expect(await rowsFor('otaku')).toHaveLength(1);
    expect((await agent.get('/api/me/list')).body.counts).toEqual({ ...EMPTY_COUNTS, plan_to_watch: 1 });
  });

  it('el mismo anime no puede estar en dos listas a la vez: cambiar de estado lo mueve', async () => {
    const agent = await newUser(app);
    await agent.put('/api/me/list/1').send({ status: 'watching' });
    await agent.put('/api/me/list/1').send({ status: 'watched' });
    const { counts } = (await agent.get('/api/me/list')).body;
    expect(counts).toEqual({ ...EMPTY_COUNTS, watched: 1 });
  });

  it('el mismo id escrito con ceros a la izquierda es el mismo anime', async () => {
    const agent = await newUser(app);
    await agent.put('/api/me/list/1').send({ status: 'watching' });
    const res = await agent.put('/api/me/list/0001').send({ status: 'dropped' });
    expect(res.status).toBe(200);
    expect(await rowsFor('otaku')).toHaveLength(1);
  });
});

describe('CRUD: eliminar', () => {
  it('eliminar dos veces → 204 y luego 404', async () => {
    const agent = await newUser(app);
    await agent.put('/api/me/list/1').send({ status: 'watching' });
    expect((await agent.delete('/api/me/list/1')).status).toBe(204);
    expect((await agent.delete('/api/me/list/1')).status).toBe(404);
  });

  it('eliminar y volver a agregar empieza de cero (201, sin episodios ni nota previos)', async () => {
    const agent = await newUser(app);
    await agent.put('/api/me/list/1').send({ status: 'watching', episodesWatched: 9, score: 9 });
    await agent.delete('/api/me/list/1');
    const res = await agent.put('/api/me/list/1').send({ status: 'watching' });
    expect(res.status).toBe(201);
    expect(res.body.entry).toMatchObject({ episodesWatched: 0, score: null });
  });

  it('eliminar con id inválido → 400', async () => {
    const agent = await newUser(app);
    expect((await agent.delete('/api/me/list/abc')).status).toBe(400);
    expect((await agent.delete('/api/me/list/0')).status).toBe(400);
  });
});

describe('inputs inválidos', () => {
  it('JSON mal formado → 400 con mensaje en español', async () => {
    const agent = await newUser(app);
    const res = await agent.put('/api/me/list/1').set('Content-Type', 'application/json').send('{"status":');
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/JSON/);
  });

  it('cuerpo enorme (> 20 kb) → 413', async () => {
    const agent = await newUser(app);
    const res = await agent.put('/api/me/list/1').send({ status: 'watching', pad: 'x'.repeat(25_000) });
    expect(res.status).toBe(413);
  });

  it.each([
    ['array', []],
    ['null', null],
    ['status null', { status: null }],
    ['status número', { status: 1 }],
    ['episodios negativos', { status: 'watching', episodesWatched: -1 }],
    ['episodios > 5000', { status: 'watching', episodesWatched: 5001 }],
    ['episodios > total del anime', { status: 'watching', episodesWatched: 27 }],
    ['nota 0', { status: 'watching', score: 0 }],
  ])('PUT con %s → 400 y no se guarda nada', async (_, body) => {
    const agent = await newUser(app);
    const res = await agent.put('/api/me/list/1').send(body);
    expect(res.status).toBe(400);
    expect(await rowsFor('otaku')).toEqual([]);
  });

  it('PATCH sin cambios → 400', async () => {
    const agent = await newUser(app);
    await agent.put('/api/me/list/1').send({ status: 'watching' });
    expect((await agent.patch('/api/me/list/1').send({})).status).toBe(400);
  });

  it('PATCH no permite cambiar el estado (status es para PUT)', async () => {
    const agent = await newUser(app);
    await agent.put('/api/me/list/1').send({ status: 'watching' });
    expect((await agent.patch('/api/me/list/1').send({ status: 'watched' })).status).toBe(400);
  });

  it('si el catálogo está caído al agregar → 502 y no se guarda nada', async () => {
    catalog.detail.mockRejectedValue(new HttpError(502, 'El catálogo de anime no responde ahora mismo.'));
    const agent = await newUser(app);
    const res = await agent.put('/api/me/list/1').send({ status: 'watching' });
    expect(res.status).toBe(502);
    expect(await rowsFor('otaku')).toEqual([]);
  });
});

describe('aislamiento entre usuarios', () => {
  it('un userId en el body, la query o la URL no permite tocar la lista de otro', async () => {
    const ana = await newUser(app, 'ana');
    const beto = await newUser(app, 'beto');
    await beto.put('/api/me/list/1').send({ status: 'watching', episodesWatched: 4 });
    const [[{ id: betoId }]] = await pool.query("SELECT id FROM users WHERE username = 'beto'");

    expect((await ana.put('/api/me/list/1').send({ status: 'dropped', userId: betoId })).status).toBe(400);
    expect((await ana.patch(`/api/me/list/1?userId=${betoId}`).send({ delta: 1 })).status).toBe(404);
    expect((await ana.delete(`/api/me/list/1?user_id=${betoId}`)).status).toBe(404);
    expect((await ana.get(`/api/me/list?userId=${betoId}`)).body.items).toEqual([]);

    expect(await rowsFor('beto')).toEqual([{ mal_id: 1, status: 'watching', episodes_watched: 4, score: null }]);
  });

  it('la lista de otro en su perfil es de solo lectura: no hay rutas de escritura', async () => {
    const ana = await newUser(app, 'ana');
    const beto = await newUser(app, 'beto');
    await beto.put('/api/me/list/1').send({ status: 'watching' });

    expect((await ana.put('/api/users/beto/list/1').send({ status: 'dropped' })).status).toBe(404);
    expect((await ana.patch('/api/users/beto/list/1').send({ delta: 1 })).status).toBe(404);
    expect((await ana.delete('/api/users/beto/list/1')).status).toBe(404);
    expect((await ana.delete('/api/users/beto/list')).status).toBe(404);
    expect(await rowsFor('beto')).toEqual([{ mal_id: 1, status: 'watching', episodes_watched: 0, score: null }]);
  });

  it('la lista de otro no expone ids internos ni email', async () => {
    const ana = await newUser(app, 'ana');
    const beto = await newUser(app, 'beto');
    await beto.put('/api/me/list/1').send({ status: 'watched', score: 9 });
    const res = await ana.get('/api/users/beto/list');
    expect(res.status).toBe(200);
    const raw = JSON.stringify(res.body);
    expect(raw).not.toContain('@example.com');
    expect(raw).not.toMatch(/user_?id/i);
  });

  it('las listas de otro sin sesión → 401', async () => {
    const beto = await newUser(app, 'beto');
    await beto.put('/api/me/list/1').send({ status: 'watched' });
    expect((await request(app).get('/api/users/beto/list')).status).toBe(401);
  });

  it('cerrar sesión invalida la cookie del agente: ya no accede a /api/me/list', async () => {
    const ana = await newUser(app, 'ana');
    await ana.post('/api/auth/logout');
    expect((await ana.get('/api/me/list')).status).toBe(401);
  });
});
