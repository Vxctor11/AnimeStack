// QA-19: títulos en inglés (contrato C-4, PLAN-R4 §1; BACK-17).
// user_anime.title_english: NULL = sin consultar, '' = no tiene inglés. La API devuelve null en los dos casos.
import 'dotenv/config';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useTestDb } from './helpers/testDb.js';
import { animeDetail } from './helpers/fixtures.js';
import { newUser } from './helpers/users.js';
import { HttpError } from '../src/errors.js';

vi.mock('../src/services/catalog/index.js', () => ({
  catalog: { detail: vi.fn() },
}));

const { app } = await import('../src/app.js');
const { pool } = await import('../src/db.js');
const { catalog } = await import('../src/services/catalog/index.js');
const { backfillTitles } = await import('../src/services/englishTitles.js');

useTestDb();

const SERVER_DIR = fileURLToPath(new URL('..', import.meta.url));

const animes = {
  1: animeDetail({ malId: 1, title: 'Cowboy Bebop', titleEnglish: null, episodes: 26 }),
  16498: animeDetail({ malId: 16498, title: 'Shingeki no Kyojin', titleEnglish: 'Attack on Titan', episodes: 25 }),
  5114: animeDetail({ malId: 5114, title: 'Hagane no Renkinjutsushi: Fullmetal Alchemist', titleEnglish: 'Fullmetal Alchemist: Brotherhood', episodes: 64 }),
  777: animeDetail({ malId: 777, title: 'Largo', titleEnglish: 'E'.repeat(400), episodes: 1 }),
};

beforeEach(() => {
  catalog.detail.mockReset();
  catalog.detail.mockImplementation(async (id) => {
    if (!animes[id]) throw new HttpError(404, 'No encontramos ese anime');
    return animes[id];
  });
});

const stored = async (malId) => {
  const [rows] = await pool.query('SELECT title_english, episodes_total FROM user_anime WHERE mal_id = ? ORDER BY id', [malId]);
  return rows;
};
const setEnglish = (malId, value) => pool.query('UPDATE user_anime SET title_english = ? WHERE mal_id = ?', [value, malId]);
const callsFor = (malId) => catalog.detail.mock.calls.filter(([id]) => Number(id) === malId).length;

function run(args, env = {}) {
  const res = spawnSync(process.execPath, args, {
    cwd: SERVER_DIR,
    env: { ...process.env, NODE_ENV: 'test', ...env },
    encoding: 'utf8',
    timeout: 30_000,
  });
  return { code: res.status, stdout: res.stdout, stderr: res.stderr };
}

async function makeFriends(a, b, bName) {
  const sent = await a.post('/api/friends/requests').send({ username: bName });
  await b.post(`/api/friends/requests/${sent.body.friendship.requestId}/accept`);
}

describe('esquema (C-4)', () => {
  it('user_anime.title_english existe: VARCHAR(255) NULL, justo después de title', async () => {
    const [cols] = await pool.query(
      `SELECT COLUMN_NAME AS name, COLUMN_TYPE AS type, IS_NULLABLE AS nullable FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'user_anime' ORDER BY ORDINAL_POSITION`,
    );
    const i = cols.findIndex((c) => c.name === 'title_english');
    expect(i).toBeGreaterThan(-1);
    expect(cols[i]).toMatchObject({ type: 'varchar(255)', nullable: 'YES' });
    expect(cols[i - 1].name).toBe('title');
  });

  it('la migración es idempotente: una segunda pasada no agrega nada y termina bien', () => {
    const first = run(['scripts/migrate.js', '--test']);
    const second = run(['scripts/migrate.js', '--test']);
    expect(first.code, first.stderr).toBe(0);
    expect(second.code, second.stderr).toBe(0);
    expect(second.stdout).not.toMatch(/Columna agregada/);
    expect(second.stdout).toMatch(/Esquema aplicado/);
  });
});

