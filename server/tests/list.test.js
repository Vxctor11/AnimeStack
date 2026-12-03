import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import { useTestDb } from './helpers/testDb.js';
import { animeDetail } from './helpers/fixtures.js';
import { HttpError } from '../src/errors.js';

// Catálogo simulado: las pruebas no salen a internet.
vi.mock('../src/services/catalog/index.js', () => ({
  catalog: { detail: vi.fn() },
}));

const { app } = await import('../src/app.js');
const { catalog } = await import('../src/services/catalog/index.js');

useTestDb();

const animes = {
  5114: animeDetail(),
  21: animeDetail({ malId: 21, title: 'One Piece', episodes: null, genres: ['Action', 'Adventure'] }),
  1: animeDetail({ malId: 1, title: 'Cowboy Bebop', episodes: 26, genres: ['Action', 'Sci-Fi'] }),
};

beforeEach(() => {
  catalog.detail.mockReset();
  catalog.detail.mockImplementation(async (id) => {
    if (!animes[id]) throw new HttpError(404, 'No encontramos ese anime');
    return animes[id];
  });
});

async function newUser(username = 'otaku') {
  const agent = request.agent(app);
  await agent.post('/api/auth/register').send({ username, email: `${username}@example.com`, password: 'contraseña123' });
  return agent;
}

describe('listas: requieren sesión', () => {
  it('sin sesión todo responde 401', async () => {
    expect((await request(app).get('/api/me/list')).status).toBe(401);
    expect((await request(app).put('/api/me/list/5114').send({ status: 'watching' })).status).toBe(401);
  });
});

describe('flujo completo: Viendo → +1 → Visto', () => {
  it('agrega, avanza episodios y lo pasa a Visto', async () => {
    const agent = await newUser();

    const added = await agent.put('/api/me/list/5114').send({ status: 'watching' });
    expect(added.status).toBe(201);
    expect(added.body.entry).toMatchObject({
      malId: 5114,
      title: 'Fullmetal Alchemist: Brotherhood',
      status: 'watching',
      episodesWatched: 0,
      episodesTotal: 64,
      genres: ['Action', 'Adventure', 'Drama'],
    });

    await agent.patch('/api/me/list/5114').send({ delta: 1 });
    const plusTwo = await agent.patch('/api/me/list/5114').send({ delta: 1 });
    expect(plusTwo.body.entry.episodesWatched).toBe(2);

    const done = await agent.put('/api/me/list/5114').send({ status: 'watched', score: 10 });
    expect(done.status).toBe(200);
    expect(done.body.entry).toMatchObject({ status: 'watched', episodesWatched: 64, score: 10 });

    const list = await agent.get('/api/me/list');
    expect(list.body.items).toHaveLength(1);
    expect(list.body.counts).toEqual({ watched: 1, watching: 0, plan_to_watch: 0, dropped: 0 });
  });

  it('no consulta el catálogo al cambiar un anime que ya tiene total', async () => {
    const agent = await newUser();
    await agent.put('/api/me/list/5114').send({ status: 'watching' });
    await agent.put('/api/me/list/5114').send({ status: 'dropped' });
    expect(catalog.detail).toHaveBeenCalledTimes(1);
  });

  it('+1 simultáneos no se pierden', async () => {
    const agent = await newUser();
    await agent.put('/api/me/list/1').send({ status: 'watching' });
    await Promise.all(Array.from({ length: 5 }, () => agent.patch('/api/me/list/1').send({ delta: 1 })));
    const { body } = await agent.get('/api/me/list/1');
    expect(body.entry.episodesWatched).toBe(5);
  });
});

