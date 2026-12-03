import { Router } from 'express';
import { z } from 'zod';
import { catalogLimiter } from '../middleware/rateLimits.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { validate } from '../middleware/validate.js';
import { catalog } from '../services/catalog/index.js';
import { news } from '../services/news.js';
import { malIdParam, pageQuery } from '../validators/common.js';

const searchQuery = pageQuery.extend({
  q: z
    .string({ error: 'Escribe qué quieres buscar' })
    .trim()
    .min(1, 'Escribe qué quieres buscar')
    .max(100, 'La búsqueda es demasiado larga'),
});

export const animeRouter = Router();
animeRouter.use(requireAuth, catalogLimiter);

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
