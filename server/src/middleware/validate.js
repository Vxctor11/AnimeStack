import { HttpError } from '../errors.js';

// Valida req[source] con un esquema zod y deja el resultado limpio en req.valid[source].
export function validate(schema, source = 'body') {
  return (req, res, next) => {
    const result = schema.safeParse(req[source] ?? {});
    if (!result.success) {
      const fields = {};
      for (const issue of result.error.issues) {
        const key = issue.path.join('.') || '_';
        if (!fields[key]) fields[key] = issue.message;
      }
      return next(new HttpError(400, 'Revisa los datos enviados', fields));
    }
    req.valid = { ...req.valid, [source]: result.data };
    next();
  };
}