describe('listas: reglas y validación', () => {
  it('no deja pasar del total de episodios', async () => {
    const agent = await newUser();
    await agent.put('/api/me/list/1').send({ status: 'watching', episodesWatched: 26 });
    const res = await agent.patch('/api/me/list/1').send({ delta: 1 });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/26 episodios/);
  });

  it('un anime en emisión (sin total) no tiene tope', async () => {
    const agent = await newUser();
    await agent.put('/api/me/list/21').send({ status: 'watching', episodesWatched: 1100 });
    const res = await agent.patch('/api/me/list/21').send({ delta: 1 });
    expect(res.body.entry.episodesWatched).toBe(1101);
  });

  it('pasar a "Quiero ver" reinicia episodios y puntuación', async () => {
    const agent = await newUser();
    await agent.put('/api/me/list/1').send({ status: 'watching', episodesWatched: 5, score: 7 });
    const res = await agent.put('/api/me/list/1').send({ status: 'plan_to_watch' });
    expect(res.body.entry).toMatchObject({ status: 'plan_to_watch', episodesWatched: 0, score: null });
  });

  it.each([
    ['estado inválido', 'put', { status: 'visto' }],
    ['puntuación 11', 'put', { status: 'watching', score: 11 }],
    ['puntuación decimal', 'put', { status: 'watching', score: 7.5 }],
    ['episodios como texto', 'put', { status: 'watching', episodesWatched: '3' }],
    ['campos extra (no se aceptan título ni imagen del cliente)', 'put', { status: 'watching', title: 'Hackeado' }],
  ])('rechaza %s', async (_name, method, body) => {
    const agent = await newUser();
    const res = await agent[method]('/api/me/list/1').send(body);
    expect(res.status).toBe(400);
  });

  it('rechaza ids no numéricos', async () => {
    const agent = await newUser();
    expect((await agent.put('/api/me/list/abc').send({ status: 'watching' })).status).toBe(400);
    expect((await agent.put('/api/me/list/1e3').send({ status: 'watching' })).status).toBe(400);
  });

  it('PATCH sobre un anime que no está en la lista responde 404', async () => {
    const agent = await newUser();
    expect((await agent.patch('/api/me/list/1').send({ delta: 1 })).status).toBe(404);
  });

  it('si Jikan no conoce el anime, no se agrega', async () => {
    const agent = await newUser();
    const res = await agent.put('/api/me/list/424242').send({ status: 'watching' });
    expect(res.status).toBe(404);
    expect((await agent.get('/api/me/list')).body.items).toHaveLength(0);
  });

  it('filtra por estado', async () => {
    const agent = await newUser();
    await agent.put('/api/me/list/1').send({ status: 'watching' });
    await agent.put('/api/me/list/5114').send({ status: 'plan_to_watch' });
    const res = await agent.get('/api/me/list?status=plan_to_watch');
    expect(res.body.items.map((i) => i.malId)).toEqual([5114]);
    expect(res.body.counts).toMatchObject({ watching: 1, plan_to_watch: 1 });
    expect((await agent.get('/api/me/list?status=nada')).status).toBe(400);
  });
});

describe('listas: aislamiento entre usuarios', () => {
  it('un usuario no ve ni modifica la lista de otro', async () => {
    const ana = await newUser('ana');
    const beto = await newUser('beto');
    await ana.put('/api/me/list/1').send({ status: 'watching', episodesWatched: 3 });

    expect((await beto.get('/api/me/list')).body.items).toHaveLength(0);
    expect((await beto.get('/api/me/list/1')).body.entry).toBeNull();
    expect((await beto.patch('/api/me/list/1').send({ delta: 1 })).status).toBe(404);
    expect((await beto.delete('/api/me/list/1')).status).toBe(404);

    // Beto puede tener el mismo anime en su propia lista sin afectar a Ana
    await beto.put('/api/me/list/1').send({ status: 'watched' });
    expect((await ana.get('/api/me/list/1')).body.entry).toMatchObject({ status: 'watching', episodesWatched: 3 });
  });

  it('eliminar un anime de la lista', async () => {
    const agent = await newUser();
    await agent.put('/api/me/list/1').send({ status: 'watching' });
    expect((await agent.delete('/api/me/list/1')).status).toBe(204);
    expect((await agent.get('/api/me/list/1')).body.entry).toBeNull();
  });
});
