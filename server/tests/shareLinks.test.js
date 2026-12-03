// Contrato C-2 (PLAN.md §2): enlaces públicos revocables.
// Se activa solo cuando existen src/routes/shareLinks.js y src/routes/public.js (BACK-05).
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { existsSync } from 'node:fs';
import request from 'supertest';
import { useTestDb } from './helpers/testDb.js';
import { animeDetail } from './helpers/fixtures.js';
import { newUser } from './helpers/users.js';
import { HttpError } from '../src/errors.js';

const IMPLEMENTED =
  existsSync(new URL('../src/routes/shareLinks.js', import.meta.url)) &&
  existsSync(new URL('../src/routes/public.js', import.meta.url));

vi.mock('../src/services/catalog/index.js', () => ({
  catalog: { detail: vi.fn() },
}));

const { app } = await import('../src/app.js');
const { catalog } = await import('../src/services/catalog/index.js');

useTestDb();

const animes = {
  1: animeDetail({ malId: 1, title: 'Cowboy Bebop', episodes: 26, genres: ['Action', 'Sci-Fi'] }),
  21: animeDetail({ malId: 21, title: 'One Piece', episodes: null, genres: ['Action', 'Adventure'] }),
  5114: animeDetail(),
};

beforeEach(() => {
  catalog.detail.mockReset();
  catalog.detail.mockImplementation(async (id) => {
    if (!animes[id]) throw new HttpError(404, 'No encontramos ese anime');
    return animes[id];
  });
});

const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
const PUBLIC_ITEM_KEYS = ['episodesTotal', 'episodesWatched', 'imageUrl', 'malId', 'score', 'status', 'title'];

const create = (agent, status = null) => agent.post('/api/me/share-links').send({ status });
const publicGet = (token) => request(app).get(`/api/public/share/${token}`);

describe.skipIf(!IMPLEMENTED)('enlaces: sesión y validación (C-2, QA-05)', () => {
  it('gestionar enlaces sin sesión → 401', async () => {
    expect((await request(app).post('/api/me/share-links').send({ status: null })).status).toBe(401);
    expect((await request(app).get('/api/me/share-links')).status).toBe(401);
    expect((await request(app).delete('/api/me/share-links/1')).status).toBe(401);
  });

  it.each([
    ['estado inválido', { status: 'visto' }],
    ['campos extra (estricto)', { status: null, userId: 2 }],
    ['token impuesto por el cliente', { status: null, token: 'a'.repeat(43) }],
  ])('POST con %s → 400', async (_, body) => {
    const agent = await newUser(app);
    const res = await agent.post('/api/me/share-links').send(body);
    expect(res.status).toBe(400);
    expect(res.body.fields).toBeDefined();
  });
});

describe.skipIf(!IMPLEMENTED)('enlaces: crear, listar y revocar (C-2, QA-05)', () => {
  it('POST → 201 { link } con la forma del contrato', async () => {
    const agent = await newUser(app);
    const res = await create(agent);
    expect(res.status).toBe(201);
    const { link } = res.body;
    expect(Object.keys(link).sort()).toEqual(['createdAt', 'id', 'revokedAt', 'statusFilter', 'token', 'url']);
    expect(link.token).toMatch(TOKEN_RE);
    expect(link.url).toBe(`/compartida/${link.token}`);
    expect(link.statusFilter).toBeNull();
    expect(link.createdAt).toMatch(ISO_RE);
    expect(link.revokedAt).toBeNull();

    const filtered = await create(agent, 'watched');
    expect(filtered.body.link.statusFilter).toBe('watched');
    expect(filtered.body.link.token).not.toBe(link.token);
  });

  it('GET lista del más nuevo al más viejo, con revocados, y solo los míos', async () => {
    const ana = await newUser(app, 'ana');
    const beto = await newUser(app, 'beto');
    const first = (await create(ana)).body.link;
    const second = (await create(ana, 'watching')).body.link;
    await create(beto);
    expect((await ana.delete(`/api/me/share-links/${first.id}`)).status).toBe(204);

    const res = await ana.get('/api/me/share-links');
    expect(res.status).toBe(200);
    expect(res.body.items.map((l) => l.id)).toEqual([second.id, first.id]);
    expect(res.body.items[1].revokedAt).toMatch(ISO_RE);
    expect(res.body.items[0].revokedAt).toBeNull();
  });

  it('sin enlaces → items []', async () => {
    const agent = await newUser(app);
    expect((await agent.get('/api/me/share-links')).body).toEqual({ items: [] });
  });

  it('DELETE: 204, luego 404 si ya estaba revocado, 404 si no existe', async () => {
    const agent = await newUser(app);
    const { link } = (await create(agent)).body;
    expect((await agent.delete(`/api/me/share-links/${link.id}`)).status).toBe(204);
    expect((await agent.delete(`/api/me/share-links/${link.id}`)).status).toBe(404);
    expect((await agent.delete('/api/me/share-links/999999')).status).toBe(404);
  });

  it('no puedo revocar el enlace de otro (404) y el suyo sigue funcionando', async () => {
    const ana = await newUser(app, 'ana');
    const beto = await newUser(app, 'beto');
    const { link } = (await create(beto)).body;
    expect((await ana.delete(`/api/me/share-links/${link.id}`)).status).toBe(404);
    expect((await publicGet(link.token)).status).toBe(200);
  });

  it('máximo 10 enlaces activos: el 11.º → 409; al revocar uno se puede crear otro', async () => {
    const agent = await newUser(app);
    const links = [];
    for (let i = 0; i < 10; i++) {
      const res = await create(agent);
      expect(res.status).toBe(201);
      links.push(res.body.link);
    }
    expect((await create(agent)).status).toBe(409);
    await agent.delete(`/api/me/share-links/${links[0].id}`);
    expect((await create(agent)).status).toBe(201);
  });
});

