// BACK-31: topes de los correos de amistad por destinatario (10 solicitudes) y globales (60 en total),
// en una ventana de 24 h, sin tocar la recuperación de contraseña ni la respuesta de la API.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { pool } from '../src/db.js';
import { setMailer } from '../src/services/mailer.js';
import { whenIdle } from '../src/services/background.js';
import {
  resetFriendMailThrottle,
  FRIEND_MAIL_GLOBAL,
  FRIEND_REQUEST_MAIL_PER_RECIPIENT,
  FRIEND_REQUEST_MAIL_WINDOW_MS,
} from '../src/services/friendMail.js';
import { useTestDb } from './helpers/testDb.js';
import { PASSWORD } from './helpers/users.js';

useTestDb();

let sent;
beforeEach(() => {
  sent = [];
  resetFriendMailThrottle();
  setMailer(async (m) => sent.push(m));
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  setMailer();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

async function user(username) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({ username, email: `${username}@example.com`, password: PASSWORD });
  if (res.status !== 201) throw new Error(`registro de ${username}: ${res.status}`);
  return agent;
}
const send = (agent, to) => agent.post('/api/friends/requests').send({ username: to });
const kinds = () => sent.map((m) => m.kind);

describe('tope por destinatario', () => {
  it('11 solicitudes de 11 remitentes a la misma persona → 10 correos y las 11 solicitudes se crean', async () => {
    await user('victima');
    for (let i = 0; i < FRIEND_REQUEST_MAIL_PER_RECIPIENT + 1; i++) {
      const res = await send(await user(`spam${i}`), 'victima');
      expect(res.status).toBe(201);
    }
    await whenIdle();
    expect(sent).toHaveLength(FRIEND_REQUEST_MAIL_PER_RECIPIENT);
    expect(sent.every((m) => m.to === 'victima@example.com')).toBe(true);
    const [[{ total }]] = await pool.query("SELECT COUNT(*) AS total FROM friendships WHERE status = 'pending'");
    expect(Number(total)).toBe(FRIEND_REQUEST_MAIL_PER_RECIPIENT + 1);
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('tope por destinatario'));
    expect(console.warn.mock.calls.flat().join(' ')).not.toMatch(/victima|spam|@/);
  }, 60_000);

  it('otro destinatario no se ve afectado, y las aceptaciones no cuentan para este tope', async () => {
    await user('victima');
    const otra = await user('otra');
    for (let i = 0; i < FRIEND_REQUEST_MAIL_PER_RECIPIENT; i++) await send(await user(`spam${i}`), 'victima');
    await whenIdle();
    sent.length = 0;
    await send(await user('extra'), 'otra');
    await whenIdle();
    expect(sent.map((m) => m.to)).toEqual(['otra@example.com']);
    const inbox = await otra.get('/api/friends/requests');
    await otra.post(`/api/friends/requests/${inbox.body.incoming[0].id}/accept`);
    await whenIdle();
    expect(kinds()).toEqual(['friend-request', 'friend-accepted']);
  }, 60_000);

  it('con los avisos apagados el intento no gasta el tope', async () => {
    const victima = await user('victima');
    await victima.patch('/api/me/account/preferences').send({ emailNotifications: false });
    for (let i = 0; i < FRIEND_REQUEST_MAIL_PER_RECIPIENT + 2; i++) await send(await user(`spam${i}`), 'victima');
    await whenIdle();
    expect(sent).toHaveLength(0);
    await victima.patch('/api/me/account/preferences').send({ emailNotifications: true });
    await send(await user('nuevo'), 'victima');
    await whenIdle();
    expect(sent).toHaveLength(1);
  }, 60_000);

  it('pasadas 24 h vuelve a permitir', async () => {
    const start = new Date('2026-12-09T10:00:00Z');
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(start);
    await user('victima');
    for (let i = 0; i < FRIEND_REQUEST_MAIL_PER_RECIPIENT; i++) await send(await user(`spam${i}`), 'victima');
    await whenIdle();
    await send(await user('tarde'), 'victima');
    await whenIdle();
    expect(sent).toHaveLength(FRIEND_REQUEST_MAIL_PER_RECIPIENT);

    vi.setSystemTime(start.getTime() + FRIEND_REQUEST_MAIL_WINDOW_MS + 1000);
    await send(await user('despues'), 'victima');
    await whenIdle();
    expect(sent).toHaveLength(FRIEND_REQUEST_MAIL_PER_RECIPIENT + 1);
  }, 60_000);
});

describe('tope global', () => {
  it('con 60 correos de amistad no sale el siguiente (ni de solicitud ni de «aceptó»), pero la recuperación sí', async () => {
    // 6 destinatarios × 10 solicitudes = 60 correos de solicitud.
    const receivers = [];
    for (let r = 0; r < 6; r++) receivers.push(await user(`dest${r}`));
    const first = [];
    for (let i = 0; i < FRIEND_MAIL_GLOBAL; i++) {
      const res = await send(await user(`rem${i}`), `dest${i % 6}`);
      expect(res.status).toBe(201);
      if (i < 6) first.push(res.body.friendship.requestId);
    }
    await whenIdle();
    expect(sent).toHaveLength(FRIEND_MAIL_GLOBAL);

    // Solicitud a un destinatario nuevo: se crea, pero no sale el correo.
    await user('libre');
    expect((await send(await user('remx'), 'libre')).status).toBe(201);
    // Aceptar una solicitud: se acepta, pero no sale el «aceptó».
    const accepted = await receivers[0].post(`/api/friends/requests/${first[0]}/accept`);
    expect(accepted.status).toBe(200);
    await whenIdle();
    expect(sent).toHaveLength(FRIEND_MAIL_GLOBAL);
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('tope global'));

    // La recuperación de contraseña no cuenta ni se ve afectada.
    const forgot = await request(app).post('/api/auth/forgot-password').send({ email: 'dest1@example.com' });
    expect(forgot.status).toBe(204);
    await whenIdle();
    expect(sent).toHaveLength(FRIEND_MAIL_GLOBAL + 1);
    expect(sent.at(-1).kind).toBeUndefined();
    expect(sent.at(-1).link).toMatch(/\/restablecer#token=/);
  }, 120_000);

  it('una «aceptó» cuenta para el global, y pasadas 24 h todo vuelve a salir', async () => {
    const start = new Date('2026-12-09T10:00:00Z');
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(start);
    const dest = await user('dest');
    const ids = [];
    for (let i = 0; i < 2; i++) ids.push((await send(await user(`rem${i}`), 'dest')).body.friendship.requestId);
    await dest.post(`/api/friends/requests/${ids[0]}/accept`);
    await whenIdle();
    expect(kinds()).toEqual(['friend-request', 'friend-request', 'friend-accepted']);

    vi.setSystemTime(start.getTime() + FRIEND_REQUEST_MAIL_WINDOW_MS + 1000);
    await dest.post(`/api/friends/requests/${ids[1]}/accept`);
    await whenIdle();
    expect(sent).toHaveLength(4);
  }, 60_000);
});
