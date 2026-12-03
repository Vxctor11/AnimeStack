// Contrato C-1 (PLAN.md §2): GET /api/me/export?format=csv|json&status=…
// Se activa solo cuando existe server/src/routes/export.js (BACK-05).
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { existsSync } from 'node:fs';
import request from 'supertest';
import { useTestDb } from './helpers/testDb.js';
import { animeDetail } from './helpers/fixtures.js';
import { newUser } from './helpers/users.js';
import { parseCsv } from './helpers/csv.js';
import { HttpError } from '../src/errors.js';

const IMPLEMENTED = existsSync(new URL('../src/routes/export.js', import.meta.url));

vi.mock('../src/services/catalog/index.js', () => ({
  catalog: { detail: vi.fn() },
}));

const { app } = await import('../src/app.js');
const { catalog } = await import('../src/services/catalog/index.js');

useTestDb();

const HEADER = ['mal_id', 'title', 'status', 'episodes_watched', 'episodes_total', 'score', 'genres', 'updated_at'];
const animes = {
  1: animeDetail({ malId: 1, title: 'Cowboy Bebop', episodes: 26, genres: ['Action', 'Sci-Fi'] }),
  21: animeDetail({ malId: 21, title: 'One Piece', episodes: null, genres: ['Action', 'Adventure'] }),
  31: animeDetail({ malId: 31, title: 'Re:Zero, "Starting" Life\nin Another World', episodes: 25, genres: [] }),
  32: animeDetail({ malId: 32, title: '=HYPERLINK("http://evil.test","x")', episodes: 12, genres: ['Drama'] }),
  33: animeDetail({ malId: 33, title: '+SUM(1,1)', episodes: 12 }),
  34: animeDetail({ malId: 34, title: '-2+3', episodes: 12 }),
  35: animeDetail({ malId: 35, title: '@cmd', episodes: 12 }),
  36: animeDetail({ malId: 36, title: 'Shingeki no Kyojin: Ataque a los Titanes — Ñandú', episodes: 25 }),
};

beforeEach(() => {
  catalog.detail.mockReset();
  catalog.detail.mockImplementation(async (id) => {
    if (!animes[id]) throw new HttpError(404, 'No encontramos ese anime');
    return animes[id];
  });
});

// Descarga como texto sin que supertest intente interpretar el cuerpo.
const download = (agent, query) =>
  agent
    .get(`/api/me/export${query}`)
    .buffer(true)
    .parse((res, cb) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => cb(null, Buffer.concat(chunks).toString('utf8')));
    });

const todayCandidates = () => {
  const d = new Date();
  const local = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return [d.toISOString().slice(0, 10), local];
};

function expectDisposition(res, username, ext) {
  const m = /^attachment; filename="animestack-([A-Za-z0-9_]+)-(\d{4}-\d{2}-\d{2})\.(csv|json)"$/.exec(res.headers['content-disposition']);
  expect(m, res.headers['content-disposition']).not.toBeNull();
  expect(m[1]).toBe(username);
  expect(todayCandidates()).toContain(m[2]);
  expect(m[3]).toBe(ext);
}

describe.skipIf(!IMPLEMENTED)('exportación: sesión y validación (C-1, QA-05)', () => {
  it('sin sesión → 401', async () => {
    expect((await request(app).get('/api/me/export?format=csv')).status).toBe(401);
    expect((await request(app).get('/api/me/export?format=json')).status).toBe(401);
  });

  it.each([
    ['format desconocido', '?format=xml', 'format'],
    ['format en mayúsculas', '?format=CSV', 'format'],
    ['status inválido', '?format=csv&status=visto', 'status'],
  ])('400 si %s, con { error, fields }', async (_, query, field) => {
    const agent = await newUser(app);
    const res = await agent.get(`/api/me/export${query}`);
    expect(res.status).toBe(400);
    expect(res.body.error).toEqual(expect.any(String));
    expect(res.body.fields).toHaveProperty(field);
  });
});

