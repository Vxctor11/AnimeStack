// QA-20: idioma según Accept-Language (contrato C-5, PLAN-R5 §1; BACK-18).
// es… → español; cualquier otro valor → inglés; sin cabecera → español.
// Respuestas con Content-Language y Vary: Accept-Language. Diccionarios es/en con las mismas claves.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useTestDb } from './helpers/testDb.js';
import { animeDetail } from './helpers/fixtures.js';
import { newUser } from './helpers/users.js';
import { HttpError } from '../src/errors.js';

vi.mock('../src/services/catalog/index.js', () => ({
  catalog: { detail: vi.fn() },
}));

const { app } = await import('../src/app.js');
const { catalog } = await import('../src/services/catalog/index.js');
const { es } = await import('../src/i18n/es.js');
const { en } = await import('../src/i18n/en.js');
const { DICTIONARIES, translate, msg } = await import('../src/i18n/index.js');

useTestDb();

const SRC_DIR = fileURLToPath(new URL('../src', import.meta.url));
const NAMESPACES = [...new Set(Object.keys(es).map((k) => k.split('.')[0]))];
const placeholders = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// ¿El texto es un valor del diccionario de ese idioma (con los {x} ya sustituidos)?
const matchesDictionary = (lang, text) =>
  Object.values(DICTIONARIES[lang]).some((value) => new RegExp(`^${escapeRe(value).replace(/\\\{\w+\\\}/g, '.+')}$`).test(text));

beforeEach(() => {
  catalog.detail.mockReset();
  catalog.detail.mockImplementation(async (id) => {
    if (id !== 1) throw new HttpError(404, 'catalog.notFound');
    return animeDetail({ malId: 1, title: 'Cowboy Bebop', titleEnglish: 'Cowboy Bebop', episodes: 26 });
  });
});

const get = (path, lang) => {
  const req = request(app).get(path);
  return lang === undefined ? req : req.set('Accept-Language', lang);
};

describe('elección del idioma (C-5)', () => {
  it.each([
    [undefined, 'es'],
    ['', 'es'],
    ['es', 'es'],
    ['ES', 'es'],
    ['es-MX', 'es'],
    ['es-ES,es;q=0.9,en;q=0.8', 'es'],
    ['  es-AR', 'es'],
    ['en', 'en'],
    ['en-US,en;q=0.9', 'en'],
    ['fr', 'en'],
    ['*', 'en'],
    ['pt-BR,es;q=0.9', 'en'], // solo cuenta el principio de la cabecera
    ['zz-invalid;;;', 'en'],
  ])('Accept-Language %j → %s, con Content-Language y Vary', async (header, lang) => {
    const res = await get('/api/no-existe', header);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: lang === 'es' ? 'Ruta no encontrada' : 'Route not found' });
    expect(res.headers['content-language']).toBe(lang);
    expect(res.headers.vary).toMatch(/accept-language/i);
  });

  it('las respuestas correctas también llevan Content-Language y Vary', async () => {
    for (const [header, lang] of [[undefined, 'es'], ['en-GB', 'en']]) {
      const res = await get('/api/health', header);
      expect(res.status).toBe(200);
      expect(res.headers['content-language']).toBe(lang);
      expect(res.headers.vary).toMatch(/accept-language/i);
    }
  });

  it('Vary conserva Origin (CORS) además de Accept-Language', async () => {
    const res = await request(app).get('/api/health').set('Origin', 'http://localhost:5173');
    const vary = res.headers.vary.split(',').map((v) => v.trim().toLowerCase());
    expect(vary).toContain('accept-language');
    expect(vary).toContain('origin');
  });
});