describe.skipIf(!IMPLEMENTED)('vista pública /api/public/share/:token (C-2, QA-05)', () => {
  it('sin sesión → 200 con owner, statusFilter e items de la forma pública', async () => {
    const ana = await newUser(app, 'ana');
    await ana.put('/api/me/list/1').send({ status: 'watched', score: 9 });
    await ana.put('/api/me/list/21').send({ status: 'watching', episodesWatched: 3 });
    const { link } = (await create(ana)).body;

    const res = await publicGet(link.token);
    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual(['items', 'owner', 'statusFilter']);
    expect(res.body.owner).toEqual({ username: 'ana' });
    expect(res.body.statusFilter).toBeNull();
    expect(res.body.items).toHaveLength(2);
    for (const item of res.body.items) expect(Object.keys(item).sort()).toEqual(PUBLIC_ITEM_KEYS);
  });

  it('nunca expone email ni ids internos', async () => {
    const ana = await newUser(app, 'ana');
    await ana.put('/api/me/list/1').send({ status: 'watched' });
    const { link } = (await create(ana)).body;
    const raw = JSON.stringify((await publicGet(link.token)).body);
    expect(raw).not.toContain('@example.com');
    expect(raw).not.toMatch(/"(id|userId|user_id|email|genres|updatedAt)"/);
  });

  it('respeta el filtro de estado del enlace', async () => {
    const ana = await newUser(app, 'ana');
    await ana.put('/api/me/list/1').send({ status: 'watched' });
    await ana.put('/api/me/list/21').send({ status: 'watching' });
    const { link } = (await create(ana, 'watching')).body;
    const res = await publicGet(link.token);
    expect(res.body.statusFilter).toBe('watching');
    expect(res.body.items.map((i) => i.malId)).toEqual([21]);
  });

  it('lista vacía → 200 con items []', async () => {
    const ana = await newUser(app, 'ana');
    const { link } = (await create(ana)).body;
    const res = await publicGet(link.token);
    expect(res.status).toBe(200);
    expect(res.body.items).toEqual([]);
  });

  it('refleja la lista actual (no una copia del momento de crear el enlace)', async () => {
    const ana = await newUser(app, 'ana');
    const { link } = (await create(ana)).body;
    await ana.put('/api/me/list/5114').send({ status: 'plan_to_watch' });
    expect((await publicGet(link.token)).body.items.map((i) => i.malId)).toEqual([5114]);
  });

  it('revocado e inexistente responden igual: 404', async () => {
    const ana = await newUser(app, 'ana');
    const { link } = (await create(ana)).body;
    await ana.delete(`/api/me/share-links/${link.id}`);

    const revoked = await publicGet(link.token);
    const missing = await publicGet('A'.repeat(43));
    expect(revoked.status).toBe(404);
    expect(missing.status).toBe(404);
    expect(revoked.body).toEqual(missing.body);
  });

  it.each([
    ['corto', 'abc'],
    ['44 caracteres', 'A'.repeat(44)],
    ['42 caracteres', 'A'.repeat(42)],
    ['con + y / (base64 normal)', `${'A'.repeat(41)}+/`],
    ['con relleno =', `${'A'.repeat(42)}=`],
    ['inyección SQL', encodeURIComponent("' OR 1=1 -- ") + 'A'.repeat(30)],
  ])('token con formato inválido (%s) → 404', async (_, token) => {
    expect((await publicGet(token)).status).toBe(404);
  });

  it('el token de un enlace no da acceso a /api/me/*', async () => {
    const ana = await newUser(app, 'ana');
    const { link } = (await create(ana)).body;
    const res = await request(app).get('/api/me/list').set('Cookie', `animestack_session=${link.token}`);
    expect(res.status).toBe(401);
  });
});

describe.runIf(!IMPLEMENTED)('enlaces públicos pendientes', () => {
  it.todo('BACK-05 no ha llegado a esta rama: las pruebas de C-2 se activan al existir shareLinks.js y public.js');
});
