import { z } from 'zod';
import { LIST_STATUSES, MAX_EPISODES } from './common.js';

const status = z.enum(LIST_STATUSES, { error: 'validation.status' });
const episodesWatched = z
  .number({ error: 'validation.episodes.number' })
  .int('validation.episodes.integer')
  .min(0, 'list.min0')
  .max(MAX_EPISODES, 'validation.episodes.max');
const score = z
  .number({ error: 'validation.score.number' })
  .int('validation.score.integer')
  .min(1, 'validation.score.range')
  .max(10, 'validation.score.range')
  .nullable();

// PUT: agregar o cambiar de estado
export const putEntrySchema = z.strictObject({ status, episodesWatched: episodesWatched.optional(), score: score.optional() });

// PATCH: cambios parciales sobre un anime que ya está en la lista
export const patchEntrySchema = z
  .strictObject({
    delta: z.union([z.literal(1), z.literal(-1)], { error: 'validation.delta' }).optional(),
    episodesWatched: episodesWatched.optional(),
    score: score.optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'validation.noChanges')
  .refine((v) => !(v.delta !== undefined && v.episodesWatched !== undefined), 'validation.deltaOrEpisodes');

export const listQuery = z.object({
  status: status.optional(),
});