describe('errores traducidos', () => {
  it('401 sin sesión', async () => {
    expect((await get('/api/me/list')).body).toEqual({ error: 'Necesitas iniciar sesión' });
    expect((await get('/api/me/list', 'en')).body).toEqual({ error: 'You need to log in' });
  });

  it('JSON mal formado, cuerpo que no es objeto y cuerpo demasiado grande', async () => {
    const post = (body, lang) =>
      request(app).post('/api/auth/login').set('Content-Type', 'application/json').set('Accept-Language', lang).send(body);
    expect((await post('{malo', 'es')).body).toEqual({ error: 'El cuerpo de la petición no es JSON válido' });
    expect((await post('{malo', 'en')).body).toEqual({ error: 'The request body is not valid JSON' });
    // BACK-18 3af3841: un array no tiene campos que señalar → common.invalidBody, sin fields.
    for (const [lang, error] of [['es', 'El cuerpo de la petición no es válido'], ['en', 'The request body is not valid']]) {
      const res = await post('[1,2]', lang);
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error });
    }
    const big = JSON.stringify({ login: 'x'.repeat(30_000), password: 'y' });
    expect((await post(big, 'en')).body).toEqual({ error: 'The request is too large' });
    expect((await post(big, 'es')).body).toEqual({ error: 'La petición es demasiado grande' });
  });

  it('los fields de validación de zod van traducidos (registro)', async () => {
    const body = { username: 'a', email: 'no-es-email', password: '123' };
    const esRes = await request(app).post('/api/auth/register').send(body);
    expect(esRes.status).toBe(400);
    expect(esRes.body).toEqual({
      error: 'Revisa los datos enviados',
      fields: {
        username: 'Usa de 3 a 30 caracteres: letras, números o guion bajo',
        email: 'El email no es válido',
        password: 'La contraseña debe tener al menos 8 caracteres',
      },
    });
    const enRes = await request(app).post('/api/auth/register').set('Accept-Language', 'en-US').send(body);
    expect(enRes.status).toBe(400);
    expect(enRes.body).toEqual({
      error: 'Check the information you sent',
      fields: {
        username: 'Use 3 to 30 characters: letters, numbers or underscore',
        email: 'The email is not valid',
        password: 'The password must be at least 8 characters',
      },
    });
  });

  it('campos que faltan y tipos incorrectos, en inglés', async () => {
    const res = await request(app).post('/api/auth/register').set('Accept-Language', 'en').send({ username: 5 });
    expect(res.body.fields).toEqual({
      username: 'Username is required',
      email: 'Email is required',
      password: 'Password is required',
    });
  });

  it('campo no permitido (unrecognized_keys) con {fields} sustituido', async () => {
    const agent = await newUser(app, 'poliglota');
    const body = { status: 'watching', foo: 1, bar: 2 };
    const esRes = await agent.put('/api/me/list/1').send(body);
    expect(esRes.status).toBe(400);
    expect(esRes.body.fields).toEqual({ _: 'Campo no permitido: foo, bar' });
    const enRes = await agent.put('/api/me/list/1').set('Accept-Language', 'en').send(body);
    expect(enRes.body).toEqual({ error: 'Check the information you sent', fields: { _: 'Field not allowed: foo, bar' } });
  });

  it('reglas de la lista con datos ({total}, {max}) en los dos idiomas', async () => {
    const agent = await newUser(app, 'contador');
    const body = { status: 'watching', episodesWatched: 30 };
    const esRes = await agent.put('/api/me/list/1').send(body);
    expect(esRes.status).toBe(400);
    expect(esRes.body).toEqual({ error: 'Este anime tiene 26 episodios', fields: { episodesWatched: 'Máximo 26' } });
    const enRes = await agent.put('/api/me/list/1').set('Accept-Language', 'en').send(body);
    expect(enRes.body).toEqual({ error: 'This anime has 26 episodes', fields: { episodesWatched: 'Maximum 26' } });

    const huge = await agent.put('/api/me/list/1').set('Accept-Language', 'en').send({ status: 'watching', episodesWatched: 9999 });
    expect(huge.body).toEqual({ error: 'Check the information you sent', fields: { episodesWatched: 'Maximum 5000' } });

    const plan = await agent.put('/api/me/list/1').set('Accept-Language', 'en').send({ status: 'plan_to_watch', score: 7 });
    expect(plan.body).toEqual({ error: "You can only rate anime you've started", fields: { score: 'Not available in "Plan to watch"' } });
  });

  it('amistad con {username} sustituido', async () => {
    await newUser(app, 'destino');
    const agent = await newUser(app, 'remitente');
    expect((await agent.post('/api/friends/requests').send({ username: 'destino' })).status).toBe(201);
    const esRes = await agent.post('/api/friends/requests').send({ username: 'destino' });
    expect(esRes.status).toBe(409);
    expect(esRes.body.error).toBe('Ya le enviaste una solicitud a destino');
    const enRes = await agent.post('/api/friends/requests').set('Accept-Language', 'en').send({ username: 'destino' });
    expect(enRes.body.error).toBe('You already sent destino a request');
  });

  it('error del catálogo (HttpError lanzado por el proveedor) traducido', async () => {
    const agent = await newUser(app, 'buscador');
    const res = await agent.put('/api/me/list/999').set('Accept-Language', 'en').send({ status: 'watching' });
    expect(res.status).toBe(404);
    expect(res.body.error).toBe("We couldn't find that anime");
  });

  it('el 404 de la lista pública (token mal formado, inexistente o con %XX roto)', async () => {
    for (const token of ['corto', 'A'.repeat(43), '%E0%A4%A']) {
      expect((await get(`/api/public/share/${token}`)).body).toEqual({ error: 'Este enlace no existe o ya no está disponible' });
      expect((await get(`/api/public/share/${token}`, 'en')).body).toEqual({ error: 'This link does not exist or is no longer available' });
    }
  });

  describe('límite de peticiones', () => {
    beforeEach(() => {
      app.set('enableRateLimits', true);
    });
    afterEach(() => {
      app.set('enableRateLimits', false);
    });

    it('el 429 sale en el idioma de cada petición', async () => {
      let res;
      for (let i = 0; i < 61; i++) res = await get('/api/public/share/x', 'en');
      expect(res.status).toBe(429);
      expect(res.body).toEqual({ error: 'Too many visits in a row. Wait a minute and try again.' });
      expect(res.headers['content-language']).toBe('en');
      const esRes = await get('/api/public/share/x');
      expect(esRes.status).toBe(429);
      expect(esRes.body).toEqual({ error: 'Demasiadas visitas seguidas. Espera un minuto y vuelve a probar.' });
    });
  });

  // R5-B1 (corregido en f7ea399): .max(1024) con clave propia, validation.password.max.
  // Antes el { error } general de z.string() lo tapaba y salía «La contraseña es obligatoria».
  const TOO_LONG = { es: 'La contraseña es demasiado larga', en: 'Password is too long' };

  it('[R5-B1] login: 1025 caracteres → «demasiado larga»; 1024 pasa la validación (401)', async () => {
    for (const lang of ['es', 'en']) {
      const login = (password) => request(app).post('/api/auth/login').set('Accept-Language', lang).send({ login: 'alguien', password });
      const long = await login('x'.repeat(1025));
      expect(long.status).toBe(400);
      expect(long.body.fields).toEqual({ password: TOO_LONG[lang] });
      const limit = await login('x'.repeat(1024));
      expect(limit.status).toBe(401);
      expect(limit.body).toEqual({ error: lang === 'es' ? 'Usuario, email o contraseña incorrectos' : 'Wrong username, email or password' });
    }
  });

  it('[R5-B1] cambio de nombre: 1025 → «demasiado larga»; 1024 llega a comprobar la contraseña', async () => {
    const agent = await newUser(app, 'renombrar');
    for (const lang of ['es', 'en']) {
      const rename = (password) => agent.patch('/api/me/account/username').set('Accept-Language', lang).send({ username: 'nuevo_nombre', password });
      const long = await rename('x'.repeat(1025));
      expect(long.status).toBe(400);
      expect(long.body.fields).toEqual({ password: TOO_LONG[lang] });
      const limit = await rename('x'.repeat(1024));
      expect(limit.status).toBe(400);
      expect(limit.body.fields).toEqual({ password: lang === 'es' ? 'La contraseña no es correcta' : 'The password is not correct' });
    }
  });

  it('[R5-B1] contraseña vacía o que falta: sigue el mensaje de siempre', async () => {
    const res = await request(app).post('/api/auth/login').set('Accept-Language', 'en').send({ login: 'alguien', password: '' });
    expect(res.body.fields).toEqual({ password: 'Password is required' });
    expect(matchesDictionary('en', res.body.fields.password)).toBe(true);
  });
});

