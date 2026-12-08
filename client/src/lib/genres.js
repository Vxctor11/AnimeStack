// Géneros permitidos en el filtro de búsqueda (C-16). Misma lista que el backend, en inglés
// y sin «Hentai»: es el GenreCollection de AniList.
export const GENRES = [
  'Action',
  'Adventure',
  'Comedy',
  'Drama',
  'Ecchi',
  'Fantasy',
  'Horror',
  'Mahou Shoujo',
  'Mecha',
  'Music',
  'Mystery',
  'Psychological',
  'Romance',
  'Sci-Fi',
  'Slice of Life',
  'Sports',
  'Supernatural',
  'Thriller',
]

export const MAX_GENRES = 3

// "action,Drama" → ['Action', 'Drama']: nombres exactos, sin repetir ni desconocidos, máximo 3.
export function parseGenres(value) {
  const found = []
  for (const part of (value ?? '').split(',')) {
    const genre = GENRES.find((g) => g.toLowerCase() === part.trim().toLowerCase())
    if (genre && !found.includes(genre)) found.push(genre)
  }
  return found.slice(0, MAX_GENRES)
}

// Parte de la URL de /buscar: cada parámetro solo si tiene valor. Las comas van tal cual.
export function searchPath(query, genres) {
  const parts = []
  if (query) parts.push(`q=${encodeURIComponent(query)}`)
  if (genres.length) parts.push(`generos=${genres.map(encodeURIComponent).join(',')}`)
  return `/buscar${parts.length ? `?${parts.join('&')}` : ''}`
}
