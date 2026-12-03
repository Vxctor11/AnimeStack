import { describe, it, expect } from 'vitest';
import { registerSchema, loginSchema, changeUsernameSchema } from '../src/validators/auth.js';
import { malIdParam, pageQuery } from '../src/validators/common.js';
import { putEntrySchema, patchEntrySchema, listQuery } from '../src/validators/list.js';
import { userSearchQuery, friendRequestBody, requestIdParam, usernameParam } from '../src/validators/users.js';
import { detectImageType, avatarUrl } from '../src/services/avatar.js';

const ok = (schema, v) => schema.safeParse(v).success;

describe('registro (QA-02)', () => {
  const base = { username: 'ana', email: 'ana@example.com', password: '12345678' };

  it('usuario: 3 a 30 caracteres, letras, números y _', () => {
    expect(ok(registerSchema, { ...base, username: 'ab' })).toBe(false);
    expect(ok(registerSchema, { ...base, username: 'abc' })).toBe(true);
    expect(ok(registerSchema, { ...base, username: 'a'.repeat(30) })).toBe(true);
    expect(ok(registerSchema, { ...base, username: 'a'.repeat(31) })).toBe(false);
    expect(ok(registerSchema, { ...base, username: 'ana-maria' })).toBe(false);
    expect(ok(registerSchema, { ...base, username: 'añá' })).toBe(false);
    expect(registerSchema.parse({ ...base, username: '  ana_1  ' }).username).toBe('ana_1');
  });

  it('email: se recorta y pasa a minúsculas; inválido o > 255 se rechaza', () => {
    expect(registerSchema.parse({ ...base, email: '  Ana@Example.COM ' }).email).toBe('ana@example.com');
    expect(ok(registerSchema, { ...base, email: 'ana@' })).toBe(false);
    expect(ok(registerSchema, { ...base, email: `${'a'.repeat(250)}@x.com` })).toBe(false);
  });

  it('contraseña: mínimo 8 caracteres y máximo 72 bytes (multibyte cuenta doble)', () => {
    expect(ok(registerSchema, { ...base, password: '1234567' })).toBe(false);
    expect(ok(registerSchema, { ...base, password: 'ñ'.repeat(36) })).toBe(true); // 72 bytes
    expect(ok(registerSchema, { ...base, password: 'ñ'.repeat(37) })).toBe(false); // 74 bytes
  });

  it('faltan campos o vienen con otro tipo', () => {
    expect(ok(registerSchema, {})).toBe(false);
    expect(ok(registerSchema, { ...base, password: 12345678 })).toBe(false);
  });
});

describe('login y cambio de nombre (QA-02)', () => {
  it('login vacío o solo espacios se rechaza', () => {
    expect(ok(loginSchema, { login: '   ', password: 'x' })).toBe(false);
    expect(ok(loginSchema, { login: 'ana', password: '' })).toBe(false);
    expect(ok(loginSchema, { login: 'ana', password: 'x' })).toBe(true);
  });

  it('cambio de nombre es estricto: campos de más → error', () => {
    expect(ok(changeUsernameSchema, { username: 'nuevo', password: 'x' })).toBe(true);
    expect(ok(changeUsernameSchema, { username: 'nuevo', password: 'x', id: 1 })).toBe(false);
  });
});

describe('parámetros comunes (QA-02)', () => {
  it('malId: solo dígitos, positivo, hasta 9 cifras', () => {
    expect(malIdParam.parse({ malId: '5114' }).malId).toBe(5114);
    for (const bad of ['0', '-1', '1e3', '1.5', 'abc', '', '1234567890', ' 1']) {
      expect(ok(malIdParam, { malId: bad }), bad).toBe(false);
    }
  });

  it('page: por defecto 1, entero entre 1 y 1000', () => {
    expect(pageQuery.parse({}).page).toBe(1);
    expect(pageQuery.parse({ page: '3' }).page).toBe(3);
    for (const bad of ['0', '1001', '1.5', 'dos', '-2']) expect(ok(pageQuery, { page: bad }), bad).toBe(false);
  });
});

describe('listas (QA-02)', () => {
  it('PUT: estado obligatorio y de la lista cerrada', () => {
    for (const s of ['watched', 'watching', 'plan_to_watch', 'dropped']) expect(ok(putEntrySchema, { status: s })).toBe(true);
    expect(ok(putEntrySchema, {})).toBe(false);
    expect(ok(putEntrySchema, { status: 'completed' })).toBe(false);
    expect(ok(putEntrySchema, { status: 'WATCHED' })).toBe(false);
  });

  it('PUT: puntuación 1–10 entera o null; episodios 0–5000 enteros', () => {
    expect(ok(putEntrySchema, { status: 'watched', score: null })).toBe(true);
    expect(ok(putEntrySchema, { status: 'watched', score: 10 })).toBe(true);
    for (const s of [0, 11, 5.5, '9']) expect(ok(putEntrySchema, { status: 'watched', score: s }), String(s)).toBe(false);
    expect(ok(putEntrySchema, { status: 'watching', episodesWatched: 0 })).toBe(true);
    for (const e of [-1, 5001, 1.5, '3']) expect(ok(putEntrySchema, { status: 'watching', episodesWatched: e }), String(e)).toBe(false);
  });

  it('PUT es estricto: no acepta campos como userId', () => {
    expect(ok(putEntrySchema, { status: 'watched', userId: 2 })).toBe(false);
  });

  it('PATCH: vacío, delta distinto de ±1 o delta + episodios se rechazan', () => {
    expect(ok(patchEntrySchema, {})).toBe(false);
    expect(ok(patchEntrySchema, { delta: 1 })).toBe(true);
    expect(ok(patchEntrySchema, { delta: -1 })).toBe(true);
    expect(ok(patchEntrySchema, { delta: 2 })).toBe(false);
    expect(ok(patchEntrySchema, { delta: 0 })).toBe(false);
    expect(ok(patchEntrySchema, { delta: 1, episodesWatched: 3 })).toBe(false);
    expect(ok(patchEntrySchema, { score: null })).toBe(true);
  });

  it('filtro de la lista: estado opcional y válido', () => {
    expect(ok(listQuery, {})).toBe(true);
    expect(ok(listQuery, { status: 'dropped' })).toBe(true);
    expect(ok(listQuery, { status: 'todo' })).toBe(false);
  });
});