describe('diccionarios', () => {
  it('es y en tienen exactamente las mismas claves', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(es).sort());
    // Sin una cifra fija (la ronda 7 quitó validation.export.*): lo que importa es la paridad,
    // y que el diccionario no esté vacío ni recortado por error a unas pocas claves.
    expect(Object.keys(es).length).toBeGreaterThan(50);
    for (const ns of ['common', 'auth', 'list', 'share', 'validation']) {
      expect(Object.keys(es).some((k) => k.startsWith(`${ns}.`)), ns).toBe(true);
    }
  });

  it('cada clave tiene los mismos {marcadores} en los dos idiomas', () => {
    for (const key of Object.keys(es)) {
      expect(placeholders(en[key]), key).toEqual(placeholders(es[key]));
    }
  });

  it('ningún texto vacío, con la clave cruda, con "undefined" o igual en los dos idiomas', () => {
    for (const [lang, dict] of Object.entries({ es, en })) {
      for (const [key, value] of Object.entries(dict)) {
        expect(typeof value, `${lang} ${key}`).toBe('string');
        expect(value.trim(), `${lang} ${key}`).not.toBe('');
        expect(value, `${lang} ${key}`).not.toBe(key);
        expect(value, `${lang} ${key}`).not.toMatch(new RegExp(`^(${NAMESPACES.join('|')})\\.`));
        expect(value, `${lang} ${key}`).not.toMatch(/undefined|null|NaN/);
      }
    }
    for (const key of Object.keys(es)) expect(en[key], key).not.toBe(es[key]);
  });

  it('el inglés no tiene restos en español (tildes, ñ, ¿, ¡)', () => {
    for (const [key, value] of Object.entries(en)) expect(value, key).not.toMatch(/[áéíóúñÁÉÍÓÚÑ¿¡]/);
  });

  it('los estados se nombran como en la UI: "Watching", "Plan to watch" / "Viendo", "Quiero ver"', () => {
    expect(en['list.episodesNeedWatching']).toContain('"Watching"');
    expect(en['list.scoreNotAvailable']).toContain('"Plan to watch"');
    expect(es['list.episodesNeedWatching']).toContain('"Viendo"');
    expect(es['list.scoreNotAvailable']).toContain('"Quiero ver"');
  });

  it('translate: clave, msg() con datos, texto que no es clave e idioma desconocido', () => {
    expect(translate('en', 'auth.loginRequired')).toBe('You need to log in');
    expect(translate('es', msg('share.limit', { max: 10 }))).toBe('Ya tienes 10 enlaces activos. Revoca alguno para crear otro.');
    expect(translate('en', msg('share.limit', { max: 10 }))).toBe('You already have 10 active links. Revoke one to create another.');
    expect(translate('en', 'Texto libre')).toBe('Texto libre');
    expect(translate('fr', 'auth.loginRequired')).toBe('Necesitas iniciar sesión');
  });

  it('HttpError: .message y .fields en español; body(lang) en el pedido', () => {
    const err = new HttpError(400, msg('list.totalEpisodes', { total: 12 }), { episodesWatched: msg('list.max', { max: 12 }) });
    expect(err.message).toBe('Este anime tiene 12 episodios');
    expect(err.fields).toEqual({ episodesWatched: 'Máximo 12' });
    expect(err.body('en')).toEqual({ error: 'This anime has 12 episodes', fields: { episodesWatched: 'Maximum 12' } });
    expect(new HttpError(404, 'users.notFound').body('en').error).toBe('That user does not exist');
  });
});

