// La configuración se carga aparte para que un error en ella (p. ej. DB_SSL_CA) salga en una
// línea, sin traza. app.js y db.js la importan, así que van después.
const { config } = await import('./config.js').catch((err) => {
  console.error(err.message);
  process.exit(1);
});
const { app } = await import('./app.js');
const { checkConnection } = await import('./db.js');
const { mailer } = await import('./services/mailer.js');

try {
  await checkConnection();
} catch (err) {
  console.error('No se pudo conectar a MySQL:', err.message || err.code);
  process.exit(1);
}
console.log(`Conectado a MySQL (base "${config.db.database}")`);
console.log(`Correo de recuperación: transporte "${mailer.name}"`);

app.listen(config.port, () => {
  console.log(`Servidor escuchando en http://localhost:${config.port}`);
});
