// Filtros del catálogo (C-18): GET /api/anime/browse. Todo es opcional; un valor vacío cuenta como
// ausente; los parámetros desconocidos se ignoran; un valor inválido → 400 con la clave i18n.
import { z } from 'zod';
import { genresParam, pageQuery } from './common.js';

export const BROWSE_SORTS = ['popularity', 'score', 'recent', 'title'];
export const BROWSE_FORMATS = ['tv', 'movie', 'ova', 'ona', 'special'];
export const BROWSE_STATUSES = ['airing', 'finished', 'upcoming'];
export const MIN_BROWSE_YEAR = 1960;
const YEARS_AHEAD = 2;

// "" → ausente, y sin distinguir mayúsculas (el valor normalizado es el de la lista).
const word = (values, error) =>
  z.preprocess((v) => (v === '' ? undefined : typeof v === 'string' ? v.trim().toLowerCase() : v), z.enum(values, { error }).optional());

const year = z.preprocess(
  (v) => (v === '' ? undefined : v),
  z
    .string({ error: 'validation.browse.year' })
    .regex(/^\d{4}$/, 'validation.browse.year')
    .transform(Number)
    .refine((y) => y >= MIN_BROWSE_YEAR && y <= new Date().getUTCFullYear() + YEARS_AHEAD, 'validation.browse.year')
    .optional(),
);

export const browseQuery = pageQuery.extend({
  sort: word(BROWSE_SORTS, 'validation.browse.sort').transform((v) => v ?? 'popularity'),
  genres: genresParam.optional().transform((g) => g ?? []),
  format: word(BROWSE_FORMATS, 'validation.browse.format'),
  status: word(BROWSE_STATUSES, 'validation.browse.status'),
  year,
});
