import { Router } from 'express';
import { z } from 'zod';
import { optionalAuth } from '../middleware/optionalAuth.js';
import { openCatalogLimiter } from '../middleware/rateLimits.js';
import { validate } from '../middleware/validate.js';
import { catalog } from '../services/catalog/index.js';
import { news } from '../services/news.js';
import { malIdParam, pageQuery } from '../validators/common.js';

const searchQuery = pageQuery.extend({
  q: z
    .string({ error: 'validation.search.required' })
    .trim()
    .min(1, 'validation.search.required')
    .max(100, 'validation.search.long'),
});

export const animeRouter = Router();
// Todo el catálogo está abierto a visitantes (C-10, C-11): las respuestas no dependen del usuario.
animeRouter.use(optionalAuth, openCatalogLimiter);

// Buscar también está abierto (C-11): con la cuota de AniList ya no hace falta cuenta. Va antes que /:malId.
animeRouter.get('/search', validate(searchQuery, 'query'), async (req, res) => {
  const { q, page } = req.valid.query;
  res.json(await catalog.search(q, page));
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
