import { Router } from 'express';
import { z } from 'zod';
import { optionalAuth } from '../middleware/optionalAuth.js';
import { openCatalogLimiter } from '../middleware/rateLimits.js';
import { validate } from '../middleware/validate.js';
import { catalog } from '../services/catalog/index.js';
import { news } from '../services/news.js';
import { MAX_SEARCH_GENRES, SEARCH_GENRES, malIdParam, pageQuery } from '../validators/common.js';

const GENRE_BY_LOWER = new Map(SEARCH_GENRES.map((g) => [g.toLowerCase(), g]));

// "Action,drama" → ['Action', 'Drama']: separados por comas, de la lista fija sin distinguir
// mayúsculas (se normalizan al nombre exacto), sin repetir y hasta 3. Vacío = sin filtro.
const genresParam = z
  .string({ error: 'validation.search.genres' })
  .transform((value, ctx) => {
    if (value.trim() === '') return [];
    const genres = [];
    for (const part of value.split(',')) {
      const genre = GENRE_BY_LOWER.get(part.trim().toLowerCase());
      if (!genre || genres.includes(genre) || genres.length >= MAX_SEARCH_GENRES) {
        ctx.addIssue({ code: 'custom', message: 'validation.search.genres' });
        return z.NEVER;
      }
      genres.push(genre);
    }
    return genres;
  });

// Se exige q o genres (C-16). Un q vacío cuenta como ausente.
const searchQuery = pageQuery
  .extend({
    q: z
      .string({ error: 'validation.search.required' })
      .trim()
      .max(100, 'validation.search.long')
      .optional()
      .transform((q) => q ?? ''),
    genres: genresParam.optional().transform((g) => g ?? []),
  })
  .refine((v) => v.q !== '' || v.genres.length > 0, { message: 'validation.search.required', path: ['q'] });

export const animeRouter = Router();
// Todo el catálogo está abierto a visitantes (C-10, C-11): las respuestas no dependen del usuario.
animeRouter.use(optionalAuth, openCatalogLimiter);

// Buscar también está abierto (C-11): con la cuota de AniList ya no hace falta cuenta. Va antes que /:malId.
animeRouter.get('/search', validate(searchQuery, 'query'), async (req, res) => {
  const { q, page, genres } = req.valid.query;
  // Sin géneros se llama como siempre, search(q, page): los proveedores sin filtro no se enteran.
  res.json(await (genres.length ? catalog.search(q, page, genres) : catalog.search(q, page)));
});

animeRouter.get('/season', validate(pageQuery, 'query'), async (req, res) => {
  res.json(await catalog.seasonNow(req.valid.query.page));
});

animeRouter.get('/top', validate(pageQuery, 'query'), async (req, res) => {
  res.json(await catalog.top(req.valid.query.page));
});

animeRouter.get('/:malId', validate(malIdParam, 'params'), async (req, res) => {
  res.json({ anime: await catalog.detail(req.valid.params.malId) });
});

animeRouter.get('/:malId/news', validate(malIdParam, 'params'), async (req, res) => {
  res.json({ items: await news.getAnimeNews(req.valid.params.malId) });
});
