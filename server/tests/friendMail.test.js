// QA-29: avisos de amistad por correo (contrato C-12; BACK-24).
// Un transporte falso recibe cada mensaje; whenIdle() espera a los envíos en segundo plano.
// El tope de 24 h vive en memoria: se reinicia en cada prueba con resetFriendMailThrottle().
import { describe, it, expect, vi, beforeEach, afterEach, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { useTestDb } from './helpers/testDb.js';
import { PASSWORD } from './helpers/users.js';
import { setMailer, createLogTransport } from '../src/services/mailer.js';
import { whenIdle } from '../src/services/background.js';
import { resetFriendMailThrottle, FRIEND_REQUEST_MAIL_WINDOW_MS, buildFriendEmail } from '../src/services/friendMail.js';
import { config } from '../src/config.js';

const { app } = await import('../src/app.js');

useTestDb();

let sent;
beforeEach(() => {
  sent = [];
  resetFriendMailThrottle();
  setMailer(async (m) => sent.push(m));
});
afterEach(async () => {
  await whenIdle();
  setMailer();
  vi.useRealTimers();
  vi.restoreAllMocks();
});
// Con llaves: beforeAll toma una función devuelta como limpieza, y app.set() devuelve la app.
beforeAll(() => {
  app.set('enableRateLimits', false);
});
afterAll(() => {
  app.set('enableRateLimits', false);
});

// Registra a un usuario con el idioma indicado (Accept-Language) y devuelve su agente con sesión.
async function user(username, lang = 'es') {
  const agent = request.agent(app);
  const res = await agent
    .post('/api/auth/register')
    .set('Accept-Language', lang)
    .send({ username, email: `${username}@example.com`, password: PASSWORD });
  if (res.status !== 201) throw new Error(`registro ${username}: ${res.status}`);
  return { agent, id: res.body.user.id, username, email: `${username}@example.com` };
}

const sendRequest = (from, toUsername) => from.agent.post('/api/friends/requests').send({ username: toUsername });
const idOf = (res) => res.body.friendship.requestId;

async function setPrefs(u, body) {
  const res = await u.agent.patch('/api/me/account/preferences').send(body);
  expect(res.status).toBe(200);
}

describe('solicitud pendiente → correo a quien la recibe', () => {
  it('201 y un solo correo al destinatario, con su correo, el enlace /amigos y el remitente en el asunto', async () => {
    const ana = await user('ana');
    const beto = await user('beto');
    const res = await sendRequest(ana, 'beto');
    expect(res.status).toBe(201);
    await whenIdle();

    expect(sent).toHaveLength(1);
    const m = sent[0];
    expect(m.kind).toBe('friend-request');
    expect(m.to).toBe(beto.email);
    expect(m.link).toBe(`${config.mail.appUrl}/amigos`);
    expect(m.subject).toContain('ana');
    expect(m.text).toContain(`${config.mail.appUrl}/amigos`);
    expect(m.html).toContain(`href="${config.mail.appUrl}/amigos"`);
  });

  it('el correo sale en el idioma del destinatario, no en el del remitente', async () => {
    const ana = await user('ana', 'es');
    const beto = await user('beto', 'en'); // beto guardó inglés al registrarse
    await sendRequest(ana, 'beto');
    await whenIdle();

    expect(sent).toHaveLength(1);
    expect(sent[0].lang).toBe('en');
    expect(sent[0].to).toBe(beto.email);
    expect(sent[0].subject).toBe('ana wants to be your friend on AnimeStack');
    expect(sent[0].html).toContain('lang="en"');
  });

  it('el destinatario en español recibe el asunto en español aunque el remitente hable inglés', async () => {
    const ana = await user('ana', 'en');
    await user('beto', 'es');
    await sendRequest(ana, 'beto');
    await whenIdle();
    expect(sent[0].lang).toBe('es');
    expect(sent[0].subject).toBe('ana quiere ser tu amigo en AnimeStack');
  });

  it('con los avisos apagados, no sale ningún correo y la solicitud sí se crea', async () => {
    const ana = await user('ana');
    const beto = await user('beto');
    await setPrefs(beto, { emailNotifications: false });
    const res = await sendRequest(ana, 'beto');
    expect(res.status).toBe(201);
    await whenIdle();
    expect(sent).toEqual([]);
    const incoming = await beto.agent.get('/api/friends/requests');
    expect(incoming.body.incoming.map((r) => r.username)).toEqual(['ana']);
  });

  it('una solicitud que falla (409, ya enviada) no manda correo', async () => {
    const ana = await user('ana');
    await user('beto');
    await sendRequest(ana, 'beto');
    await whenIdle();
    sent.length = 0;
    const again = await sendRequest(ana, 'beto');
    expect(again.status).toBe(409);
    await whenIdle();
    expect(sent).toEqual([]);
  });
});

describe('antispam: como mucho un correo de solicitud por pareja cada 24 h', () => {
  it('enviar, cancelar y volver a enviar dentro de 24 h → un solo correo', async () => {
    const ana = await user('ana');
    await user('beto');
    const first = await sendRequest(ana, 'beto');
    await whenIdle();
    expect(sent).toHaveLength(1);

    expect((await ana.agent.delete(`/api/friends/requests/${idOf(first)}`)).status).toBe(204);
    const again = await sendRequest(ana, 'beto');
    expect(again.status).toBe(201);
    await whenIdle();
    expect(sent).toHaveLength(1);
  });

  it('pasadas 24 h, la siguiente solicitud vuelve a avisar', async () => {
    const start = new Date('2026-12-08T10:00:00Z');
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(start);

    const ana = await user('ana');
    await user('beto');
    const first = await sendRequest(ana, 'beto');
    await whenIdle();
    expect(sent).toHaveLength(1);
    await ana.agent.delete(`/api/friends/requests/${idOf(first)}`);

    vi.setSystemTime(start.getTime() + FRIEND_REQUEST_MAIL_WINDOW_MS - 1000);
    await sendRequest(ana, 'beto');
    await whenIdle();
    expect(sent).toHaveLength(1); // a 1 s del límite, todavía no

    await ana.agent.delete(`/api/friends/requests/${(await ana.agent.get('/api/friends/requests')).body.outgoing[0].id}`);
    vi.setSystemTime(start.getTime() + FRIEND_REQUEST_MAIL_WINDOW_MS + 1000);
    await sendRequest(ana, 'beto');
    await whenIdle();
    expect(sent).toHaveLength(2);
    expect(sent[1].kind).toBe('friend-request');
  });

  it('el tope es por pareja: otro remitente al mismo destinatario sí avisa', async () => {
    const ana = await user('ana');
    const caro = await user('caro');
    await user('beto');
    await sendRequest(ana, 'beto');
    await sendRequest(caro, 'beto');
    await whenIdle();
    expect(sent.map((m) => m.to)).toEqual(['beto@example.com', 'beto@example.com']);
  });

  it('un intento a un destinatario con avisos apagados no consume el tope', async () => {
    const ana = await user('ana');
    const beto = await user('beto');
    await setPrefs(beto, { emailNotifications: false });
    const off = await sendRequest(ana, 'beto');
    await whenIdle();
    expect(sent).toEqual([]);

    await setPrefs(beto, { emailNotifications: true });
    await ana.agent.delete(`/api/friends/requests/${idOf(off)}`);
    await sendRequest(ana, 'beto');
    await whenIdle();
    expect(sent).toHaveLength(1);
  });
});

describe('solicitud aceptada → correo a quien la envió', () => {
  it('200 y un correo a quien la envió, con el perfil de quien aceptó', async () => {
    const ana = await user('ana');
    const beto = await user('beto');
    const sentRes = await sendRequest(ana, 'beto');
    await whenIdle();
    sent.length = 0;

    const res = await beto.agent.post(`/api/friends/requests/${idOf(sentRes)}/accept`);
    expect(res.status).toBe(200);
    await whenIdle();

    expect(sent).toHaveLength(1);
    const m = sent[0];
    expect(m.kind).toBe('friend-accepted');
    expect(m.to).toBe(ana.email);
    expect(m.link).toBe(`${config.mail.appUrl}/u/beto`);
    expect(m.subject).toContain('beto');
  });

  it('el correo de aceptación sale en el idioma de quien lo recibe (quien envió)', async () => {
    const ana = await user('ana', 'en');
    const beto = await user('beto', 'es');
    const sentRes = await sendRequest(ana, 'beto');
    await whenIdle();
    sent.length = 0;
    await beto.agent.post(`/api/friends/requests/${idOf(sentRes)}/accept`);
    await whenIdle();
    expect(sent[0].lang).toBe('en');
    expect(sent[0].subject).toBe('beto accepted your friend request');
  });

  it('con los avisos de quien envió apagados, no sale correo', async () => {
    const ana = await user('ana');
    const beto = await user('beto');
    await setPrefs(ana, { emailNotifications: false });
    const sentRes = await sendRequest(ana, 'beto');
    await whenIdle();
    sent.length = 0;
    await beto.agent.post(`/api/friends/requests/${idOf(sentRes)}/accept`);
    await whenIdle();
    expect(sent).toEqual([]);
  });

  it('aceptar dos veces a la vez: una 200, una 404, y un solo correo', async () => {
    const ana = await user('ana');
    const beto = await user('beto');
    const sentRes = await sendRequest(ana, 'beto');
    await whenIdle();
    sent.length = 0;

    const id = idOf(sentRes);
    const [a, b] = await Promise.all([
      beto.agent.post(`/api/friends/requests/${id}/accept`),
      beto.agent.post(`/api/friends/requests/${id}/accept`),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 404]);
    await whenIdle();
    expect(sent.filter((m) => m.kind === 'friend-accepted')).toHaveLength(1);
  });

  it('una segunda aceptación secuencial da 404 y no manda otro correo', async () => {
    const ana = await user('ana');
    const beto = await user('beto');
    const sentRes = await sendRequest(ana, 'beto');
    const id = idOf(sentRes);
    await beto.agent.post(`/api/friends/requests/${id}/accept`);
    await whenIdle();
    sent.length = 0;
    const again = await beto.agent.post(`/api/friends/requests/${id}/accept`);
    expect(again.status).toBe(404);
    await whenIdle();
    expect(sent).toEqual([]);
  });
});

describe('cruce: la segunda solicitud acepta sola (aclaración 2)', () => {
  it('sale solo el correo de «aceptó», a quien envió la primera; ningún correo de solicitud', async () => {
    const ana = await user('ana');
    const beto = await user('beto');
    await sendRequest(ana, 'beto');
    await whenIdle();
    expect(sent.map((m) => m.kind)).toEqual(['friend-request']);
    sent.length = 0;

    const cross = await sendRequest(beto, 'ana');
    expect(cross.status).toBe(200);
    expect(cross.body.friendship.status).toBe('friends');
    await whenIdle();

    expect(sent).toHaveLength(1);
    expect(sent[0].kind).toBe('friend-accepted');
    expect(sent[0].to).toBe(ana.email);
  });
});

describe('fallo del correo: la API no cambia', () => {
  it('el envío falla → la solicitud responde 201 igual; el error va al log con el correo enmascarado y sin token', async () => {
    const errors = [];
    vi.spyOn(console, 'error').mockImplementation((line) => errors.push(String(line)));
    setMailer(async () => {
      throw new Error('Resend respondió 503');
    });
    const ana = await user('ana');
    const beto = await user('beto');
    const res = await sendRequest(ana, 'beto');
    expect(res.status).toBe(201);
    await whenIdle();
    expect(errors.some((l) => l.includes('b***@example.com') && l.includes('Resend respondió 503'))).toBe(true);
    expect(errors.join('\n')).not.toContain(beto.email);
  });

  it('el envío de aceptación falla → la API sigue dando 200', async () => {
    const ana = await user('ana');
    const beto = await user('beto');
    const sentRes = await sendRequest(ana, 'beto');
    await whenIdle();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    setMailer(async () => {
      throw new Error('timeout');
    });
    const res = await beto.agent.post(`/api/friends/requests/${idOf(sentRes)}/accept`);
    expect(res.status).toBe(200);
    await whenIdle();
  });
});

describe('transporte log: una línea con el tipo del correo', () => {
  it('friend-request y friend-accepted: [mail:log] <kind> <to> <link>', async () => {
    const lines = [];
    const log = createLogTransport({ log: (l) => lines.push(l) });
    await log({ kind: 'friend-request', to: 'beto@example.com', link: 'http://x/amigos', subject: 's' });
    await log({ kind: 'friend-accepted', to: 'ana@example.com', link: 'http://x/u/beto', subject: 's' });
    expect(lines).toEqual(['[mail:log] friend-request beto@example.com http://x/amigos', '[mail:log] friend-accepted ana@example.com http://x/u/beto']);
  });

  it('el de recuperación sigue igual: reset-link', async () => {
    const lines = [];
    const log = createLogTransport({ log: (l) => lines.push(l) });
    await log({ to: 'ana@example.com', link: 'http://x/restablecer#token=abc', subject: 's' });
    expect(lines).toEqual(['[mail:log] reset-link ana@example.com http://x/restablecer#token=abc']);
  });

  it('un correo sin enlace ni tipo: [mail:log] mail <to> <subject>', async () => {
    const lines = [];
    await createLogTransport({ log: (l) => lines.push(l) })({ to: 'ana@example.com', subject: 'Hola' });
    expect(lines).toEqual(['[mail:log] mail ana@example.com Hola']);
  });
});

describe('plantilla: escape y textos', () => {
  it('un nombre con <script> sale escapado en el HTML (llamada directa: el registro no admite esos caracteres)', () => {
    const payload = '<script>alert(1)</script>';
    const m = buildFriendEmail({ type: 'friendRequest', lang: 'es', username: payload, recipient: 'beto', link: 'http://x/amigos' });
    expect(m.html).not.toContain('<script>');
    expect(m.html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
  });

  it('el registro rechaza un nombre con <script> (no llega a los correos)', async () => {
    const res = await request(app).post('/api/auth/register').send({ username: '<script>', email: 'x@example.com', password: PASSWORD });
    expect(res.status).toBe(400);
  });

  it('los textos de amistad existen en es y en con las mismas claves', async () => {
    const { es } = await import('../src/i18n/es.js');
    const { en } = await import('../src/i18n/en.js');
    const keys = Object.keys(es).filter((k) => /^mail\.(friendRequest|friendAccepted|footer)\./.test(k));
    expect(keys.length).toBeGreaterThan(0);
    expect(Object.keys(en).filter((k) => /^mail\.(friendRequest|friendAccepted|footer)\./.test(k)).sort()).toEqual(keys.sort());
    for (const k of keys) {
      expect(en[k], k).toBeTruthy();
      expect(en[k], k).not.toBe(es[k]);
    }
  });
});
