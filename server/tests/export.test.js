// Contrato C-1 (PLAN.md §2) y C-1 v2 (PLAN-R3 §1): GET /api/me/export?format=csv|json&status=…&sep=comma|semicolon
import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import { useTestDb } from './helpers/testDb.js';
import { animeDetail } from './helpers/fixtures.js';
import { newUser } from './helpers/users.js';
import { parseCsv } from './helpers/csv.js';
import { HttpError } from '../src/errors.js';

vi.mock('../src/services/catalog/index.js', () => ({
  catalog: { detail: vi.fn() },
}));

const { app } = await import('../src/app.js');
const { catalog } = await import('../src/services/catalog/index.js');

useTestDb();

// C-1 v3 (PLAN-R4 §1): title_english va justo después de title.
const HEADER = ['mal_id', 'title', 'title_english', 'status', 'episodes_watched', 'episodes_total', 'score', 'genres', 'updated_at'];
// Índice de cada columna por nombre: las pruebas no dependen de la posición.
const C = Object.fromEntries(HEADER.map((name, i) => [name, i]));
const animes = {
  1: animeDetail({ malId: 1, title: 'Cowboy Bebop', episodes: 26, genres: ['Action', 'Sci-Fi'] }),
  21: animeDetail({ malId: 21, title: 'One Piece', episodes: null, genres: ['Action', 'Adventure'] }),
  31: animeDetail({ malId: 31, title: 'Re:Zero, "Starting" Life\nin Another World', episodes: 25, genres: [] }),
  32: animeDetail({ malId: 32, title: '=HYPERLINK("http://evil.test","x")', episodes: 12, genres: ['Drama'] }),
  33: animeDetail({ malId: 33, title: '+SUM(1,1)', episodes: 12 }),
  34: animeDetail({ malId: 34, title: '-2+3', episodes: 12 }),
  35: animeDetail({ malId: 35, title: '@cmd', episodes: 12 }),
  36: animeDetail({ malId: 36, title: 'Shingeki no Kyojin: Ataque a los Titanes — Ñandú', episodes: 25 }),
  37: animeDetail({ malId: 37, title: 'Steins;Gate', episodes: 24, genres: ['Sci-Fi', 'Thriller'] }),
  38: animeDetail({ malId: 38, title: 'Hello, World', episodes: 1, genres: ['Romance'] }),
  39: animeDetail({ malId: 39, title: 'Shingeki no Kyojin', titleEnglish: 'Attack on Titan', episodes: 25 }),
  40: animeDetail({ malId: 40, title: 'Kimi no Na wa.', titleEnglish: 'Your Name; Director Cut, "Special"', episodes: 1 }),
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

describe('exportación: sesión y validación (C-1, QA-05)', () => {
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

describe('exportación CSV (C-1, QA-05)', () => {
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
    expect(body.replace(/\r\n/g, '')).not.toContain('\r'); // sin \r sueltos

    const [header, row] = parseCsv(body);
    expect(header).toEqual(HEADER);
    expect(row).toHaveLength(HEADER.length);
    expect(row[C.mal_id]).toBe('1');
    expect(row[C.title]).toBe('Cowboy Bebop');
    expect(row[C.title_english]).toBe(''); // el catálogo simulado no tiene inglés para este
    expect(row[C.status]).toBe('watching');
    expect(row[C.episodes_watched]).toBe('5');
    expect(row[C.episodes_total]).toBe('26');
    expect(row[C.score]).toBe('8');
    expect(row[C.genres]).toBe('Action|Sci-Fi');
    expect(row[C.updated_at]).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/);
  });

  it('los vacíos quedan vacíos: sin nota, sin total, sin géneros', async () => {
    const agent = await newUser(app);
    await agent.put('/api/me/list/21').send({ status: 'plan_to_watch' });
    const rows = parseCsv((await download(agent, '?format=csv')).body.slice(1));
    const row = rows.find((r) => r[0] === '21');
    expect(row[C.episodes_total]).toBe('');
    expect(row[C.score]).toBe('');
    expect(row[C.title_english]).toBe('');
    expect(row).not.toContain('null');
    expect(row).not.toContain('undefined');
  });

  it('escapa comas, comillas y saltos de línea según RFC 4180', async () => {
    const agent = await newUser(app);
    await agent.put('/api/me/list/31').send({ status: 'watching' });
    const rows = parseCsv((await download(agent, '?format=csv')).body.slice(1));
    expect(rows).toHaveLength(2);
    expect(rows[1]).toHaveLength(HEADER.length);
    expect(rows[1][C.title]).toBe('Re:Zero, "Starting" Life\nin Another World');
    expect(rows[1][C.genres]).toBe('');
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
    expect(rows[1][C.title]).toBe(`'${title}`);
  });

  it('conserva tildes y ñ (UTF-8)', async () => {
    const agent = await newUser(app);
    await agent.put('/api/me/list/36').send({ status: 'watched' });
    const rows = parseCsv((await download(agent, '?format=csv')).body.slice(1));
    expect(rows[1][C.title]).toBe('Shingeki no Kyojin: Ataque a los Titanes — Ñandú');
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

describe('exportación JSON (C-1, QA-05)', () => {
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

describe('exportación: aislamiento entre usuarios (C-1, QA-05)', () => {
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

describe('exportación CSV: separador (C-1 v2, QA-11)', () => {
  async function seed() {
    const agent = await newUser(app, 'ana');
    await agent.put('/api/me/list/37').send({ status: 'watched', score: 10 });
    await agent.put('/api/me/list/38').send({ status: 'watching', episodesWatched: 1 });
    await agent.put('/api/me/list/31').send({ status: 'plan_to_watch' });
    return agent;
  }
  const byId = (rows) => Object.fromEntries(rows.slice(1).map((r) => [r[0], r]));

  it('sin sep usa coma, y es idéntico a sep=comma', async () => {
    const agent = await seed();
    const plain = await download(agent, '?format=csv');
    const comma = await download(agent, '?format=csv&sep=comma');
    expect(plain.status).toBe(200);
    expect(comma.status).toBe(200);
    expect(plain.body.slice(1).split('\r\n')[0]).toBe(HEADER.join(','));
    expect(comma.body).toBe(plain.body);

    const rows = byId(parseCsv(plain.body.slice(1)));
    expect(rows['37'][C.title]).toBe('Steins;Gate');
    expect(rows['38'][C.title]).toBe('Hello, World');
    expect(plain.body).toContain('"Hello, World"');
  });

  it('sep=semicolon: separa con ; y escapa el título con ; (el de , sigue intacto)', async () => {
    const agent = await seed();
    const res = await download(agent, '?format=csv&sep=semicolon');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('text/csv; charset=utf-8');
    expectDisposition(res, 'ana', 'csv');
    expect(res.body.startsWith('﻿')).toBe(true);

    const body = res.body.slice(1);
    expect(body.split('\r\n')[0]).toBe(HEADER.join(';'));
    expect(body.replace(/\r\n/g, '')).not.toContain('\r');
    expect(body).toContain('"Steins;Gate"');

    const rows = parseCsv(body, ';');
    expect(rows).toHaveLength(4);
    for (const row of rows) expect(row).toHaveLength(HEADER.length);
    const ids = byId(rows);
    expect(ids['37'].slice(C.title, C.genres + 1)).toEqual(['Steins;Gate', '', 'watched', '24', '24', '10', 'Sci-Fi|Thriller']);
    expect(ids['38'][C.title]).toBe('Hello, World');
    expect(ids['38'][C.genres]).toBe('Romance');
    expect(ids['31'][C.title]).toBe('Re:Zero, "Starting" Life\nin Another World');
  });

  it('sep=semicolon respeta el filtro status y la neutralización de fórmulas', async () => {
    const agent = await seed();
    await agent.put('/api/me/list/33').send({ status: 'watched' });
    const rows = parseCsv((await download(agent, '?format=csv&status=watched&sep=semicolon')).body.slice(1), ';');
    expect(rows.slice(1).map((r) => r[0]).sort()).toEqual(['33', '37']);
    expect(byId(rows)['33'][C.title]).toBe("'+SUM(1,1)");
  });

  it.each([['tab'], ['Semicolon'], ['COMMA'], ['%3B'], ['pipe']])('sep=%s → 400 en español con fields.sep', async (sep) => {
    const agent = await newUser(app);
    const res = await agent.get(`/api/me/export?format=csv&sep=${sep}`);
    expect(res.status).toBe(400);
    expect(res.body.error).toEqual(expect.any(String));
    expect(res.body.fields).toHaveProperty('sep');
    expect(res.body.fields.sep).toEqual(expect.any(String));
    expect(res.body.fields.sep).not.toMatch(/^Invalid|expected/i);
  });

  it.each([
    ['vacío', '?format=csv&sep='],
    ['repetido', '?format=csv&sep=comma&sep=semicolon'],
    ['inválido con json', '?format=json&sep=tab'],
  ])('sep %s → 400 con el mensaje del contrato', async (_, query) => {
    const agent = await newUser(app);
    const res = await agent.get(`/api/me/export${query}`);
    expect(res.status).toBe(400);
    expect(res.body.fields.sep).toBe('El separador debe ser comma o semicolon');
  });

  it('con sep=semicolon una coma sola no se entrecomilla', async () => {
    const agent = await seed();
    const body = (await download(agent, '?format=csv&sep=semicolon')).body;
    expect(body).toContain(';Hello, World;');
    expect(body).not.toContain('"Hello, World"');
  });

  it('con format=json se acepta sep y no cambia el documento', async () => {
    const agent = await seed();
    const plain = await agent.get('/api/me/export?format=json');
    for (const sep of ['comma', 'semicolon']) {
      const res = await agent.get(`/api/me/export?format=json&sep=${sep}`);
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toBe('application/json; charset=utf-8');
      expectDisposition(res, 'ana', 'json');
      const { exportedAt, ...rest } = res.body;
      const { exportedAt: _, ...base } = plain.body;
      expect(exportedAt).toEqual(expect.any(String));
      expect(rest).toEqual(base);
    }
  });
});

describe('exportación con títulos en inglés (C-1 v3, QA-19)', () => {
  async function seed() {
    const agent = await newUser(app, 'ana');
    await agent.put('/api/me/list/39').send({ status: 'watched', score: 9 });
    await agent.put('/api/me/list/1').send({ status: 'watching' });
    return agent;
  }
  const byId = (rows) => Object.fromEntries(rows.slice(1).map((r) => [r[C.mal_id], r]));

  it('CSV: title_english va justo después de title; vacío si no tiene inglés', async () => {
    const agent = await seed();
    const rows = parseCsv((await download(agent, '?format=csv')).body.slice(1));
    expect(rows[0]).toEqual(HEADER);
    expect(rows[0].indexOf('title_english')).toBe(rows[0].indexOf('title') + 1);
    const ids = byId(rows);
    expect(ids['39'].slice(C.title, C.status + 1)).toEqual(['Shingeki no Kyojin', 'Attack on Titan', 'watched']);
    expect(ids['1'][C.title_english]).toBe('');
  });

  it('CSV con sep=semicolon: un inglés con ; , y comillas se escapa y vuelve intacto', async () => {
    const agent = await newUser(app);
    await agent.put('/api/me/list/40').send({ status: 'watched' });
    const body = (await download(agent, '?format=csv&sep=semicolon')).body.slice(1);
    expect(body.split('\r\n')[0]).toBe(HEADER.join(';'));
    const [, row] = parseCsv(body, ';');
    expect(row).toHaveLength(HEADER.length);
    expect(row[C.title_english]).toBe('Your Name; Director Cut, "Special"');
  });

  it('JSON: cada item lleva titleEnglish (string o null, nunca "")', async () => {
    const agent = await seed();
    const { items } = (await agent.get('/api/me/export?format=json')).body;
    const byMal = Object.fromEntries(items.map((i) => [i.malId, i]));
    expect(byMal[39].titleEnglish).toBe('Attack on Titan');
    expect(byMal[1]).toHaveProperty('titleEnglish', null);
  });
});
