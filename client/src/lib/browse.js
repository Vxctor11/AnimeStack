import { parseGenres } from './genres.js'

// Catálogo de la portada (C-18): por popularidad y filtrable solo por géneros.
// La URL es la fuente de verdad: /?generos=Action,Drama&pagina=2 (sin valores por defecto).
// Los parámetros de las primeras versiones (orden, tipo, estado, anio) se ignoran y se limpian al navegar.
const LEGACY_PARAMS = ['orden', 'tipo', 'estado', 'anio']

// Lee los filtros de la URL; lo que no vale se ignora (nunca llega un 400 a la API).
export const parseBrowse = (params) => ({ genres: parseGenres(params.get('generos')) })

export const hasBrowseFilters = (f) => f.genres.length > 0

// Mapeo a la API: generos→genres. Sin filtros, /anime/browse a secas (popularidad).
export function browseEndpoint(f) {
  return f.genres.length ? `/anime/browse?genres=${f.genres.map(encodeURIComponent).join(',')}` : '/anime/browse'
}

// Copia de los parámetros de la URL con los cambios aplicados (nombres de la URL: generos, vista):
// un valor vacío se quita, los parámetros viejos se limpian y la página vuelve a la 1.
export function withFilters(params, changes) {
  const next = new URLSearchParams(params)
  for (const key of LEGACY_PARAMS) next.delete(key)
  for (const [key, value] of Object.entries(changes)) {
    if (value == null || value === '' || (Array.isArray(value) && value.length === 0)) next.delete(key)
    else next.set(key, Array.isArray(value) ? value.join(',') : String(value))
  }
  next.delete('pagina')
  return next
}

// Texto de la query con las comas de los géneros tal cual (generos=Action,Drama), como en /buscar.
export const searchString = (params) => params.toString().replaceAll('%2C', ',')
