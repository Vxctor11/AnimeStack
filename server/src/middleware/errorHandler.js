import { HttpError } from '../errors.js';
import { config } from '../config.js';

export function notFound(req, res) {
  res.status(404).json({ error: 'Ruta no encontrada' });
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message, fields: err.fields });
  }
  // JSON mal formado en el body
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'El cuerpo de la petición no es JSON válido' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'La petición es demasiado grande' });
  }
  // %XX roto en la URL: el router no puede decodificar el parámetro y marca el error con 400.
  if (err instanceof URIError && err.status === 400) {
    return res.status(400).json({ error: 'La dirección no es válida' });
  }
  // Otros errores 4xx de body-parser (codificación o charset no soportados, cuerpo
  // comprimido corrupto…). El mensaje original no se reenvía al cliente.
  if (err.expose && err.status >= 400 && err.status < 500) {
    const message = err.status === 415 ? 'Formato de la petición no soportado' : 'La petición no es válida';
    return res.status(err.status).json({ error: message });
  }
  if (!config.isTest) console.error(err);
  res.status(500).json({ error: 'Error interno del servidor' });
}
