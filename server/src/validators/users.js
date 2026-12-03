import { z } from 'zod';

export const USERNAME_RE = /^[a-zA-Z0-9_]{3,30}$/;

export const usernameParam = z.object({
  username: z.string().regex(USERNAME_RE, 'Ese nombre de usuario no es válido'),
});

export const userSearchQuery = z.object({
  q: z
    .string({ error: 'Escribe un nombre de usuario' })
    .trim()
    .min(2, 'Escribe al menos 2 caracteres')
    .max(30, 'Máximo 30 caracteres')
    .regex(/^[a-zA-Z0-9_]+$/, 'Solo letras, números o guion bajo'),
});

export const friendRequestBody = z.strictObject({
  username: z.string({ error: 'Indica a quién quieres agregar' }).trim().regex(USERNAME_RE, 'Ese nombre de usuario no es válido'),
});

export const requestIdParam = z.object({
  id: z
    .string()
    .regex(/^\d{1,10}$/, 'La solicitud no es válida')
    .transform(Number)
    .refine((n) => n > 0 && n <= 4294967295, 'La solicitud no es válida'),
});
