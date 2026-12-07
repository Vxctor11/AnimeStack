// QA-25: POST /api/auth/forgot-password y el correo (contrato C-9, PLAN-R10 §1; BACK-21).
// El transporte se cambia por uno falso con setMailer(); el trabajo corre después de responder,
// así que se espera con whenIdle() antes de mirar el correo o la base.
import { createHash } from 'node:crypto';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { pool } from '../src/db.js';
import { config } from '../src/config.js';
import { setMailer, createMailer, createResendTransport } from '../src/services/mailer.js';
import { whenIdle } from '../src/services/passwordReset.js';
import { es } from '../src/i18n/es.js';
import { en } from '../src/i18n/en.js';
import { useTestDb } from './helpers/testDb.js';
import { newUser } from './helpers/users.js';

useTestDb();

const sha256 = (value) => createHash('sha256').update(value).digest('hex');
const LINK_RE = /\/restablecer#token=([A-Za-z0-9_-]{43})$/;

let sent;
beforeEach(() => {
  sent = [];
  setMailer(async (message) => {
    sent.push(message);
  });
});
afterEach(() => setMailer());

async function forgot(email, lang) {
  const req = request(app).post('/api/auth/forgot-password');
  if (lang) req.set('Accept-Language', lang);
  const res = await req.send({ email });
  await whenIdle();
  return res;
}

const tokenOf = (message) => message.link.match(LINK_RE)[1];
const reset = (token, password = 'nueva-clave-456') =>
  request(app).post('/api/auth/reset-password').send({ token, password });

describe('forgot-password: misma respuesta exista o no la cuenta (C-9)', () => {
  it('cuenta que existe → 204 vacío y un correo a su dirección', async () => {
    await newUser(app, 'otaku');
    const res = await forgot('otaku@example.com');
    expect(res.status).toBe(204);
    expect(res.text).toBe('');
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe('otaku@example.com');
    expect(sent[0].link.startsWith(`${config.mail.appUrl}/restablecer#token=`)).toBe(true);
    expect(sent[0].link).toMatch(LINK_RE);
  });

  it('cuenta que no existe → el mismo 204 con las mismas cabeceras, sin correo y sin filas', async () => {
    await newUser(app, 'otaku');
    const yes = await forgot('otaku@example.com');
    sent = [];
    const no = await forgot('nadie@example.com');

    expect(no.status).toBe(yes.status);
    expect(no.text).toBe(yes.text);
    const pick = (h) => ({ type: h['content-type'], length: h['content-length'], cookie: h['set-cookie'] });
    expect(pick(no.headers)).toEqual(pick(yes.headers));
    expect(sent).toEqual([]);
    const [[{ n }]] = await pool.query('SELECT COUNT(*) AS n FROM password_resets');
    expect(Number(n)).toBe(1); // solo la de otaku
  });

  it('el email se normaliza como en el registro (espacios y mayúsculas)', async () => {
    await newUser(app, 'otaku');
    expect((await forgot('  OTAKU@Example.COM ')).status).toBe(204);
    expect(sent.map((m) => m.to)).toEqual(['otaku@example.com']);
  });

  it.each([
    ['mal formado', { email: 'no-es-email' }],
    ['vacío', { email: '' }],
    ['no string', { email: 42 }],
    ['sin email', {}],
  ])('email %s → 400 con fields.email y sin correo', async (_name, body) => {
    const res = await request(app).post('/api/auth/forgot-password').send(body);
    await whenIdle();
    expect(res.status).toBe(400);
    expect(res.body.fields).toHaveProperty('email');
    expect(sent).toEqual([]);
  });

  it('campos de más → 400 (strictObject)', async () => {
    const res = await request(app).post('/api/auth/forgot-password').send({ email: 'a@example.com', admin: true });
    expect(res.status).toBe(400);
  });

  it('la latencia no delata la cuenta: con un envío lento (800 ms) la respuesta no lo espera', async () => {
    await newUser(app, 'otaku');
    setMailer(() => new Promise((resolve) => setTimeout(resolve, 800)));
    const time = async (email) => {
      const start = performance.now();
      const res = await request(app).post('/api/auth/forgot-password').send({ email });
      const ms = performance.now() - start;
      expect(res.status).toBe(204);
      return ms;
    };
    const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
    const yes = [];
    const no = [];
    for (let i = 0; i < 5; i++) {
      yes.push(await time('otaku@example.com'));
      no.push(await time(`nadie${i}@example.com`));
    }
    await whenIdle();
    const detail = `existe ${yes.map(Math.round)} ms / no existe ${no.map(Math.round)} ms`;
    expect(median(yes), detail).toBeLessThan(300);
    expect(Math.abs(median(yes) - median(no)), detail).toBeLessThan(100);
  });
});

