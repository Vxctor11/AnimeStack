// Traducción de los valores que llegan en inglés desde MyAnimeList.
const TYPES = { Movie: 'Película', Special: 'Especial', Music: 'Música' }
const AIRING = { 'Finished Airing': 'Finalizado', 'Currently Airing': 'En emisión', 'Not yet aired': 'Próximamente' }
const SEASONS = { winter: 'Invierno', spring: 'Primavera', summer: 'Verano', fall: 'Otoño' }

export const formatType = (type) => (type ? (TYPES[type] ?? type) : null)
export const formatAiring = (status) => (status ? (AIRING[status] ?? status) : null)
export const formatSeason = (season, year) => [SEASONS[season], year].filter(Boolean).join(' ') || null
export const formatEpisodes = (n) => (n == null ? '? eps' : n === 1 ? '1 ep' : `${n} eps`)
// Un formateador de Intl por idioma (crearlos es caro).
function perLanguage(Formatter, options) {
  const cache = {}
  return (lang) => (cache[lang] ??= new Formatter(lang, options))
}

const scoreFormatter = perLanguage(Intl.NumberFormat, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const formatScore = (score, lang) => (score == null ? null : scoreFormatter(lang).format(score))

export function formatDuration(minutes) {
  if (!minutes) return null
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return h ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min por episodio`
}

const dateFormatter = perLanguage(Intl.DateTimeFormat, { day: 'numeric', month: 'long', year: 'numeric' })
export const formatDate = (iso, lang) => dateFormatter(lang).format(new Date(iso))
