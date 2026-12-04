// Texto, fechas y números en el idioma activo. Los valores llegan en inglés desde MyAnimeList.
import { translate } from '../i18n/translate.js'

const TYPES = { Movie: 'type.movie', Special: 'type.special', Music: 'type.music' }
const AIRING = { 'Finished Airing': 'airing.finished', 'Currently Airing': 'airing.current', 'Not yet aired': 'airing.upcoming' }
const SEASONS = { winter: 'season.winter', spring: 'season.spring', summer: 'season.summer', fall: 'season.fall' }

// El valor sin traducción propia (p. ej. "TV", "OVA") se muestra tal cual.
const fromTable = (table, value, lang) => (table[value] ? translate(lang, table[value]) : value)

export const formatType = (type, lang) => (type ? fromTable(TYPES, type, lang) : null)
export const formatAiring = (status, lang) => (status ? fromTable(AIRING, status, lang) : null)
export const formatSeason = (season, year, lang) =>
  [SEASONS[season] && translate(lang, SEASONS[season]), year].filter(Boolean).join(' ') || null

export function formatEpisodes(n, lang) {
  if (n == null) return translate(lang, 'episodes.unknown')
  return n === 1 ? translate(lang, 'episodes.one') : translate(lang, 'episodes.other', { count: n })
}

// Un formateador de Intl por idioma (crearlos es caro).
function perLanguage(Formatter, options) {
  const cache = {}
  return (lang) => (cache[lang] ??= new Formatter(lang, options))
}

const scoreFormatter = perLanguage(Intl.NumberFormat, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const formatScore = (score, lang) => (score == null ? null : scoreFormatter(lang).format(score))

export function formatDuration(minutes, lang) {
  if (!minutes) return null
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (!hours) return translate(lang, 'duration.perEpisode', { minutes: rest })
  return rest ? translate(lang, 'duration.hoursMinutes', { hours, minutes: rest }) : translate(lang, 'duration.hours', { hours })
}

const dateFormatter = perLanguage(Intl.DateTimeFormat, { day: 'numeric', month: 'long', year: 'numeric' })
export const formatDate = (iso, lang) => dateFormatter(lang).format(new Date(iso))
