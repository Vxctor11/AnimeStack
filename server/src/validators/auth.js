import { z } from 'zod';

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

export const registerSchema = z.object({
  username: z
    .string({ error: 'El nombre de usuario es obligatorio' })
    .trim()
    .regex(/^[a-zA-Z0-9_]{3,30}$/, 'Usa de 3 a 30 caracteres: letras, números o guion bajo'),
  email,
  password,
});

export const loginSchema = z.object({
  email,
  password: z.string({ error: 'La contraseña es obligatoria' }).min(1, 'La contraseña es obligatoria').max(1024),
});
