// Estilo de las noticias: color y nombre en español por categoría de ANN.
import { translate } from '../i18n/translate.js'

const CATEGORIES = {
  Anime: { label: 'Anime', color: '#4f46e5' },
  Manga: { label: 'Manga', color: '#e11d48' },
  Games: { label: 'Videojuegos', color: '#059669' },
  'Live-Action': { label: 'Live action', color: '#d97706' },
  Korean: { label: 'Corea', color: '#0891b2' },
  People: { label: 'Personas', color: '#7c3aed' },
  Novels: { label: 'Novelas', color: '#0d9488' },
  Merch: { label: 'Merch', color: '#c026d3' },
  AI: { label: 'IA', color: '#475569' },
  Music: { label: 'Música', color: '#db2777' },
  Events: { label: 'Eventos', color: '#ea580c' },
  Animation: { label: 'Animación', color: '#2563eb' },
}
const DEFAULT_COLOR = '#64748b'

export function categoryStyle(category) {
  if (!category) return { label: null, color: CATEGORIES.Anime.color }
  return CATEGORIES[category] ?? { label: category, color: DEFAULT_COLOR }
}

const KINDS = { review: 'Reseña', interest: 'Curiosidades', column: 'Columna' }
export const kindLabel = (kind) => KINDS[kind] ?? null

const formatters = {}
function formattersFor(lang) {
  return (formatters[lang] ??= {
    relative: new Intl.RelativeTimeFormat(lang, { numeric: 'auto' }),
    shortDate: new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short' }),
  })
}

// "hace 5 minutos", "hace 3 horas", "ayer", "hace 4 días" o la fecha si es más antigua.
export function formatRelative(iso, lang, now = Date.now()) {
  const { relative, shortDate } = formattersFor(lang)
  const seconds = Math.round((new Date(iso).getTime() - now) / 1000)
  const abs = Math.abs(seconds)
  if (abs < 60) return translate(lang, 'time.justNow')
  if (abs < 3600) return relative.format(Math.round(seconds / 60), 'minute')
  if (abs < 86400) return relative.format(Math.round(seconds / 3600), 'hour')
  if (abs < 7 * 86400) return relative.format(Math.round(seconds / 86400), 'day')
  return shortDate.format(new Date(iso))
}
