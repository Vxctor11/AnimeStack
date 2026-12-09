import 'dotenv/config';
import { dbSslOptions } from './dbSsl.js';

const isTest = process.env.NODE_ENV === 'test';

function required(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Falta la variable de entorno ${name} (revisa server/.env)`);
  }
  return value;
}

const jwtSecret = required('JWT_SECRET');
if (jwtSecret.length < 32) {
  throw new Error('JWT_SECRET debe tener al menos 32 caracteres');
}

const catalogProvider = process.env.CATALOG_PROVIDER || 'jikan';
if (!['jikan', 'rapidapi', 'anilist', 'fixture'].includes(catalogProvider)) {
  throw new Error('CATALOG_PROVIDER debe ser "jikan", "rapidapi", "anilist" o "fixture"');
}
// "fixture" son datos de mentira para las pruebas E2E.
if (catalogProvider === 'fixture' && process.env.NODE_ENV === 'production') {
  throw new Error('CATALOG_PROVIDER=fixture no se puede usar en producción');
}

const isProduction = process.env.NODE_ENV === 'production';
const clientOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5174';

// Correo de recuperación de contraseña: con RESEND_API_KEY se envía por Resend; sin ella el
// mensaje se escribe en la consola (desarrollo y E2E). En producción la clave es obligatoria.
const resendApiKey = (process.env.RESEND_API_KEY || '').trim();
if (isProduction && !resendApiKey) {
  throw new Error('Falta RESEND_API_KEY: en producción hace falta para enviar el correo de recuperación de contraseña');
}
// La dirección del front que va en el enlace del correo; por defecto, la misma de CLIENT_ORIGIN.
const publicAppUrl = (process.env.PUBLIC_APP_URL || clientOrigin).trim().replace(/\/+$/, '');
if (!/^https?:\/\/[^\s/]+/i.test(publicAppUrl)) {
  throw new Error('PUBLIC_APP_URL debe ser una dirección http(s), p. ej. https://animestack.online');
}
// En producción el enlace del correo (recuperar contraseña, avisos) debe ir por https.
if (isProduction && !/^https:\/\//i.test(publicAppUrl)) {
  throw new Error('PUBLIC_APP_URL debe empezar por https:// en producción, p. ej. https://animestack.online');
}

// Cuántos proxies hay delante del servidor en producción (para saber la IP real).
const trustProxy = Number(process.env.TRUST_PROXY || 1);
if (!Number.isInteger(trustProxy) || trustProxy < 0) {
  throw new Error('TRUST_PROXY debe ser un número entero (0 o más)');
}

// Secreto compartido con el Worker de Cloudflare, que firma la IP del visitante (C-14). Opcional: sin
// él, los límites usan req.ip como antes. En producción solo se avisa; nunca impide arrancar.
const proxySecret = (process.env.PROXY_SECRET || '').trim();
if (isProduction && !proxySecret) {
  console.warn('PROXY_SECRET no está definido: los límites por IP usan req.ip y pueden no distinguir a los visitantes');
}

export const config = {
  trustProxy,
  proxySecret,
  catalog: {
    provider: catalogProvider,
    rapidapi: { host: process.env.RAPIDAPI_HOST, key: process.env.RAPIDAPI_KEY },
  },
  isTest,
  isProduction,
  port: Number(process.env.PORT) || 3000,
  clientOrigin,
  mail: {
    transport: resendApiKey ? 'resend' : 'log',
    apiKey: resendApiKey,
    from: (process.env.MAIL_FROM || '').trim() || 'AnimeStack <noreply@animestack.online>',
    appUrl: publicAppUrl,
  },
  jwtSecret,
  jwtExpiresIn: '7d',
  sessionMaxAgeMs: 7 * 24 * 60 * 60 * 1000,
  cookieName: 'animestack_session',
  db: {
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: isTest ? required('DB_NAME_TEST') : required('DB_NAME'),
    ...dbSslOptions(process.env.DB_SSL_CA),
  },
};
