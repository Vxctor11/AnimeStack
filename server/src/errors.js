import { translate } from './i18n/index.js';

const translateFields = (lang, fields) =>
  fields && Object.fromEntries(Object.entries(fields).map(([name, message]) => [name, translate(lang, message)]));

// Error con código HTTP y mensaje para el usuario. Los mensajes son claves de i18n (o msg() si
// llevan datos). .message y .fields quedan en español; body() responde en el idioma pedido.
export class HttpError extends Error {
  constructor(status, message, fields) {
    super(translate('es', message));
    this.status = status;
    this.i18n = { message, fields };
    this.fields = translateFields('es', fields); // { campo: 'mensaje' } para errores de formulario
  }

  body(lang) {
    return { error: translate(lang, this.i18n.message), fields: translateFields(lang, this.i18n.fields) };
  }
}
