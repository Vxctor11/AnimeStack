import { z } from 'zod';
import { RESERVED_USERNAMES, USERNAME_RE } from './common.js';

// Los mensajes son claves de i18n: se traducen al responder.

// bcrypt solo usa los primeros 72 bytes de la contraseña: rechazamos las más largas.
const password = z
  .string({ error: 'validation.password.required' })
  .min(8, 'validation.password.short')
  .refine((v) => Buffer.byteLength(v, 'utf8') <= 72, 'validation.password.long');

const email = z
  .string({ error: 'validation.email.required' })
  .trim()
  .toLowerCase()
  .max(255, 'validation.email.long')
  .pipe(z.email('validation.email.invalid'));

const username = z
  .string({ error: 'validation.username.required' })
  .trim()
  .regex(USERNAME_RE, 'validation.username.format')
  .refine((v) => !RESERVED_USERNAMES.includes(v.toLowerCase()), 'validation.username.reserved');

export const registerSchema = z.object({
  username,
  email,
  password,
});

// Se entra con el email o con el nombre de usuario (sin distinguir mayúsculas).
export const loginSchema = z.object({
  login: z
    .string({ error: 'validation.login.required' })
    .trim()
    .min(1, 'validation.login.required')
    .max(255, 'validation.tooLong'),
  password: z.string({ error: 'validation.password.required' }).min(1, 'validation.password.required').max(1024, 'validation.password.max'),
});

// Preferencias de la cuenta (C-12): al menos un campo.
export const preferencesSchema = z
  .strictObject({
    lang: z.enum(['es', 'en'], { error: 'validation.preferences.lang' }).optional(),
    emailNotifications: z.boolean({ error: 'validation.preferences.emailNotifications' }).optional(),
  })
  .refine((v) => v.lang !== undefined || v.emailNotifications !== undefined, 'validation.preferences.empty');

// Recuperar la contraseña: el email con las mismas reglas del registro.
export const forgotPasswordSchema = z.strictObject({ email });

// La contraseña nueva sigue las reglas del registro. El token no se valida aquí: resetPassword
// responde lo mismo ante cualquier token que no sirva, falte o esté mal formado.
export const resetPasswordSchema = z.strictObject({ token: z.unknown().optional(), password });

// Cambiar el nombre de usuario: se confirma con la contraseña actual.
export const changeUsernameSchema = z.strictObject({
  username,
  password: z.string({ error: 'validation.password.enter' }).min(1, 'validation.password.enter').max(1024, 'validation.password.max'),
});
