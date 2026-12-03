import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import { useTestDb } from './helpers/testDb.js';
import { animeDetail } from './helpers/fixtures.js';
import { HttpError } from '../src/errors.js';

vi.mock('../src/services/catalog/index.js', () => ({
  catalog: { detail: vi.fn() },
}));

const { app } = await import('../src/app.js');
const { catalog } = await import('../src/services/catalog/index.js');

useTestDb();

const animes = {
  1: animeDetail({ malId: 1, title: 'Cowboy Bebop', episodes: 26, genres: ['Action', 'Sci-Fi'] }),
  5114: animeDetail(),
  9253: animeDetail({ malId: 9253, title: 'Steins;Gate', episodes: 24, genres: ['Drama', 'Sci-Fi'] }),
  21: animeDetail({ malId: 21, title: 'One Piece', episodes: null, genres: ['Action', 'Adventure'] }),
};

beforeEach(() => {
  catalog.detail.mockReset();
  catalog.detail.mockImplementation(async (id) => {
    if (!animes[id]) throw new HttpError(404, 'No encontramos ese anime');
    return animes[id];
  });
});

async function newUser(username) {
  const agent = request.agent(app);
  await agent.post('/api/auth/register').send({ username, email: `${username}@example.com`, password: 'contraseña123' });
  return agent;
}

async function makeFriends(a, b, bName) {
  const sent = await a.post('/api/friends/requests').send({ username: bName });
  await b.post(`/api/friends/requests/${sent.body.friendship.requestId}/accept`);
}

describe('amigos: requieren sesión', () => {
  it('sin sesión responde 401', async () => {
    expect((await request(app).get('/api/friends')).status).toBe(401);
    expect((await request(app).get('/api/users/alguien')).status).toBe(401);
    expect((await request(app).post('/api/friends/requests').send({ username: 'x' })).status).toBe(401);
  });
});

describe('solicitudes de amistad', () => {
  it('enviar → aparece pendiente en ambos lados → aceptar → amigos', async () => {
    const ana = await newUser('ana');
    const beto = await newUser('beto');

    const sent = await ana.post('/api/friends/requests').send({ username: 'beto' });
    expect(sent.status).toBe(201);
    expect(sent.body.friendship.status).toBe('pending_sent');
    const id = sent.body.friendship.requestId;

    expect((await ana.get('/api/friends/requests')).body.outgoing).toMatchObject([{ id, username: 'beto' }]);
    expect((await beto.get('/api/friends/requests')).body.incoming).toMatchObject([{ id, username: 'ana' }]);
    expect((await beto.get('/api/users/ana')).body.friendship).toEqual({ status: 'pending_received', requestId: id });

    // Quien envió no puede aceptar su propia solicitud.
    expect((await ana.post(`/api/friends/requests/${id}/accept`)).status).toBe(404);

    const accepted = await beto.post(`/api/friends/requests/${id}/accept`);
    expect(accepted.status).toBe(200);
    expect((await ana.get('/api/friends')).body.items).toMatchObject([{ username: 'beto' }]);
    expect((await beto.get('/api/friends')).body.items).toMatchObject([{ username: 'ana' }]);
    expect((await ana.get('/api/users/beto')).body.friendship.status).toBe('friends');
  });

  it('si el otro ya me había enviado una, enviar la mía la acepta', async () => {
    const ana = await newUser('ana');
    const beto = await newUser('beto');
    await ana.post('/api/friends/requests').send({ username: 'beto' });
    const back = await beto.post('/api/friends/requests').send({ username: 'ana' });
    expect(back.status).toBe(200);
    expect(back.body.friendship.status).toBe('friends');
  });

  it('rechaza solicitudes a uno mismo, duplicadas, a amigos y a usuarios que no existen', async () => {
    const ana = await newUser('ana');
    const beto = await newUser('beto');

    expect((await ana.post('/api/friends/requests').send({ username: 'ana' })).status).toBe(400);
    expect((await ana.post('/api/friends/requests').send({ username: 'nadie' })).status).toBe(404);
    expect((await ana.post('/api/friends/requests').send({ username: 'a b' })).status).toBe(400);

    await ana.post('/api/friends/requests').send({ username: 'beto' });
    expect((await ana.post('/api/friends/requests').send({ username: 'beto' })).status).toBe(409);

    await beto.post('/api/friends/requests').send({ username: 'ana' });
    expect((await ana.post('/api/friends/requests').send({ username: 'beto' })).status).toBe(409);
  });

  it('rechazar o cancelar borra la solicitud; un tercero no puede tocarla', async () => {
    const ana = await newUser('ana');
    const beto = await newUser('beto');
    const caro = await newUser('caro');

    const { body } = await ana.post('/api/friends/requests').send({ username: 'beto' });
    const id = body.friendship.requestId;

    expect((await caro.delete(`/api/friends/requests/${id}`)).status).toBe(404);
    expect((await caro.post(`/api/friends/requests/${id}/accept`)).status).toBe(404);

    expect((await beto.delete(`/api/friends/requests/${id}`)).status).toBe(204);
    expect((await ana.get('/api/friends/requests')).body.outgoing).toEqual([]);

    // Tras rechazar se puede volver a enviar; y quien la envió puede cancelarla.
    const again = await ana.post('/api/friends/requests').send({ username: 'beto' });
    expect(again.status).toBe(201);
    expect((await ana.delete(`/api/friends/requests/${again.body.friendship.requestId}`)).status).toBe(204);
  });

  it('eliminar a un amigo', async () => {
    const ana = await newUser('ana');
    const beto = await newUser('beto');
    await makeFriends(ana, beto, 'beto');

    expect((await beto.delete('/api/friends/ana')).status).toBe(204);
    expect((await ana.get('/api/friends')).body.items).toEqual([]);
    expect((await beto.delete('/api/friends/ana')).status).toBe(404);
  });
});

