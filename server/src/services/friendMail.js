// Avisos de amistad por correo (C-12). Salen después de confirmar la transacción y en segundo plano
// (runInBackground): un fallo nunca cambia la respuesta de la API. Cada correo va en el idioma del
// destinatario (users.lang) y solo si tiene los avisos encendidos (users.email_notifications).
import { config } from '../config.js';
import { pool } from '../db.js';
import { translate } from '../i18n/index.js';
import { escapeHtml, mailer, maskEmail } from './mailer.js';
import { runInBackground } from './background.js';

// Antispam en memoria, con una ventana deslizante de 24 h (BACK-31):
//  - por pareja: un correo de solicitud por remitente → destinatario (enviar, cancelar y volver a
//    enviar no repite el correo);
//  - por destinatario: como mucho 10 correos de solicitud, vengan de quien vengan (con N cuentas no se
//    puede llenar el buzón de una persona);
//  - global: como mucho 60 correos de amistad (solicitud + aceptada), para que a la recuperación de
//    contraseña le queden ≥ 40 de los 100 diarios del plan gratis de Resend. La recuperación no cuenta.
// Un intento a un destinatario con los avisos apagados no gasta ningún tope. Pasarse de un tope solo
// omite el correo (se anota sin datos personales): la API responde igual.
export const FRIEND_REQUEST_MAIL_WINDOW_MS = 24 * 60 * 60 * 1000;
export const FRIEND_REQUEST_MAIL_PER_RECIPIENT = 10;
export const FRIEND_MAIL_GLOBAL = 60;
const SWEEP_ABOVE = 10_000; // con tantas entradas guardadas se borran las caducadas
const lastRequestMail = new Map(); // "fromId:toId" -> ms
const recipientMail = new Map(); // toId -> [ms, …] (solicitudes enviadas a esa persona)
const globalMail = []; // [ms, …] (todos los correos de amistad)

export function resetFriendMailThrottle() {
  lastRequestMail.clear();
  recipientMail.clear();
  globalMail.length = 0;
}

const fresh = (list, now) => {
  while (list.length && now - list[0] >= FRIEND_REQUEST_MAIL_WINDOW_MS) list.shift();
  return list;
};

function sweep(now) {
  for (const [k, t] of lastRequestMail) if (now - t >= FRIEND_REQUEST_MAIL_WINDOW_MS) lastRequestMail.delete(k);
  for (const [id, list] of recipientMail) if (fresh(list, now).length === 0) recipientMail.delete(id);
}

const dropOne = (list, value) => {
  const i = list.lastIndexOf(value);
  if (i !== -1) list.splice(i, 1);
};

// Reserva el envío de forma síncrona (sin await antes): dos solicitudes a la vez no pasan las dos.
// Devuelve una función que deshace la reserva (avisos apagados o fallo al leer), o null si un tope
// lo impide. `request` es un correo de solicitud (con topes por pareja y destinatario); si no, es el
// de «aceptó», que solo cuenta para el global.
function reserve({ request, fromId, toId }, now = Date.now()) {
  const pair = `${fromId}:${toId}`;
  const last = lastRequestMail.get(pair);
  if (request && last !== undefined && now - last < FRIEND_REQUEST_MAIL_WINDOW_MS) return null;
  const toRecipient = request ? fresh(recipientMail.get(toId) ?? [], now) : null;
  if (request && toRecipient.length >= FRIEND_REQUEST_MAIL_PER_RECIPIENT) {
    console.warn('Correo de solicitud de amistad omitido: tope por destinatario');
    return null;
  }
  if (fresh(globalMail, now).length >= FRIEND_MAIL_GLOBAL) {
    console.warn('Correo de amistad omitido: tope global de 24 h');
    return null;
  }
  if (lastRequestMail.size + recipientMail.size >= SWEEP_ABOVE) sweep(now);

  globalMail.push(now);
  if (request) {
    lastRequestMail.set(pair, now);
    toRecipient.push(now);
    recipientMail.set(toId, toRecipient);
  }
  return () => {
    dropOne(globalMail, now);
    if (!request) return;
    if (lastRequestMail.get(pair) === now) lastRequestMail.delete(pair);
    const list = recipientMail.get(toId);
    if (list) {
      dropOne(list, now);
      if (list.length === 0) recipientMail.delete(toId);
    }
  };
}

const profileLink = (username) => `${config.mail.appUrl}/u/${encodeURIComponent(username)}`;

async function loadUsers(ids) {
  const [rows] = await pool.query('SELECT id, username, email, lang, email_notifications FROM users WHERE id IN (?)', [ids]);
  return new Map(rows.map((r) => [r.id, r]));
}

