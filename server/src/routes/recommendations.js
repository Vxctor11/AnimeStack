// GET /api/me/recommendations: «Te puede gustar» (C-15). Solo req.user.id.
import { Router } from 'express';
import { HttpError } from '../errors.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { catalog } from '../services/catalog/index.js';
import { getRecommendations } from '../services/recommendations.js';
import { listEntries } from './list.js';

export const recommendationsRouter = Router();
recommendationsRouter.use(requireAuth);

recommendationsRouter.get('/', async (req, res) => {
  // Jikan y RapidAPI no lo implementan: el front oculta la sección.
  if (typeof catalog.recommendations !== 'function') throw new HttpError(501, 'recommendations.unavailable');
  const entries = await listEntries(req.user.id);
  res.json(await getRecommendations(req.user.id, entries, catalog));
});