describe('guardar el título en inglés al agregar o refrescar (C-4)', () => {
  it('al agregar: guarda el inglés del catálogo y lo devuelve', async () => {
    const agent = await newUser(app);
    const res = await agent.put('/api/me/list/16498').send({ status: 'watching' });
    expect(res.status).toBe(201);
    expect(res.body.entry).toMatchObject({ title: 'Shingeki no Kyojin', titleEnglish: 'Attack on Titan' });
    expect(await stored(16498)).toEqual([{ title_english: 'Attack on Titan', episodes_total: 25 }]);
  });

  it("al agregar uno sin inglés: guarda '' (consultado) y la API devuelve null", async () => {
    const agent = await newUser(app);
    const res = await agent.put('/api/me/list/1').send({ status: 'watching' });
    expect(res.body.entry.titleEnglish).toBeNull();
    expect((await stored(1))[0].title_english).toBe('');
  });

  it('un inglés demasiado largo se recorta a 255', async () => {
    const agent = await newUser(app);
    const res = await agent.put('/api/me/list/777').send({ status: 'watching' });
    expect(res.body.entry.titleEnglish).toHaveLength(255);
  });

  it('fila con title_english NULL: el PUT consulta el catálogo una vez; los siguientes, ninguna', async () => {
    const agent = await newUser(app);
    await agent.put('/api/me/list/16498').send({ status: 'watching' });
    await setEnglish(16498, null);
    catalog.detail.mockClear();

    const first = await agent.put('/api/me/list/16498').send({ status: 'watched' });
    expect(first.status).toBe(200);
    expect(first.body.entry.titleEnglish).toBe('Attack on Titan');
    expect(callsFor(16498)).toBe(1);
    expect((await stored(16498))[0].title_english).toBe('Attack on Titan');

    await agent.put('/api/me/list/16498').send({ status: 'dropped' });
    await agent.put('/api/me/list/16498').send({ status: 'watching' });
    expect(callsFor(16498)).toBe(1);
  });

  it("fila con title_english '' (ya consultado, sin inglés): el PUT no vuelve a consultar", async () => {
    const agent = await newUser(app);
    await agent.put('/api/me/list/1').send({ status: 'watching' });
    catalog.detail.mockClear();
    const res = await agent.put('/api/me/list/1').send({ status: 'watched' });
    expect(res.status).toBe(200);
    expect(res.body.entry.titleEnglish).toBeNull();
    expect(callsFor(1)).toBe(0);
  });

  it('PATCH (+1) nunca consulta el catálogo, aunque falte el inglés', async () => {
    const agent = await newUser(app);
    await agent.put('/api/me/list/16498').send({ status: 'watching' });
    await setEnglish(16498, null);
    catalog.detail.mockClear();
    const res = await agent.patch('/api/me/list/16498').send({ delta: 1 });
    expect(res.status).toBe(200);
    expect(res.body.entry.titleEnglish).toBeNull();
    expect(catalog.detail).not.toHaveBeenCalled();
  });

  it('si solo faltaba el inglés y el catálogo falla (cuota agotada): 200 sin inglés, y se pide otra vez después', async () => {
    const agent = await newUser(app);
    await agent.put('/api/me/list/16498').send({ status: 'watching', episodesWatched: 2 });
    await setEnglish(16498, null);
    catalog.detail.mockReset();
    catalog.detail.mockRejectedValueOnce(new HttpError(503, 'Cuota agotada'));

    const res = await agent.put('/api/me/list/16498').send({ status: 'watched' });
    expect(res.status).toBe(200);
    expect(res.body.entry).toMatchObject({ status: 'watched', titleEnglish: null });
    expect((await stored(16498))[0].title_english).toBeNull();

    catalog.detail.mockImplementation(async (id) => animes[id]);
    const later = await agent.put('/api/me/list/16498').send({ status: 'watched', score: 9 });
    expect(later.body.entry.titleEnglish).toBe('Attack on Titan');
  });

  it('si falta el total de episodios y el catálogo falla, el error sí se propaga', async () => {
    const agent = await newUser(app);
    await agent.put('/api/me/list/16498').send({ status: 'watching' });
    await pool.query('UPDATE user_anime SET title_english = NULL, episodes_total = NULL WHERE mal_id = 16498');
    catalog.detail.mockReset();
    catalog.detail.mockRejectedValue(new HttpError(503, 'Cuota agotada'));
    expect((await agent.put('/api/me/list/16498').send({ status: 'watched' })).status).toBe(503);
  });

  it('al refrescar por el inglés, un episodes_total ya conocido no se pisa', async () => {
    const agent = await newUser(app);
    await agent.put('/api/me/list/16498').send({ status: 'watching', episodesWatched: 20 });
    await pool.query('UPDATE user_anime SET title_english = NULL, episodes_total = 87 WHERE mal_id = 16498');
    const res = await agent.put('/api/me/list/16498').send({ status: 'watching', episodesWatched: 31 });
    expect(res.status).toBe(200);
    expect(res.body.entry).toMatchObject({ titleEnglish: 'Attack on Titan', episodesTotal: 87, episodesWatched: 31 });
  });
});