describe('usuarios y amigos (QA-02)', () => {
  it('búsqueda de usuarios: 2–30 caracteres, sin comodines de LIKE', () => {
    expect(ok(userSearchQuery, { q: 'an' })).toBe(true);
    expect(ok(userSearchQuery, { q: 'a' })).toBe(false);
    expect(ok(userSearchQuery, { q: 'a%' })).toBe(false);
    expect(ok(userSearchQuery, { q: 'a_' })).toBe(true);
    expect(ok(userSearchQuery, { q: 'x'.repeat(31) })).toBe(false);
    expect(ok(userSearchQuery, {})).toBe(false);
  });

  it('solicitud de amistad estricta y con usuario válido', () => {
    expect(ok(friendRequestBody, { username: 'beto' })).toBe(true);
    expect(ok(friendRequestBody, { username: 'be' })).toBe(false);
    expect(ok(friendRequestBody, { username: 'beto', extra: 1 })).toBe(false);
    expect(ok(usernameParam, { username: '../etc' })).toBe(false);
  });

  it('id de solicitud dentro de INT UNSIGNED', () => {
    expect(requestIdParam.parse({ id: '4294967295' }).id).toBe(4294967295);
    expect(ok(requestIdParam, { id: '4294967296' })).toBe(false);
    expect(ok(requestIdParam, { id: '0' })).toBe(false);
  });
});

describe('avatar (QA-02)', () => {
  const pad = (bytes) => Buffer.concat([Buffer.from(bytes), Buffer.alloc(16)]);

  it('detecta JPEG, PNG y WebP por los primeros bytes', () => {
    expect(detectImageType(pad([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(detectImageType(pad([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe('image/png');
    expect(detectImageType(Buffer.from('RIFF\0\0\0\0WEBPVP8 ', 'ascii'))).toBe('image/webp');
  });

  it('rechaza GIF, SVG, archivos cortos y lo que no es Buffer', () => {
    expect(detectImageType(Buffer.from('GIF89a......', 'ascii'))).toBeNull();
    expect(detectImageType(Buffer.from('<svg xmlns="x"></svg>', 'ascii'))).toBeNull();
    expect(detectImageType(Buffer.from([0xff, 0xd8, 0xff]))).toBeNull();
    expect(detectImageType('\xff\xd8\xff............')).toBeNull();
    expect(detectImageType(null)).toBeNull();
  });

  it('avatarUrl: null sin avatar; codifica el nombre y versiona con la fecha', () => {
    expect(avatarUrl('ana', null)).toBeNull();
    const d = new Date('2026-01-02T03:04:05Z');
    expect(avatarUrl('ana_1', d)).toBe(`/api/users/ana_1/avatar?v=${d.getTime()}`);
  });
});

describe('safeUrl única (BACK-07, N-03)', async () => {
  const { readFile, readdir } = await import('node:fs/promises');
  const http = await import('../src/services/catalog/http.js');
  const news = await import('../src/services/news.js');

  it('news.js reexporta la misma función de http.js', () => {
    expect(typeof http.safeUrl).toBe('function');
    expect(news.safeUrl).toBe(http.safeUrl);
  });

  it('solo hay una definición de safeUrl en src/', async () => {
    const files = [];
    async function walk(dir) {
      for (const e of await readdir(dir, { withFileTypes: true })) {
        const p = new URL(e.name + (e.isDirectory() ? '/' : ''), dir);
        if (e.isDirectory()) await walk(p);
        else if (e.name.endsWith('.js')) files.push(p);
      }
    }
    await walk(new URL('../src/', import.meta.url));
    let count = 0;
    for (const f of files) count += ((await readFile(f, 'utf8')).match(/function safeUrl\b/g) ?? []).length;
    expect(count).toBe(1);
  });

  it.each(['javascript:alert(1)', ' JavaScript:alert(1)', 'data:text/html,<script>x</script>', 'vbscript:msgbox', 'file:///etc/passwd', 'no es url', ''])(
    'rechaza %j',
    (value) => {
      expect(http.safeUrl(value)).toBeNull();
    },
  );

  it('acepta http y https', () => {
    expect(http.safeUrl('https://myanimelist.net/news/1')).toBe('https://myanimelist.net/news/1');
    expect(http.safeUrl(' http://example.com ')).toBe('http://example.com/');
  });
});