describe('forgot-password: el token (C-9)', () => {
  it('en la base solo queda el SHA-256 del token del correo, y caduca a los 30 min (UTC)', async () => {
    await newUser(app, 'otaku');
    await forgot('otaku@example.com');
    const token = tokenOf(sent[0]);

    const [rows] = await pool.query(
      `SELECT token_hash, used_at, TIMESTAMPDIFF(SECOND, created_at, expires_at) AS ttl,
              ABS(TIMESTAMPDIFF(SECOND, created_at, UTC_TIMESTAMP())) AS skew
       FROM password_resets`,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].token_hash).toBe(sha256(token));
    expect(rows[0].used_at).toBeNull();
    expect(Number(rows[0].ttl)).toBe(30 * 60);
    expect(Number(rows[0].skew)).toBeLessThan(60);

    // El token en claro no aparece en ninguna columna de la fila.
    const [[row]] = await pool.query('SELECT * FROM password_resets');
    expect(JSON.stringify(row)).not.toContain(token);
  });

  it('el token del correo sirve en reset-password', async () => {
    await newUser(app, 'otaku');
    await forgot('otaku@example.com');
    expect((await reset(tokenOf(sent[0]))).status).toBe(204);
    const login = await request(app).post('/api/auth/login').send({ login: 'otaku', password: 'nueva-clave-456' });
    expect(login.status).toBe(200);
  });

  it('cada petición da un token distinto, y el nuevo invalida los anteriores', async () => {
    await newUser(app, 'otaku');
    await forgot('otaku@example.com');
    await forgot('otaku@example.com');
    await forgot('otaku@example.com');
    const tokens = sent.map(tokenOf);
    expect(new Set(tokens).size).toBe(3);

    expect((await reset(tokens[0])).status).toBe(400);
    expect((await reset(tokens[1])).status).toBe(400);
    expect((await reset(tokens[2])).status).toBe(204);
  });

  it('tres peticiones a la vez para la misma cuenta → queda un solo token vivo', async () => {
    await newUser(app, 'otaku');
    const results = await Promise.all(
      [1, 2, 3].map(() => request(app).post('/api/auth/forgot-password').send({ email: 'otaku@example.com' })),
    );
    await whenIdle();
    expect(results.map((r) => r.status)).toEqual([204, 204, 204]);
    const [[{ alive }]] = await pool.query('SELECT COUNT(*) AS alive FROM password_resets WHERE used_at IS NULL');
    expect(Number(alive)).toBe(1);
    const statuses = [];
    for (const m of sent) statuses.push((await reset(tokenOf(m), `clave-${statuses.length}-xyz`)).status);
    expect(statuses.filter((s) => s === 204), `estados: ${statuses}`).toHaveLength(1);
  });

  it('pedir un enlace no cambia la contraseña ni cierra sesiones', async () => {
    const agent = await newUser(app, 'otaku');
    await forgot('otaku@example.com');
    expect((await agent.get('/api/auth/me')).status).toBe(200);
    const login = await request(app).post('/api/auth/login').send({ login: 'otaku', password: 'contraseña123' });
    expect(login.status).toBe(200);
  });
});

describe('el correo (C-9): idioma y contenido', () => {
  it.each([
    ['es', undefined, es],
    ['es', 'es-MX,es;q=0.9', es],
    ['en', 'en-US,en;q=0.9', en],
  ])('%s (Accept-Language %s): asunto, texto y HTML en ese idioma, con el enlace', async (lang, header, dict) => {
    await newUser(app, 'otaku');
    await forgot('otaku@example.com', header);
    const [mail] = sent;
    expect(mail.lang).toBe(lang);
    expect(mail.subject).toBe(dict['mail.reset.subject']);
    expect(mail.text).toContain(mail.link);
    expect(mail.html).toContain(mail.link);
    expect(mail.text).toContain(dict['mail.reset.hello'].replace('{username}', 'otaku'));
    // Para qué es, que caduca en 30 min y que si no lo pidió puede ignorarlo.
    expect(mail.text).toContain(dict['mail.reset.intro']);
    expect(mail.text).toContain(dict['mail.reset.expires'].replace('{minutes}', '30'));
    expect(mail.text).toContain(dict['mail.reset.ignore']);
    expect(mail.html).toContain(`lang="${lang}"`);
    expect(mail.html).toMatch(/<a href="[^"]+\/restablecer#token=[A-Za-z0-9_-]{43}"/);
  });

  it('las claves del correo y de los mensajes nuevos están en es y en, y son distintas', () => {
    const keys = Object.keys(es).filter((k) => k.startsWith('mail.reset.') || ['auth.resetInvalid', 'limit.reset'].includes(k));
    expect(keys.length).toBeGreaterThanOrEqual(9);
    for (const k of keys) {
      expect(en[k], k).toBeTruthy();
      expect(en[k], k).not.toBe(es[k]);
    }
  });
});