describe('titleEnglish en todos los endpoints de C-4', () => {
  async function seed() {
    const ana = await newUser(app, 'ana');
    const beto = await newUser(app, 'beto');
    await makeFriends(ana, beto, 'beto');
    for (const agent of [ana, beto]) {
      await agent.put('/api/me/list/16498').send({ status: 'watched', score: 9 });
      await agent.put('/api/me/list/1').send({ status: 'watched', score: 8 });
    }
    await beto.put('/api/me/list/5114').send({ status: 'watched', score: 10 });
    return { ana, beto };
  }
  const expectTitles = (items) => {
    const byId = Object.fromEntries(items.map((i) => [i.malId, i]));
    expect(byId[16498]).toHaveProperty('titleEnglish', 'Attack on Titan');
    expect(byId[1]).toHaveProperty('titleEnglish', null); // '' en la base → null
  };

  it('GET /api/me/list y GET /api/me/list/:malId', async () => {
    const { ana } = await seed();
    expectTitles((await ana.get('/api/me/list')).body.items);
    expect((await ana.get('/api/me/list/1')).body.entry).toHaveProperty('titleEnglish', null);
    expect((await ana.get('/api/me/list/16498')).body.entry.titleEnglish).toBe('Attack on Titan');
  });

  it('PUT y PATCH /api/me/list/:malId', async () => {
    const { ana } = await seed();
    expect((await ana.put('/api/me/list/16498').send({ status: 'watching' })).body.entry.titleEnglish).toBe('Attack on Titan');
    // (estaba en Visto con 25/25: un +1 daría 400, así que se cambia la nota)
    expect((await ana.patch('/api/me/list/16498').send({ score: 10 })).body.entry.titleEnglish).toBe('Attack on Titan');
    expect((await ana.patch('/api/me/list/1').send({ score: 7 })).body.entry).toHaveProperty('titleEnglish', null);
  });

  it('GET /api/users/:username/list', async () => {
    const { ana } = await seed();
    const res = await ana.get('/api/users/beto/list');
    expect(res.status).toBe(200);
    expectTitles(res.body.items);
  });

  it('GET /api/public/share/:token (sin sesión)', async () => {
    const { ana } = await seed();
    const { link } = (await ana.post('/api/me/share-links').send({ status: null })).body;
    const res = await request(app).get(`/api/public/share/${link.token}`);
    expect(res.status).toBe(200);
    expectTitles(res.body.items);
  });

  it('GET /api/friends/:username/compare: common[] y recommendations[]', async () => {
    const { ana } = await seed();
    const res = await ana.get('/api/friends/beto/compare');
    expect(res.status).toBe(200);
    expectTitles(res.body.common);
    expect(res.body.recommendations[0]).toMatchObject({ malId: 5114, titleEnglish: 'Fullmetal Alchemist: Brotherhood' });
  });
});

