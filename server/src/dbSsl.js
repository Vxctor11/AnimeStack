// SSL de MySQL a partir de DB_SSL_CA: el PEM de la CA (Aiven lo exige), con saltos de línea
// reales o escritos como "\n". Sin valor no se agrega nada. Lo usan config.js y
// scripts/migrate.js, que no carga config.js.
export function dbSslOptions(value) {
  const ca = value?.replaceAll('\\n', '\n').trim();
  return ca ? { ssl: { ca, rejectUnauthorized: true } } : {};
}
