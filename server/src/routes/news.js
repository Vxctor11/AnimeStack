import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth.js';
import { validate } from '../middleware/validate.js';
import { news } from '../services/news.js';
import { pageQuery } from '../validators/common.js';

const PAGE_SIZE = 20;

export const newsRouter = Router();
newsRouter.use(requireAuth);

// Feed general de ANN, paginado aquí (el RSS trae ~100+ noticias de golpe).
newsRouter.get('/', validate(pageQuery, 'query'), async (req, res) => {
  const { page } = req.valid.query;
  const all = await news.getFeed();
  const lastPage = Math.max(1, Math.ceil(all.length / PAGE_SIZE));
  res.json({
    items: all.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    pagination: { page, lastPage, hasNextPage: page < lastPage },
  });
});
