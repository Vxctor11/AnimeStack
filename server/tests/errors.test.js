// QA-08: errores de entrada (BACK-06). URL mal codificada → 400; en /api/public/* → 404 (contrato C-2).
// Campo de más en un body estricto → mensaje en español.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import { useTestDb } from './helpers/testDb.js';
import { animeDetail } from './helpers/fixtures.js';
import { newUser } from './helpers/users.js';

vi.mock('../src/services/catalog/index.js', () => ({
  catalog: { detail: vi.fn(), search: vi.fn(), seasonNow: vi.fn(), top: vi.fn() },
}));

const { app } = await import('../src/app.js');
const { catalog } = await import('../src/services/catalog/index.js');

useTestDb();

beforeEach(() => {
  catalog.detail.mockReset();
  catalog.detail.mockResolvedValue(animeDetail({ malId: 1, title: 'Cowboy Bebop', episodes: 26 }));
});

describe('URL con %XX mal formado (BACK-06, N-01)', () => {
  it.each(['/api/users/%E0%A4%A', '/api/users/%', '/api/anime/%E0', '/api/me/list/%ZZ', '/api/friends/%C3/compare'])(
    '%s con sesión → 400 «La dirección no es válida», nunca 500',
    async (url) => {
      const agent = await newUser(app);
      const res = await agent.get(url);
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: 'La dirección no es válida' });
    },
  );

  it('sin sesión la ruta protegida no llega a decodificar: 401 o 400, nunca 500', async () => {
    const res = await request(app).get('/api/users/%E0%A4%A');
    expect([400, 401]).toContain(res.status);
  });

  it('en /api/public/* se mantiene 404, igual que un token inexistente (contrato C-2)', async () => {
    const res = await request(app).get('/api/public/share/%E0%A4%A');
    const missing = await request(app).get(`/api/public/share/${'A'.repeat(43)}`);
    expect(res.status).toBe(404);
    expect(res.body).toEqual(missing.body);
  });
});

describe('campos de más en bodies estrictos (BACK-06, N-02)', () => {
  it('PUT de la lista: fields._ = «Campo no permitido: title»', async () => {
    const agent = await newUser(app);
    const res = await agent.put('/api/me/list/1').send({ status: 'watching', title: 'Hackeado' });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Revisa los datos enviados');
    expect(res.body.fields).toEqual({ _: 'Campo no permitido: title' });
  });

  it('varios campos de más se listan todos', async () => {
    const agent = await newUser(app);
    const res = await agent.put('/api/me/list/1').send({ status: 'watching', title: 'x', userId: 2 });
    expect(res.body.fields._).toMatch(/^Campo no permitido: /);
    expect(res.body.fields._).toContain('title');
    expect(res.body.fields._).toContain('userId');
  });

  it.each([
    ['solicitud de amistad', 'post', '/api/friends/requests', { username: 'beto', extra: 1 }],
    ['enlace público', 'post', '/api/me/share-links', { status: null, token: 'x' }],
    ['cambio de nombre', 'patch', '/api/me/account/username', { username: 'nuevo', password: 'x', admin: true }],
  ])('%s: ningún mensaje en inglés', async (_, method, url, body) => {
    const agent = await newUser(app);
    const res = await agent[method](url).send(body);
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).not.toMatch(/Unrecognized|key\(s\)/i);
    expect(Object.values(res.body.fields).join(' ')).toMatch(/Campo no permitido/);
  });
});
