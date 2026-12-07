// Recuperar la contraseña (C-9). El token son 32 bytes aleatorios en base64url, va por correo,
// caduca a los 30 minutos y vale una sola vez. En la base solo queda su SHA-256.
import { createHash, randomBytes } from 'node:crypto';
import { config } from '../config.js';
import { pool, withTransaction } from '../db.js';
import { HttpError } from '../errors.js';
import { translate } from '../i18n/index.js';
import { mailer } from './mailer.js';

export const RESET_TTL_MINUTES = 30;
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/; // 32 bytes en base64url
const KEEP_EXPIRED_MS = 24 * 60 * 60 * 1000; // las filas caducadas hace más de un día se borran

// Fechas de DATETIME en UTC, escritas por la app: no dependen de la zona horaria de la base.
const utc = (date) => date.toISOString().slice(0, 19).replace('T', ' ');
const hashToken = (token) => createHash('sha256').update(token).digest('hex');
// El token va en el fragmento (#): no viaja al servidor del front, ni a sus logs, ni en el Referer.
export const resetLink = (token) => `${config.mail.appUrl}/restablecer#token=${token}`;
// Para los logs: nunca el correo completo.
const maskEmail = (email) => email.replace(/^(.).*(@.*)$/, '$1***$2');

const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// Asunto, texto y HTML del correo en el idioma pedido.
export function buildResetEmail({ lang, username, link }) {
  const t = (key, params) => translate(lang, params ? { key, params } : key);
  const hello = t('mail.reset.hello', { username });
  const intro = t('mail.reset.intro');
  const expires = t('mail.reset.expires', { minutes: RESET_TTL_MINUTES });
  const ignore = t('mail.reset.ignore');
  const url = escapeHtml(link);
  return {
    subject: t('mail.reset.subject'),
    text: `${hello}\n\n${intro}\n\n${link}\n\n${expires} ${ignore}\n`,
    html: `<!doctype html>
<html lang="${lang}">
<body style="margin:0;padding:24px;background:#f6f4ef;font-family:Arial,Helvetica,sans-serif;color:#1d1b16;">
  <div style="max-width:480px;margin:0 auto;padding:28px;background:#ffffff;border-radius:16px;">
    <p style="margin:0 0 16px;font-size:16px;">${escapeHtml(hello)}</p>
    <p style="margin:0 0 24px;font-size:16px;line-height:1.5;">${escapeHtml(intro)}</p>
    <p style="margin:0 0 24px;"><a href="${url}" style="display:inline-block;padding:12px 22px;background:#1d1b16;color:#ffffff;text-decoration:none;border-radius:10px;font-weight:bold;">${escapeHtml(t('mail.reset.button'))}</a></p>
    <p style="margin:0 0 6px;font-size:13px;color:#5b574d;">${escapeHtml(t('mail.reset.linkHint'))}</p>
    <p style="margin:0 0 24px;font-size:13px;word-break:break-all;"><a href="${url}" style="color:#1d1b16;">${url}</a></p>
    <p style="margin:0;font-size:13px;line-height:1.5;color:#5b574d;">${escapeHtml(expires)} ${escapeHtml(ignore)}</p>
  </div>
</body>
</html>
`,
  };
}

// Pide un enlace para ese email. Si no hay cuenta no hace nada (y no envía nada). Un fallo del
// envío no se propaga: se anota sin el token y con el correo enmascarado.
export async function requestPasswordReset({ email, lang }) {
  const [[user]] = await pool.query('SELECT id, username, email FROM users WHERE email = ?', [email]);
  if (!user) return false;

  const token = randomBytes(32).toString('base64url');
  const now = new Date();
  await withTransaction(async (conn) => {
    // Bloquear al usuario pone en fila dos solicitudes simultáneas: solo vale el último token.
    await conn.query('SELECT id FROM users WHERE id = ? FOR UPDATE', [user.id]);
    await conn.query('UPDATE password_resets SET used_at = ? WHERE user_id = ? AND used_at IS NULL', [utc(now), user.id]);
    await conn.query('DELETE FROM password_resets WHERE user_id = ? AND expires_at < ?', [user.id, utc(new Date(now.getTime() - KEEP_EXPIRED_MS))]);
    await conn.query('INSERT INTO password_resets (user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?)', [
      user.id,
      hashToken(token),
      utc(new Date(now.getTime() + RESET_TTL_MINUTES * 60 * 1000)),
      utc(now),
    ]);
  });

  try {
    const link = resetLink(token);
    await mailer.send({ to: user.email, lang, link, ...buildResetEmail({ lang, username: user.username, link }) });
  } catch (err) {
    console.error(`No se pudo enviar el correo de recuperación a ${maskEmail(user.email)}: ${err.message}`);
  }
  return true;
}

// Cambia la contraseña con el token. Cualquier token que no sirva (mal formado, desconocido,
// caducado o ya usado) da el mismo 400. `passwordHash` ya viene calculado con bcrypt.
export async function resetPassword({ token, passwordHash }) {
  const invalid = () => new HttpError(400, 'auth.resetInvalid');
  if (typeof token !== 'string' || !TOKEN_RE.test(token)) throw invalid();
  const tokenHash = hashToken(token);

  await withTransaction(async (conn) => {
    const now = utc(new Date());
    // Mismo orden de bloqueos que requestPasswordReset (primero el usuario, después los tokens):
    // así no se cruzan. La primera lectura es solo para saber de quién es el token.
    const [[found]] = await conn.query('SELECT user_id FROM password_resets WHERE token_hash = ?', [tokenHash]);
    if (!found) throw invalid();
    await conn.query('SELECT id FROM users WHERE id = ? FOR UPDATE', [found.user_id]);
    // Con lock y después de bloquear al usuario: en TiDB una lectura normal vería el snapshot
    // del inicio de la transacción y no un token que otra petición acaba de gastar.
    const [[row]] = await conn.query(
      'SELECT id FROM password_resets WHERE token_hash = ? AND used_at IS NULL AND expires_at > ? FOR UPDATE',
      [tokenHash, now],
    );
    if (!row) throw invalid();

    const [used] = await conn.query('UPDATE password_resets SET used_at = ? WHERE id = ? AND used_at IS NULL', [now, row.id]);
    if (used.affectedRows !== 1) throw invalid(); // una sola petición gasta el token
    await conn.query('UPDATE password_resets SET used_at = ? WHERE user_id = ? AND used_at IS NULL', [now, found.user_id]);
    // Subir token_version cierra todas las sesiones abiertas.
    await conn.query('UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?', [passwordHash, found.user_id]);
  });
}

// El trabajo de forgot-password corre después de responder: así la respuesta tarda igual exista o
// no la cuenta. Se lleva la cuenta de lo pendiente para que las pruebas puedan esperarlo.
const pending = new Set();

export function runInBackground(job) {
  const task = job
    .catch((err) => console.error(`No se pudo procesar la recuperación de contraseña: ${err.message || err.code}`))
    .finally(() => pending.delete(task));
  pending.add(task);
}

export async function whenIdle() {
  while (pending.size) await Promise.allSettled(pending);
}
