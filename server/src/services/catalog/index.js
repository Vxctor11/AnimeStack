// Elige el proveedor del catálogo según CATALOG_PROVIDER ("jikan" o "rapidapi").
// Toda la app usa esta única instancia: una sola cola y una sola caché.
import { config } from '../../config.js';
import { createJikanProvider } from './jikan.js';
import { createRapidApiProvider } from './rapidapi.js';

export function createCatalog({ provider, rapidapi } = config.catalog) {
  if (provider === 'rapidapi') return createRapidApiProvider(rapidapi);
  return createJikanProvider();
}

export const catalog = createCatalog();
