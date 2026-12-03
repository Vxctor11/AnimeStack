import { z } from 'zod';

export const LIST_STATUSES = ['watched', 'watching', 'plan_to_watch', 'dropped'];
export const MAX_EPISODES = 5000;
export const USERNAME_RE = /^[a-zA-Z0-9_]{3,30}$/;
// Chocarían con rutas (/api/users/search, /api/me) o se prestan a suplantación.
export const RESERVED_USERNAMES = ['search', 'me', 'admin', 'api'];

// IDs que llegan en la URL como texto: solo dígitos, sin "1e3" ni negativos.
export const malIdParam = z.object({
  malId: z
    .string()
    .regex(/^\d{1,9}$/, 'El id del anime no es válido')
    .transform(Number)
    .refine((n) => n > 0, 'El id del anime no es válido'),
});

export const pageQuery = z.object({
  page: z.coerce.number('La página debe ser un número').int('La página debe ser un número entero').min(1, 'La página mínima es 1').max(1000, 'Página demasiado alta').default(1),
});
