import { parseGenres } from './genres.js'

// Filtros del catálogo de la portada (C-18). La URL es la fuente de verdad:
// /?orden=score&tipo=tv&estado=airing&anio=2020&generos=Action,Drama&pagina=2
// Los valores por defecto no se escriben. Los valores van igual que en la API (/anime/browse).
export const SORTS = ['popularity', 'score', 'recent', 'title']
export const DEFAULT_SORT = 'popularity'
export const FORMATS = ['tv', 'movie', 'ova', 'ona', 'special']
export const STATUSES = ['airing', 'finished', 'upcoming']
export const MIN_YEAR = 1960

// Año actual + 1 … 1960, del más nuevo al más viejo.
export function yearOptions(now = new Date()) {
  const years = []
  for (let y = now.getFullYear() + 1; y >= MIN_YEAR; y--) years.push(y)
  return years
}

export const FILTER_PARAMS = ['orden', 'tipo', 'estado', 'anio', 'generos']

const pick = (list, value) => (list.includes(value) ? value : null)

// Lee los filtros de la URL; lo que no vale se ignora (nunca llega un 400 a la API).
export function parseBrowse(params, now = new Date()) {
  const year = Number.parseInt(params.get('anio'), 10)
  return {
    sort: pick(SORTS, params.get('orden')) ?? DEFAULT_SORT,
    format: pick(FORMATS, params.get('tipo')),
    status: pick(STATUSES, params.get('estado')),
    year: Number.isInteger(year) && year >= MIN_YEAR && year <= now.getFullYear() + 1 ? year : null,
    genres: parseGenres(params.get('generos')),
  }
}

export const hasBrowseFilters = (f) => f.sort !== DEFAULT_SORT || Boolean(f.format || f.status || f.year) || f.genres.length > 0

// Mapeo a la API: orden→sort, tipo→format, estado→status, anio→year, generos→genres.
export function browseEndpoint(f) {
  const parts = []
  if (f.sort !== DEFAULT_SORT) parts.push(`sort=${f.sort}`)
  if (f.format) parts.push(`format=${f.format}`)
  if (f.status) parts.push(`status=${f.status}`)
  if (f.year) parts.push(`year=${f.year}`)
  if (f.genres.length) parts.push(`genres=${f.genres.map(encodeURIComponent).join(',')}`)
  return `/anime/browse${parts.length ? `?${parts.join('&')}` : ''}`
}

// Copia de los parámetros de la URL con los cambios aplicados: un valor vacío o por defecto se quita,
// y la página vuelve a la 1. `changes` usa los nombres de la URL (orden, tipo, estado, anio, generos, vista).
export function withFilters(params, changes) {
  const next = new URLSearchParams(params)
  for (const [key, value] of Object.entries(changes)) {
    const isDefault = value == null || value === '' || (key === 'orden' && value === DEFAULT_SORT) || (key === 'generos' && value.length === 0)
    if (isDefault) next.delete(key)
    else next.set(key, Array.isArray(value) ? value.join(',') : String(value))
  }
  next.delete('pagina')
  return next
}

// Texto de la query con las comas de los géneros tal cual (generos=Action,Drama), como en /buscar.
export const searchString = (params) => params.toString().replaceAll('%2C', ',')