describe.skipIf(!IMPLEMENTED)('exportación CSV (C-1, QA-05)', () => {
  it('cabeceras, BOM, \\r\\n y columnas en orden', async () => {
    const agent = await newUser(app, 'ana');
    await agent.put('/api/me/list/1').send({ status: 'watching', episodesWatched: 5, score: 8 });

    const res = await download(agent, '?format=csv');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('text/csv; charset=utf-8');
    expectDisposition(res, 'ana', 'csv');

    expect(res.body.startsWith('\uFEFF')).toBe(true);
    const body = res.body.slice(1);
    expect(body).toContain('\r\n');
    expect(body.replace(/\r\n/g, '')).not.toContain('\n'.repeat(0) + '\r'); // sin \r sueltos

    const [header, row] = parseCsv(body);
    expect(header).toEqual(HEADER);
    expect(row[0]).toBe('1');
    expect(row[1]).toBe('Cowboy Bebop');
    expect(row[2]).toBe('watching');
    expect(row[3]).toBe('5');
    expect(row[4]).toBe('26');
    expect(row[5]).toBe('8');
    expect(row[6]).toBe('Action|Sci-Fi');
    expect(row[7]).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/);
  });

  it('los vacíos quedan vacíos: sin nota, sin total, sin géneros', async () => {
    const agent = await newUser(app);
    await agent.put('/api/me/list/21').send({ status: 'plan_to_watch' });
    const rows = parseCsv((await download(agent, '?format=csv')).body.slice(1));
    const row = rows.find((r) => r[0] === '21');
    expect(row[4]).toBe(''); // episodes_total
    expect(row[5]).toBe(''); // score
    expect(row).not.toContain('null');
    expect(row).not.toContain('undefined');
  });

  it('escapa comas, comillas y saltos de línea según RFC 4180', async () => {
    const agent = await newUser(app);
    await agent.put('/api/me/list/31').send({ status: 'watching' });
    const rows = parseCsv((await download(agent, '?format=csv')).body.slice(1));
    expect(rows).toHaveLength(2);
    expect(rows[1]).toHaveLength(HEADER.length);
    expect(rows[1][1]).toBe('Re:Zero, "Starting" Life\nin Another World');
    expect(rows[1][6]).toBe('');
  });

  it.each([
    [32, '=HYPERLINK("http://evil.test","x")'],
    [33, '+SUM(1,1)'],
    [34, '-2+3'],
    [35, '@cmd'],
  ])('neutraliza fórmulas al inicio de la celda (id %s)', async (malId, title) => {
    const agent = await newUser(app);
    await agent.put(`/api/me/list/${malId}`).send({ status: 'watching' });
    const rows = parseCsv((await download(agent, '?format=csv')).body.slice(1));
    expect(rows[1][1]).toBe(`'${title}`);
  });

  it('conserva tildes y ñ (UTF-8)', async () => {
    const agent = await newUser(app);
    await agent.put('/api/me/list/36').send({ status: 'watched' });
    const rows = parseCsv((await download(agent, '?format=csv')).body.slice(1));
    expect(rows[1][1]).toBe('Shingeki no Kyojin: Ataque a los Titanes — Ñandú');
  });

  it('lista vacía → solo la cabecera', async () => {
    const agent = await newUser(app);
    const res = await download(agent, '?format=csv');
    expect(res.status).toBe(200);
    expect(parseCsv(res.body.slice(1))).toEqual([HEADER]);
  });

  it('status filtra; sin status exporta todo', async () => {
    const agent = await newUser(app);
    await agent.put('/api/me/list/1').send({ status: 'watched' });
    await agent.put('/api/me/list/21').send({ status: 'watching' });
    await agent.put('/api/me/list/36').send({ status: 'dropped' });

    const all = parseCsv((await download(agent, '?format=csv')).body.slice(1));
    expect(all.slice(1).map((r) => r[0]).sort()).toEqual(['1', '21', '36']);
    const watching = parseCsv((await download(agent, '?format=csv&status=watching')).body.slice(1));
    expect(watching.slice(1).map((r) => r[0])).toEqual(['21']);
  });
});

describe.skipIf(!IMPLEMENTED)('exportación JSON (C-1, QA-05)', () => {
  it('cabeceras y forma del documento; items = GET /api/me/list', async () => {
    const agent = await newUser(app, 'ana');
    await agent.put('/api/me/list/1').send({ status: 'watched', score: 9 });
    await agent.put('/api/me/list/21').send({ status: 'watching', episodesWatched: 3 });

    const res = await agent.get('/api/me/export?format=json');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('application/json; charset=utf-8');
    expectDisposition(res, 'ana', 'json');

    expect(Object.keys(res.body).sort()).toEqual(['exportedAt', 'items', 'statusFilter', 'user']);
    expect(new Date(res.body.exportedAt).toISOString()).toBe(res.body.exportedAt);
    expect(res.body.user).toEqual({ username: 'ana' });
    expect(res.body.statusFilter).toBeNull();

    const list = await agent.get('/api/me/list');
    expect(res.body.items).toEqual(list.body.items);
  });

  it('con status: statusFilter refleja el filtro y solo vienen esos', async () => {
    const agent = await newUser(app);
    await agent.put('/api/me/list/1').send({ status: 'watched' });
    await agent.put('/api/me/list/21').send({ status: 'plan_to_watch' });
    const res = await agent.get('/api/me/export?format=json&status=plan_to_watch');
    expect(res.body.statusFilter).toBe('plan_to_watch');
    expect(res.body.items.map((i) => i.malId)).toEqual([21]);
  });

  it('lista vacía → items []', async () => {
    const agent = await newUser(app);
    const res = await agent.get('/api/me/export?format=json');
    expect(res.status).toBe(200);
    expect(res.body.items).toEqual([]);
  });

  it('no expone email ni ids internos', async () => {
    const agent = await newUser(app, 'ana');
    await agent.put('/api/me/list/1').send({ status: 'watched' });
    const raw = JSON.stringify((await agent.get('/api/me/export?format=json')).body);
    expect(raw).not.toContain('@example.com');
    expect(raw).not.toMatch(/"(id|userId|user_id|email|passwordHash)"/);
  });
});

describe.skipIf(!IMPLEMENTED)('exportación: aislamiento entre usuarios (C-1, QA-05)', () => {
  it('cada uno exporta solo su lista, aunque mande parámetros de otro', async () => {
    const ana = await newUser(app, 'ana');
    const beto = await newUser(app, 'beto');
    await ana.put('/api/me/list/1').send({ status: 'watched' });
    await beto.put('/api/me/list/21').send({ status: 'watching' });

    const anaJson = await ana.get('/api/me/export?format=json&username=beto&userId=2');
    expect(anaJson.status === 200 || anaJson.status === 400).toBe(true);
    if (anaJson.status === 200) {
      expect(anaJson.body.user.username).toBe('ana');
      expect(anaJson.body.items.map((i) => i.malId)).toEqual([1]);
    }
    const betoCsv = parseCsv((await download(beto, '?format=csv')).body.slice(1));
    expect(betoCsv.slice(1).map((r) => r[0])).toEqual(['21']);
  });
});

describe.runIf(!IMPLEMENTED)('exportación pendiente', () => {
  it.todo('BACK-05 no ha llegado a esta rama: las pruebas de C-1 se activan al existir src/routes/export.js');
});
