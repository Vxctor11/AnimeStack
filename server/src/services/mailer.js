// Envío de correo con dos transportes. config.js elige cuál:
//  - "resend": API HTTPS de Resend (fetch, sin SDK), cuando hay RESEND_API_KEY;
//  - "log": escribe el mensaje en la consola, para desarrollo y E2E (nunca en producción).
// Un mensaje es { to, subject, html, text, lang, link, kind } (kind: 'friend-request' | 'friend-accepted';
// sin kind es el de recuperación). En las pruebas se inyecta un transporte falso con
// setMailer({ send(message) { ... } }) (o una función); setMailer() sin argumento restaura el real.
import { config } from '../config.js';

const RESEND_URL = 'https://api.resend.com/emails';
const REQUEST_TIMEOUT_MS = 10_000;

export function createResendTransport({ apiKey, from, fetchImpl = (...args) => fetch(...args) }) {
  return async ({ to, subject, html, text }) => {
    const res = await fetchImpl(RESEND_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', 'User-Agent': 'AnimeStack/1.0' },
      body: JSON.stringify({ from, to: [to], subject, html, text }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) {
      // Solo el nombre del error: el resto de la respuesta puede repetir el correo del destinatario.
      const detail = await res.json().catch(() => null);
      throw new Error(`Resend respondió ${res.status}${typeof detail?.name === 'string' ? ` (${detail.name})` : ''}`);
    }
  };
}

// Una sola línea con prefijo fijo para que el E2E la encuentre: `[mail:log] <tipo> <to> <link>`, con
// tipo reset-link, friend-request o friend-accepted (/\[mail:log\] reset-link (\S+) (\S+)/).
// Solo se usa fuera de producción: ahí el enlace (con el token) es justo lo que se quiere ver.
export function createLogTransport({ log = (line) => console.log(line) } = {}) {
  return async ({ to, subject, link, kind }) => {
    const type = kind ?? (link ? 'reset-link' : null);
    log(type && link ? `[mail:log] ${type} ${to} ${link}` : `[mail:log] mail ${to} ${subject}`);
  };
}

// Para los logs: nunca el correo completo.
export const maskEmail = (email) => String(email).replace(/^(.).*(@.*)$/, '$1***$2');

export const escapeHtml = (text) =>
  String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function createMailer({ transport = 'log', apiKey, from, fetchImpl, log } = {}) {
  const send = transport === 'resend' ? createResendTransport({ apiKey, from, fetchImpl }) : createLogTransport({ log });
  return { name: transport, send };
}

const real = createMailer(config.mail);
export const mailer = { name: real.name, send: real.send };

export function setMailer(transport) {
  const send = typeof transport === 'function' ? transport : transport?.send?.bind(transport);
  mailer.send = send ?? real.send;
}
