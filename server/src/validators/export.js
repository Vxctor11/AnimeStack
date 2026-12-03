import { z } from 'zod';
import { LIST_STATUSES } from './common.js';

const status = z.enum(LIST_STATUSES, { error: 'Estado no válido' });

export const exportQuery = z.object({
  format: z.enum(['csv', 'json'], { error: 'El formato debe ser csv o json' }),
  status: status.optional(),
  // Separador del CSV (Excel en español suele esperar ";"). Con json no tiene efecto.
  sep: z.enum(['comma', 'semicolon'], { error: 'El separador debe ser comma o semicolon' }).default('comma'),
});

// null = compartir toda la lista
export const shareLinkBody = z.strictObject({ status: status.nullable() });

// 32 bytes en base64url son 43 caracteres.
export const SHARE_TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
export const SHARE_ID_RE = /^\d{1,9}$/;
