import { z } from 'zod';
import { RESERVED_USERNAMES, USERNAME_RE } from './common.js';

// bcrypt solo usa los primeros 72 bytes de la contraseña: rechazamos las más largas.
const password = z
  .string({ error: 'La contraseña es obligatoria' })
  .min(8, 'La contraseña debe tener al menos 8 caracteres')
  .refine((v) => Buffer.byteLength(v, 'utf8') <= 72, 'La contraseña es demasiado larga (máx. 72 bytes)');

const email = z
  .string({ error: 'El email es obligatorio' })
  .trim()
  .toLowerCase()
  .max(255, 'El email es demasiado largo')
  .pipe(z.email('El email no es válido'));

const username = z
  .string({ error: 'El nombre de usuario es obligatorio' })
  .trim()
  .regex(USERNAME_RE, 'Usa de 3 a 30 caracteres: letras, números o guion bajo')
  .refine((v) => !RESERVED_USERNAMES.includes(v.toLowerCase()), 'Ese nombre de usuario está reservado');

export const registerSchema = z.object({
  username,
  email,
  password,
});

// Se entra con el email o con el nombre de usuario (sin distinguir mayúsculas).
export const loginSchema = z.object({
  login: z
    .string({ error: 'Escribe tu email o tu nombre de usuario' })
    .trim()
    .min(1, 'Escribe tu email o tu nombre de usuario')
    .max(255, 'Demasiado largo'),
  password: z.string({ error: 'La contraseña es obligatoria' }).min(1, 'La contraseña es obligatoria').max(1024),
});

// Cambiar el nombre de usuario: se confirma con la contraseña actual.
export const changeUsernameSchema = z.strictObject({
  username,
  password: z.string({ error: 'Escribe tu contraseña' }).min(1, 'Escribe tu contraseña').max(1024),
});