describe('compare ordena por el título que se muestra (inglés, o el original si no hay)', () => {
  // Mostrado: Alpha / Alpha-jp / Zulu. Por el original sería Alpha-jp, Beta, Zeta.
  const COMMON = {
    101: animeDetail({ malId: 101, title: 'Zeta', titleEnglish: 'Alpha', episodes: 1 }),
    102: animeDetail({ malId: 102, title: 'Alpha-jp', titleEnglish: null, episodes: 1 }),
    103: animeDetail({ malId: 103, title: 'Beta', titleEnglish: 'Zulu', episodes: 1 }),
  };
  // Misma nota (empate): mostrado Apple / Mango / Zebra. Por el original: Banana, Mango, Zeta2.
  const RECS = {
    201: animeDetail({ malId: 201, title: 'Zeta2', titleEnglish: 'Apple', episodes: 1 }),
    202: animeDetail({ malId: 202, title: 'Mango', titleEnglish: null, episodes: 1 }),
    203: animeDetail({ malId: 203, title: 'Banana', titleEnglish: 'Zebra', episodes: 1 }),
  };

  it('common por nombre visible y recommendations desempatadas por nombre visible', async () => {
    Object.assign(animes, COMMON, RECS);
    const ana = await newUser(app, 'ana');
    const beto = await newUser(app, 'beto');
    await makeFriends(ana, beto, 'beto');
    for (const id of Object.keys(COMMON)) {
      await ana.put(`/api/me/list/${id}`).send({ status: 'watched', score: 7 });
      await beto.put(`/api/me/list/${id}`).send({ status: 'watched', score: 7 });
    }
    for (const id of Object.keys(RECS)) await beto.put(`/api/me/list/${id}`).send({ status: 'watched', score: 8 });

    const res = await ana.get('/api/friends/beto/compare');
    expect(res.body.common.map((c) => c.malId)).toEqual([101, 102, 103]);
    expect(res.body.recommendations.map((r) => r.malId)).toEqual([201, 202, 203]);
  });
});

describe('relleno de títulos: backfillTitles (BACK-17)', () => {
  const quiet = () => {};
  const fakeCatalog = (impl) => ({ detail: vi.fn(impl) });

  // Dos usuarios con los mismos animes, todo en NULL (como antes de la migración).
  async function seedPending(ids) {
    for (const name of ['ana', 'beto']) {
      const agent = await newUser(app, name);
      for (const id of ids) await agent.put(`/api/me/list/${id}`).send({ status: 'watching' });
    }
    await pool.query('UPDATE user_anime SET title_english = NULL');
  }

  it('consulta cada mal_id una sola vez (aunque lo tengan varios usuarios) y guarda inglés o ""', async () => {
    await seedPending([1, 16498]);
    const cat = fakeCatalog(async (id) => animes[id]);
    const r = await backfillTitles({ pool, catalog: cat, log: quiet });
    expect(r).toEqual({ pending: 2, requested: 2, saved: 2, failed: 0, aborted: false });
    expect(cat.detail.mock.calls.map(([id]) => Number(id)).sort((a, b) => a - b)).toEqual([1, 16498]);
    expect((await stored(16498)).map((x) => x.title_english)).toEqual(['Attack on Titan', 'Attack on Titan']);
    expect((await stored(1)).map((x) => x.title_english)).toEqual(['', '']);
  });

  it('es idempotente: una segunda pasada no consulta ni cambia nada', async () => {
    await seedPending([1, 16498]);
    await backfillTitles({ pool, catalog: fakeCatalog(async (id) => animes[id]), log: quiet });
    const cat = fakeCatalog(async (id) => animes[id]);
    expect(await backfillTitles({ pool, catalog: cat, log: quiet })).toEqual({ pending: 0, requested: 0, saved: 0, failed: 0, aborted: false });
    expect(cat.detail).not.toHaveBeenCalled();
  });

  it('si otra fila del mismo mal_id ya tiene el dato, lo copia sin consultar', async () => {
    await seedPending([16498]);
    await pool.query("UPDATE user_anime SET title_english = 'Attack on Titan' WHERE id = (SELECT id FROM (SELECT MIN(id) AS id FROM user_anime) t)");
    const cat = fakeCatalog(async (id) => animes[id]);
    const r = await backfillTitles({ pool, catalog: cat, log: quiet });
    expect(r).toMatchObject({ pending: 1, requested: 0, saved: 1 });
    expect(cat.detail).not.toHaveBeenCalled();
    expect((await stored(16498)).map((x) => x.title_english)).toEqual(['Attack on Titan', 'Attack on Titan']);
  });

  it('conserva updated_at (rellenar no reordena las listas)', async () => {
    await seedPending([1, 16498]);
    await pool.query("UPDATE user_anime SET updated_at = '2020-01-02 03:04:05'");
    await backfillTitles({ pool, catalog: fakeCatalog(async (id) => animes[id]), log: quiet });
    const [rows] = await pool.query("SELECT COUNT(*) AS n FROM user_anime WHERE updated_at <> '2020-01-02 03:04:05'");
    expect(Number(rows[0].n)).toBe(0);
  });

  it('un 404 deja NULL, cuenta como fallo y no corta', async () => {
    await seedPending([1, 16498]);
    const cat = fakeCatalog(async (id) => {
      if (Number(id) === 1) throw new HttpError(404, 'No encontramos ese anime');
      return animes[id];
    });
    const r = await backfillTitles({ pool, catalog: cat, log: quiet });
    expect(r).toEqual({ pending: 2, requested: 2, saved: 1, failed: 1, aborted: false });
    expect((await stored(1)).map((x) => x.title_english)).toEqual([null, null]);
    expect((await stored(16498))[0].title_english).toBe('Attack on Titan');
  });

  it('un 503 (cuota) corta en seco y deja el resto en NULL', async () => {
    await seedPending([1, 16498]); // orden por mal_id: 1 primero
    const cat = fakeCatalog(async () => {
      throw new HttpError(503, 'Cuota agotada');
    });
    const r = await backfillTitles({ pool, catalog: cat, log: quiet });
    expect(r).toEqual({ pending: 2, requested: 1, saved: 0, failed: 1, aborted: true });
    expect(cat.detail).toHaveBeenCalledTimes(1);
    expect((await stored(16498))[0].title_english).toBeNull();
  });

  it('3 fallos seguidos (no 404) cortan; los 404 no cuentan como seguidos', async () => {
    const ids = [101, 102, 103, 104, 105];
    for (const id of ids) animes[id] = animeDetail({ malId: id, title: `A${id}`, titleEnglish: `E${id}`, episodes: 1 });
    await seedPending(ids);

    const failing = fakeCatalog(async () => {
      throw new HttpError(502, 'Error del catálogo');
    });
    expect(await backfillTitles({ pool, catalog: failing, log: quiet })).toEqual({ pending: 5, requested: 3, saved: 0, failed: 3, aborted: true });

    const only404 = fakeCatalog(async () => {
      throw new HttpError(404, 'No encontramos ese anime');
    });
    expect(await backfillTitles({ pool, catalog: only404, log: quiet })).toEqual({ pending: 5, requested: 5, saved: 0, failed: 5, aborted: false });
  });
});

