import { app } from './app.js';
import { config } from './config.js';
import { checkConnection } from './db.js';

app.listen(config.port, () => {
  console.log(`Servidor escuchando en http://localhost:${config.port}`);
});

checkConnection()
  .then(() => console.log(`Conectado a MySQL (base "${config.db.database}")`))
  .catch((err) => console.error('No se pudo conectar a MySQL:', err.message));
