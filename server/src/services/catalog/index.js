// Elige el proveedor del catálogo según CATALOG_PROVIDER ("jikan", "rapidapi", "anilist" o "fixture").
// Toda la app usa esta única instancia: una sola cola y una sola caché.
import { config } from '../../config.js';
import { createAniListProvider } from './anilist.js';
import { createFixtureProvider } from './fixture.js';
import { createJikanProvider } from './jikan.js';
import { createRapidApiProvider } from './rapidapi.js';

export function createCatalog({ provider, rapidapi } = config.catalog) {
  if (provider === 'fixture') return createFixtureProvider();
  if (provider === 'anilist') return createAniListProvider();
  if (provider === 'rapidapi') return createRapidApiProvider(rapidapi);
  return createJikanProvider();
}

export const catalog = createCatalog();