describe('script npm run db:backfill-titles (catálogo fixture, sin red)', () => {
  // El proceso hijo usa el catálogo fixture: conoce 1, 21 y 5114; el 424242 no existe → 404.
  async function seedPending(ids) {
    const agent = await newUser(app, 'ana');
    animes[424242] = animeDetail({ malId: 424242, title: 'Inexistente', episodes: 1 });
    for (const id of ids) await agent.put(`/api/me/list/${id}`).send({ status: 'watching' });
    await pool.query('UPDATE user_anime SET title_english = NULL');
  }
  const script = () => run(['scripts/backfill-titles.js'], { CATALOG_PROVIDER: 'fixture' });

  it('sin fallos: sale con 0, y una segunda corrida no tiene pendientes', async () => {
    await seedPending([1, 5114]);
    const first = script();
    expect(first.code, first.stderr).toBe(0);
    expect(first.stdout).toMatch(/pendientes: 2 · consultas: 2 · guardados: 2 · fallidos: 0/);
    expect((await stored(5114))[0].title_english).toEqual(expect.any(String));

    const second = script();
    expect(second.code, second.stderr).toBe(0);
    expect(second.stdout).toMatch(/pendientes: 0 · consultas: 0/);
  });

  it('con algún fallo (404): sale con 1 y guarda los demás', async () => {
    await seedPending([1, 424242]);
    const res = script();
    expect(res.code).toBe(1);
    expect(res.stdout).toMatch(/guardados: 1 · fallidos: 1/);
    expect((await stored(424242))[0].title_english).toBeNull();
  });
});