describe('perfiles y búsqueda', () => {
  it('el perfil muestra contadores y la lista en modo lectura, sin email', async () => {
    const ana = await newUser('ana');
    const beto = await newUser('beto');
    await beto.put('/api/me/list/1').send({ status: 'watched', score: 9 });
    await beto.put('/api/me/list/21').send({ status: 'watching' });

    const profile = await ana.get('/api/users/beto');
    expect(profile.status).toBe(200);
    expect(profile.body.user).toEqual({ username: 'beto', createdAt: expect.any(String) });
    expect(profile.body.counts).toMatchObject({ watched: 1, watching: 1 });
    expect(JSON.stringify(profile.body)).not.toContain('@example.com');

    const list = await ana.get('/api/users/beto/list?status=watched');
    expect(list.body.items.map((e) => e.malId)).toEqual([1]);

    expect((await ana.get('/api/users/nadie')).status).toBe(404);
    expect((await ana.get('/api/users/beto/list?status=x')).status).toBe(400);
  });

  it('busca usuarios por nombre, sin incluirme y con la relación', async () => {
    const ana = await newUser('ana');
    await newUser('anabel');
    await newUser('mariana');
    await newUser('beto');
    await ana.post('/api/friends/requests').send({ username: 'anabel' });

    const res = await ana.get('/api/users/search?q=ana');
    expect(res.body.items.map((u) => u.username)).toEqual(['anabel', 'mariana']);
    expect(res.body.items[0].friendship.status).toBe('pending_sent');
    expect(res.body.items[1].friendship.status).toBe('none');

    expect((await ana.get('/api/users/search?q=a')).status).toBe(400);
    expect((await ana.get('/api/users/search?q=%25')).status).toBe(400);
  });
});

describe('comparación de gustos', () => {
  it('solo entre amigos', async () => {
    const ana = await newUser('ana');
    await newUser('beto');
    expect((await ana.get('/api/friends/beto/compare')).status).toBe(403);
    expect((await ana.get('/api/friends/ana/compare')).status).toBe(400);
  });

  it('devuelve compatibilidad, animes en común, géneros favoritos y recomendaciones', async () => {
    const ana = await newUser('ana');
    const beto = await newUser('beto');
    await makeFriends(ana, beto, 'beto');

    await ana.put('/api/me/list/1').send({ status: 'watched', score: 9 });
    await ana.put('/api/me/list/5114').send({ status: 'watched', score: 8 });
    await ana.put('/api/me/list/9253').send({ status: 'plan_to_watch' });

    await beto.put('/api/me/list/1').send({ status: 'watched', score: 9 });
    await beto.put('/api/me/list/5114').send({ status: 'watched', score: 8 });
    await beto.put('/api/me/list/9253').send({ status: 'watched', score: 10 });
    await beto.put('/api/me/list/21').send({ status: 'watching' });

    const res = await ana.get('/api/friends/beto/compare');
    expect(res.status).toBe(200);
    expect(res.body.friend).toEqual({ username: 'beto' });
    expect(res.body.compatibility.parts.scores).toBe(100);
    expect(res.body.compatibility.percent).toBeGreaterThan(50);
    expect(res.body.common.map((c) => c.malId).sort((a, b) => a - b)).toEqual([1, 5114, 9253]);
    expect(res.body.recommendations).toMatchObject([{ malId: 9253, friendScore: 10, inMyPlanToWatch: true }]);
    expect(res.body.favoriteGenres.friend[0].genre).toBe('Action');
  });
});
