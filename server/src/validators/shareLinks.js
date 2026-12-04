import { z } from 'zod';
import { LIST_STATUSES } from './common.js';

// null = compartir toda la lista
export const shareLinkBody = z.strictObject({ status: z.enum(LIST_STATUSES, { error: 'validation.status' }).nullable() });

// 32 bytes en base64url son 43 caracteres.
export const SHARE_TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
export const SHARE_ID_RE = /^\d{1,9}$/;