describe('el código solo usa claves que existen', () => {
  const files = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (name.endsWith('.js') && !path.includes(`${sep}i18n${sep}`)) files.push(path);
    }
  };
  walk(SRC_DIR);
  const keyRe = new RegExp(`['"\`]((?:${NAMESPACES.join('|')})\\.[A-Za-z0-9.]+)['"\`]`, 'g');

  it('toda cadena con forma de clave (validation.x, list.y…) está en los diccionarios', () => {
    const used = new Set();
    for (const file of files) {
      for (const [, key] of readFileSync(file, 'utf8').matchAll(keyRe)) {
        if (/\.(js|json|css)$/.test(key)) continue; // rutas de módulos, no claves
        used.add(key);
        expect(Object.hasOwn(es, key), `${key} en ${file}`).toBe(true);
      }
    }
    expect(used.size).toBeGreaterThan(50);
  });

  it('ningún HttpError con un texto escrito a mano en lugar de una clave', () => {
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      for (const [, literal] of text.matchAll(/new HttpError\(\s*\d{3}\s*,\s*['"`]([^'"`]*)['"`]/g)) {
        expect(Object.hasOwn(es, literal), `${literal} en ${file}`).toBe(true);
      }
    }
  });

  it('ningún { error: "texto fijo" } (respuesta u opción de zod) fuera del diccionario', () => {
    const fixed = [];
    for (const file of files) {
      for (const [, literal] of readFileSync(file, 'utf8').matchAll(/\{\s*error:\s*['"`]([^'"`]+)['"`]/g)) {
        // { error: 'validation.x' } es la opción de zod con una clave: vale.
        if (!Object.hasOwn(es, literal)) fixed.push(`${literal} en ${file}`);
      }
    }
    expect(fixed).toEqual([]);
  });
});
