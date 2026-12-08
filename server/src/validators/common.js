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
    .regex(/^\d{1,9}$/, 'validation.animeId')
    .transform(Number)
    .refine((n) => n > 0, 'validation.animeId'),
});

export const pageQuery = z.object({
  page: z.coerce.number('validation.page.number').int('validation.page.integer').min(1, 'validation.page.min').max(1000, 'validation.page.max').default(1),
});

// Géneros permitidos en la búsqueda (C-16): el GenreCollection de AniList sin Hentai. Mismo orden y
// mismos nombres (en inglés) que la lista del front.
export const SEARCH_GENRES = [
  'Action', 'Adventure', 'Comedy', 'Drama', 'Ecchi', 'Fantasy', 'Horror', 'Mahou Shoujo', 'Mecha',
  'Music', 'Mystery', 'Psychological', 'Romance', 'Sci-Fi', 'Slice of Life', 'Sports', 'Supernatural', 'Thriller',
];
export const MAX_SEARCH_GENRES = 3;
