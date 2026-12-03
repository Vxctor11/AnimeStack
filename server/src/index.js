import { app } from './app.js';
import { config } from './config.js';
import { checkConnection } from './db.js';

try {
  await checkConnection();
} catch (err) {
  console.error('No se pudo conectar a MySQL:', err.message || err.code);
  process.exit(1);
}
console.log(`Conectado a MySQL (base "${config.db.database}")`);

app.listen(config.port, () => {
  console.log(`Servidor escuchando en http://localhost:${config.port}`);
});
