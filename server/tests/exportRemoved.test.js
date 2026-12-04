// QA-22: la exportación CSV/JSON ya no existe (contrato C-1 v4 enmendado, PLAN-R7 §1; BACK-20).
// /api/me/export se comporta como cualquier ruta desconocida bajo /api/me: 404 con sesión y
// 401 sin sesión (accountRouter pide sesión para todo /api/me; no se cambia por esta ruta).
// El enlace público para compartir la lista se queda igual.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { describe, it, expect, vi } from 'vitest';
import { es } from '../src/i18n/es.js';
import { en } from '../src/i18n/en.js';
import { useTestDb } from './helpers/testDb.js';
import { newUser } from './helpers/users.js';

// Catálogo `fixture` (sin red), el mismo que usa el E2E.
vi.mock('../src/services/catalog/index.js', async () => {
  const { createFixtureProvider } = await import('../src/services/catalog/fixture.js');
  return { catalog: createFixtureProvider() };
});
const { app } = await import('../src/app.js');

useTestDb();

const SRC = fileURLToPath(new URL('../src', import.meta.url));
const NOT_FOUND = { es: { error: 'Ruta no encontrada' }, en: { error: 'Route not found' } };
const LOGIN = { es: { error: 'Necesitas iniciar sesión' }, en: { error: 'You need to log in' } };
const PATHS = [
  '/api/me/export',
  '/api/me/export?format=csv',
  '/api/me/export?format=json&status=watched',
  '/api/me/export?format=csv&sep=semicolon',
  '/api/me/export/',
];

describe('GET /api/me/export ya no existe (C-1 v4)', () => {
  it.each(PATHS)('%s sin sesión → 401, igual que /api/me/no-existe (es y en)', async (path) => {
    for (const lang of ['es', 'en']) {
      const res = await request(app).get(path).set('Accept-Language', lang);
      expect(res.status).toBe(401);
      expect(res.body).toEqual(LOGIN[lang]);
      expect(res.headers['content-disposition']).toBeUndefined();
      const control = await request(app).get('/api/me/no-existe').set('Accept-Language', lang);
      expect([control.status, control.body]).toEqual([res.status, res.body]);
    }
  });

  it.each(PATHS)('%s con sesión → 404, en es y en en', async (path) => {
    const agent = await newUser(app, 'exportador');
    expect((await agent.put('/api/me/list/1').send({ status: 'watching' })).status).toBeLessThan(500);
    for (const lang of ['es', 'en']) {
      const res = await agent.get(path).set('Accept-Language', lang);
      expect(res.status).toBe(404);
      expect(res.body).toEqual(NOT_FOUND[lang]);
      expect(res.headers['content-type']).toMatch(/application\/json/);
    }
  });

  it('otros métodos sobre /api/me/export: 404 con sesión y 401 sin ella', async () => {
    const agent = await newUser(app, 'metodos');
    for (const method of ['post', 'put', 'patch', 'delete']) {
      expect((await agent[method]('/api/me/export')).status, method).toBe(404);
      expect((await request(app)[method]('/api/me/export')).status, `${method} sin sesión`).toBe(401);
    }
  });
});

describe('no queda código de la exportación', () => {
  const files = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (name.endsWith('.js')) files.push(path);
    }
  };
  walk(SRC);

  it('sin routes/export.js ni services/csv.js', () => {
    expect(existsSync(join(SRC, 'routes', 'export.js'))).toBe(false);
    expect(existsSync(join(SRC, 'services', 'csv.js'))).toBe(false);
  });

  it('nada monta ni importa la exportación, ni usa exportQuery', () => {
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      expect(text, file).not.toMatch(/exportRouter|exportQuery|\/me\/export|services\/csv|toCsv/);
    }
  });

  it('los diccionarios ya no tienen validation.export.*', () => {
    for (const dict of [es, en]) {
      expect(Object.keys(dict).filter((k) => k.startsWith('validation.export'))).toEqual([]);
    }
  });
});

describe('el enlace público se queda', () => {
  it('crear → abrir sin sesión → revocar → 404 amigable', async () => {
    const agent = await newUser(app, 'compartidor');
    expect((await agent.put('/api/me/list/1').send({ status: 'watched', score: 9 })).status).toBeLessThan(300);
    const created = await agent.post('/api/me/share-links').send({ status: null });
    expect(created.status).toBe(201);
    const { token, id } = created.body.link;

    const open = await request(app).get(`/api/public/share/${token}`);
    expect(open.status).toBe(200);
    expect(open.body.owner).toEqual({ username: 'compartidor' });
    expect(open.body.items.map((i) => i.malId)).toEqual([1]);

    expect((await agent.delete(`/api/me/share-links/${id}`)).status).toBeLessThan(300);
    const gone = await request(app).get(`/api/public/share/${token}`).set('Accept-Language', 'en');
    expect(gone.status).toBe(404);
    expect(gone.body).toEqual({ error: 'This link does not exist or is no longer available' });
  });
});
