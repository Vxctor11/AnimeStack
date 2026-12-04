import { HttpError } from '../errors.js';
import { config } from '../config.js';
import { translate } from '../i18n/index.js';

const send = (req, res, status, key) => res.status(status).json({ error: translate(req.lang, key) });

export function notFound(req, res) {
  send(req, res, 404, 'common.routeNotFound');
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  if (err instanceof HttpError) {
    return res.status(err.status).json(err.body(req.lang));
  }
  // JSON mal formado en el body
  if (err.type === 'entity.parse.failed') {
    return send(req, res, 400, 'common.invalidJson');
  }
  if (err.type === 'entity.too.large') {
    return send(req, res, 413, 'common.tooLarge');
  }
  // %XX roto en la URL: el router no puede decodificar el parámetro y marca el error con 400.
  if (err instanceof URIError && err.status === 400) {
    return send(req, res, 400, 'common.badUrl');
  }
  // Otros errores 4xx de body-parser (codificación o charset no soportados, cuerpo
  // comprimido corrupto…). El mensaje original no se reenvía al cliente.
  if (err.expose && err.status >= 400 && err.status < 500) {
    return send(req, res, err.status, err.status === 415 ? 'common.unsupportedFormat' : 'common.badRequest');
  }
  if (!config.isTest) console.error(err);
  send(req, res, 500, 'common.internal');
}
