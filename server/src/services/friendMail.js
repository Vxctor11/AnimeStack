// Avisos de amistad por correo (C-12). Salen después de confirmar la transacción y en segundo plano
// (runInBackground): un fallo nunca cambia la respuesta de la API. Cada correo va en el idioma del
// destinatario (users.lang) y solo si tiene los avisos encendidos (users.email_notifications).
import { config } from '../config.js';
import { pool } from '../db.js';
import { translate } from '../i18n/index.js';
import { escapeHtml, mailer, maskEmail } from './mailer.js';
import { runInBackground } from './background.js';

// Antispam: como mucho un correo de solicitud por pareja (remitente → destinatario) cada 24 h, en
// memoria. Enviar, cancelar y volver a enviar no repite el correo. Un intento a un destinatario con
// los avisos apagados no consume el tope.
export const FRIEND_REQUEST_MAIL_WINDOW_MS = 24 * 60 * 60 * 1000;
const SWEEP_ABOVE = 10_000; // con tantas parejas guardadas se borran las caducadas
const lastRequestMail = new Map(); // "fromId:toId" -> ms

export function resetFriendMailThrottle() {
  lastRequestMail.clear();
}

// Reserva el envío de forma síncrona (sin await antes): dos solicitudes a la vez no pasan las dos.
function reserveRequestMail(key, now = Date.now()) {
  const last = lastRequestMail.get(key);
  if (last !== undefined && now - last < FRIEND_REQUEST_MAIL_WINDOW_MS) return false;
  if (lastRequestMail.size >= SWEEP_ABOVE) {
    for (const [k, t] of lastRequestMail) if (now - t >= FRIEND_REQUEST_MAIL_WINDOW_MS) lastRequestMail.delete(k);
  }
  lastRequestMail.set(key, now);
  return true;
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

// Solicitud pendiente nueva: aviso a quien la recibe, con el tope de 24 h por pareja.
export function notifyFriendRequest({ fromId, toId }) {
  const key = `${fromId}:${toId}`;
  if (!reserveRequestMail(key)) return;
  runInBackground(
    sendFriendMail({ kind: 'friend-request', type: 'friendRequest', fromId, toId, link: () => `${config.mail.appUrl}/amigos` }).then(
      (sent) => {
        if (!sent) lastRequestMail.delete(key); // avisos apagados: no gasta el tope
      },
      (err) => {
        lastRequestMail.delete(key);
        throw err;
      },
    ),
    'No se pudo procesar el aviso de solicitud de amistad',
  );
}

// Solicitud aceptada (o cruce que se acepta solo): aviso a quien la envió, con el perfil de quien aceptó.
export function notifyFriendAccepted({ accepterId, requesterId }) {
  runInBackground(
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
