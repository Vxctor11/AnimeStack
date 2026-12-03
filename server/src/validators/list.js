import { z } from 'zod';
import { LIST_STATUSES, MAX_EPISODES } from './common.js';

const status = z.enum(LIST_STATUSES, { error: 'Estado no válido' });
const episodesWatched = z
  .number({ error: 'Los episodios deben ser un número' })
  .int('Los episodios deben ser un número entero')
  .min(0, 'Mínimo 0')
  .max(MAX_EPISODES, `Máximo ${MAX_EPISODES}`);
const score = z
  .number({ error: 'La puntuación debe ser un número' })
  .int('La puntuación debe ser un número entero')
  .min(1, 'La puntuación va de 1 a 10')
  .max(10, 'La puntuación va de 1 a 10')
  .nullable();

// PUT: agregar o cambiar de estado
export const putEntrySchema = z.strictObject({ status, episodesWatched: episodesWatched.optional(), score: score.optional() });

// PATCH: cambios parciales sobre un anime que ya está en la lista
export const patchEntrySchema = z
  .strictObject({
    delta: z.union([z.literal(1), z.literal(-1)], { error: 'Solo se puede sumar o restar 1 episodio' }).optional(),
    episodesWatched: episodesWatched.optional(),
    score: score.optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'No hay cambios que guardar')
  .refine((v) => !(v.delta !== undefined && v.episodesWatched !== undefined), 'Usa delta o episodesWatched, no ambos');

export const listQuery = z.object({
  status: status.optional(),
});