describe('logs: sin token ni correo completo (C-9)', () => {
  it('si el envío falla: sigue 204, el error se anota con el correo enmascarado y sin el token', async () => {
    await newUser(app, 'otaku');
    let link;
    setMailer(async (message) => {
      link = message.link;
      throw new Error('Resend respondió 500 (internal_server_error)');
    });
    const spies = ['log', 'error', 'warn', 'info'].map((m) => vi.spyOn(console, m).mockImplementation(() => {}));

    const res = await forgot('otaku@example.com');
    expect(res.status).toBe(204);

    const token = link.match(LINK_RE)[1];
    const output = spies.flatMap((s) => s.mock.calls).flat().map(String).join('\n');
    expect(console.error).toHaveBeenCalled();
    expect(output).toContain('o***@example.com');
    expect(output).not.toContain('otaku@example.com');
    expect(output).not.toContain(token);
    expect(output).not.toContain(sha256(token));
  });

  it('una cuenta que no existe no deja nada en el log', async () => {
    const spies = ['log', 'error', 'warn', 'info'].map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    await forgot('nadie@example.com');
    const output = spies.flatMap((s) => s.mock.calls).flat().map(String).join('\n');
    expect(output).not.toContain('nadie');
  });

  it('transporte log (desarrollo/E2E): una línea con el prefijo fijo y el enlace completo', async () => {
    const lines = [];
    const mailer = createMailer({ transport: 'log', log: (line) => lines.push(line) });
    expect(mailer.name).toBe('log');
    const link = `${config.mail.appUrl}/restablecer#token=${'A'.repeat(43)}`;
    await mailer.send({ to: 'otaku@example.com', subject: 's', html: '<p>', text: 't', lang: 'es', link });
    expect(lines).toHaveLength(1);
    expect(lines[0]).not.toMatch(/\n/);
    const m = lines[0].match(/\[mail:log\] reset-link (\S+) (\S+)/);
    expect(m?.[1]).toBe('otaku@example.com');
    expect(m?.[2]).toBe(link);
  });
});

describe('transporte resend (sin red: fetch simulado)', () => {
  const message = { to: 'otaku@example.com', subject: 'Asunto', html: '<p>hola</p>', text: 'hola', lang: 'es', link: 'x' };

  it('POST a la API de Resend con Bearer, remitente, destinatario en lista, asunto, html y texto', async () => {
    const fetchImpl = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ id: '1' }) }));
    const send = createResendTransport({ apiKey: 're_clave_qa', from: 'AnimeStack <noreply@animestack.online>', fetchImpl });
    await send(message);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe('https://api.resend.com/emails');
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe('Bearer re_clave_qa');
    expect(JSON.parse(init.body)).toEqual({
      from: 'AnimeStack <noreply@animestack.online>',
      to: ['otaku@example.com'],
      subject: 'Asunto',
      html: '<p>hola</p>',
      text: 'hola',
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('respuesta de error → lanza un error sin el correo ni la clave, aunque Resend los repita', async () => {
    const fetchImpl = async () => ({
      ok: false,
      status: 422,
      json: async () => ({ name: 'validation_error', message: 'Invalid `to` field: otaku@example.com (key re_clave_qa)' }),
    });
    const send = createResendTransport({ apiKey: 're_clave_qa', from: 'x', fetchImpl });
    const err = await send(message).then(() => null, (e) => e);
    expect(err).toBeInstanceOf(Error);
    expect(err.message).toMatch(/422/);
    expect(err.message).not.toContain('otaku@example.com');
    expect(err.message).not.toContain('re_clave_qa');
  });

  it('config de pruebas sin clave → transporte log', () => {
    expect(config.mail.transport).toBe(process.env.RESEND_API_KEY?.trim() ? 'resend' : 'log');
  });
});
