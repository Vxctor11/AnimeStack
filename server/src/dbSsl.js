// SSL de MySQL a partir de DB_SSL_CA: el PEM de la CA de la base (TiDB, Aiven…). Sin valor no se
// agrega nada. Lo usan config.js y scripts/migrate.js, que no carga config.js.
const CERTIFICATE = /-----BEGIN CERTIFICATE-----([\s\S]*?)-----END CERTIFICATE-----/g;
const BASE64 = /^[A-Za-z0-9+/=]+$/;

// Según cómo se pegue, los saltos llegan como CRLF, como "\n" escritos o como espacios (Render),
// y Node no lee un PEM así. Se rearma cada certificado; devuelve '' si no hay ninguno o si
// alguno está roto: suele ser un pegado incompleto, y podría faltar justo la CA necesaria.
function normalizePem(text) {
  const blocks = [...text.matchAll(CERTIFICATE)]
    .map(([, body]) => body.replace(/\s/g, ''))
    .filter((body) => BASE64.test(body))
    .map((body) => `-----BEGIN CERTIFICATE-----\n${body.match(/.{1,64}/g).join('\n')}\n-----END CERTIFICATE-----`);
  const started = text.split('-----BEGIN CERTIFICATE-----').length - 1;
  return blocks.length === started ? blocks.join('\n') : '';
}

export function dbSslOptions(value) {
  const text = value?.replace(/\\[rn]/g, '\n').trim();
  if (!text) return {};
  const ca = normalizePem(text);
  // Mejor no arrancar que intentar conectar sin la CA.
  if (!ca) throw new Error('DB_SSL_CA no tiene un certificado PEM válido');
  // verifyIdentity: sin él mysql2 valida la cadena del certificado, pero no el nombre del host.
  return { ssl: { ca, rejectUnauthorized: true, verifyIdentity: true } };
}