// Asunto, texto y HTML, con el mismo estilo que el de recuperación. `type` es friendRequest o
// friendAccepted; `username` es quien envió o aceptó; `recipient`, el nombre del destinatario.
export function buildFriendEmail({ type, lang, username, recipient, link }) {
  const t = (key, params) => translate(lang, params ? { key, params } : key);
  const hello = t(`mail.${type}.hello`, { username: recipient });
  const intro = t(`mail.${type}.intro`, { username });
  const footer = t('mail.footer.optOut');
  const footerLink = profileLink(recipient);
  const url = escapeHtml(link);
  return {
    subject: t(`mail.${type}.subject`, { username }),
    text: `${hello}\n\n${intro}\n\n${link}\n\n--\n${footer}\n${footerLink}\n`,
    html: `<!doctype html>
<html lang="${lang}">
<body style="margin:0;padding:24px;background:#f6f4ef;font-family:Arial,Helvetica,sans-serif;color:#1d1b16;">
  <div style="max-width:480px;margin:0 auto;padding:28px;background:#ffffff;border-radius:16px;">
    <p style="margin:0 0 16px;font-size:16px;">${escapeHtml(hello)}</p>
    <p style="margin:0 0 24px;font-size:16px;line-height:1.5;">${escapeHtml(intro)}</p>
    <p style="margin:0 0 24px;"><a href="${url}" style="display:inline-block;padding:12px 22px;background:#1d1b16;color:#ffffff;text-decoration:none;border-radius:10px;font-weight:bold;">${escapeHtml(t(`mail.${type}.button`))}</a></p>
    <p style="margin:0 0 6px;font-size:13px;color:#5b574d;">${escapeHtml(t('mail.footer.linkHint'))}</p>
    <p style="margin:0 0 24px;font-size:13px;word-break:break-all;"><a href="${url}" style="color:#1d1b16;">${url}</a></p>
    <p style="margin:0;font-size:12px;line-height:1.5;color:#5b574d;">${escapeHtml(footer)} <a href="${escapeHtml(footerLink)}" style="color:#5b574d;">${escapeHtml(footerLink)}</a></p>
  </div>
</body>
</html>
`,
  };
}

// Envía un correo de amistad a `toId` sobre `fromId`. Devuelve si salió (false: sin cuenta o avisos
// apagados). Un fallo del envío se anota con el correo enmascarado y no se propaga.
async function sendFriendMail({ kind, type, fromId, toId, link }) {
  const users = await loadUsers([fromId, toId]);
  const from = users.get(fromId);
  const to = users.get(toId);
  if (!from || !to || !to.email_notifications) return false;
  const lang = to.lang === 'en' ? 'en' : 'es';
  const target = link(from);
  try {
    await mailer.send({
      to: to.email,
      lang,
      link: target,
      kind,
      ...buildFriendEmail({ type, lang, username: from.username, recipient: to.username, link: target }),
    });
  } catch (err) {
    console.error(`No se pudo enviar el correo ${kind} a ${maskEmail(to.email)}: ${err.message}`);
  }
  return true;
}

// Reserva, envía y, si no salió nada (avisos apagados) o falló la lectura, devuelve los cupos.
function notify(reservation, job, label) {
  if (!reservation) return;
  runInBackground(
    job.then(
      (sent) => {
        if (!sent) reservation(); // avisos apagados: no gasta ningún tope
      },
      (err) => {
        reservation();
        throw err;
      },
    ),
    label,
  );
}

// Solicitud pendiente nueva: aviso a quien la recibe, con los topes de arriba.
export function notifyFriendRequest({ fromId, toId }) {
  const reservation = reserve({ request: true, fromId, toId });
  if (!reservation) return;
  notify(
    reservation,
    sendFriendMail({ kind: 'friend-request', type: 'friendRequest', fromId, toId, link: () => `${config.mail.appUrl}/amigos` }),
    'No se pudo procesar el aviso de solicitud de amistad',
  );
}

// Solicitud aceptada (o cruce que se acepta solo): aviso a quien la envió, con el perfil de quien aceptó.
// Solo cuenta para el tope global.
export function notifyFriendAccepted({ accepterId, requesterId }) {
  const reservation = reserve({ request: false, fromId: accepterId, toId: requesterId });
  if (!reservation) return;
  notify(
    reservation,
    sendFriendMail({
      kind: 'friend-accepted',
      type: 'friendAccepted',
      fromId: accepterId,
      toId: requesterId,
      link: (accepter) => profileLink(accepter.username),
    }),
    'No se pudo procesar el aviso de amistad aceptada',
  );
}
