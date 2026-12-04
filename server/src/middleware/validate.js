import { HttpError } from '../errors.js';
import { msg } from '../i18n/index.js';

// Valida req[source] con un esquema zod y deja el resultado limpio en req.valid[source].
export function validate(schema, source = 'body') {
  return (req, res, next) => {
    const result = schema.safeParse(req[source] ?? {});
    if (!result.success) {
      // Un cuerpo que no es un objeto (p. ej. un array) no tiene campos que señalar.
      if (result.error.issues.some((issue) => issue.code === 'invalid_type' && issue.path.length === 0)) {
        return next(new HttpError(400, 'common.invalidBody'));
      }
      const fields = {};
      for (const issue of result.error.issues) {
        const key = issue.path.join('.') || '_';
        // Los esquemas dan claves de i18n; el aviso de campos de más lo trae zod, así que se cambia aquí.
        const message =
          issue.code === 'unrecognized_keys' ? msg('validation.unknownField', { fields: issue.keys.join(', ') }) : issue.message;
        if (!fields[key]) fields[key] = message;
      }
      return next(new HttpError(400, 'common.checkData', fields));
    }
    req.valid = { ...req.valid, [source]: result.data };
    next();
  };
}
