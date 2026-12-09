// Estilo de las noticias: color y nombre traducido por categoría (las categorías vienen de Anime News Network; las noticias de MyAnimeList no traen).
import { translate } from '../i18n/translate.js'

const CATEGORY_COLORS = {
  Anime: '#4f46e5',
  Manga: '#e11d48',
  Games: '#059669',
  'Live-Action': '#d97706',
  Korean: '#0891b2',
  People: '#7c3aed',
  Novels: '#0d9488',
  Merch: '#c026d3',
  AI: '#475569',
  Music: '#db2777',
  Events: '#ea580c',
  Animation: '#2563eb',
}
const DEFAULT_COLOR = '#64748b'

export function categoryStyle(category, lang) {
  if (!category) return { label: null, color: CATEGORY_COLORS.Anime }
  const color = CATEGORY_COLORS[category]
  if (!color) return { label: category, color: DEFAULT_COLOR }
  return { label: translate(lang, `news.category.${category}`), color }
}

const KINDS = ['review', 'interest', 'column']
export const kindLabel = (kind, lang) => (KINDS.includes(kind) ? translate(lang, `news.kind.${kind}`) : null)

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
