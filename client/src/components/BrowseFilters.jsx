import { useId } from 'react'
import { useSearchParams } from 'react-router'
import { useT } from '../context/LanguageContext.jsx'
import { DEFAULT_SORT, FORMATS, SORTS, STATUSES, hasBrowseFilters, parseBrowse, searchString, withFilters, yearOptions } from '../lib/browse.js'

const FORMAT_LABELS = { tv: null, movie: 'type.movie', ova: null, ona: null, special: 'type.special' }
const FORMAT_TEXT = { tv: 'TV', ova: 'OVA', ona: 'ONA' }
const STATUS_LABELS = { airing: 'airing.current', finished: 'airing.finished', upcoming: 'airing.upcoming' }

// Barra de filtros del Catálogo: Orden, Tipo, Estado y Año (desplegables) y «Limpiar filtros».
// No guarda estado: cada cambio reescribe la URL y vuelve a la página 1.
export default function BrowseFilters() {
  const t = useT()
  const id = useId()
  const [params, setParams] = useSearchParams()
  const filters = parseBrowse(params)
  const active = hasBrowseFilters(filters)

  const change = (changes) => setParams(searchString(withFilters(params, changes)))
  const formatLabel = (f) => (FORMAT_LABELS[f] ? t(FORMAT_LABELS[f]) : FORMAT_TEXT[f])

  const fields = [
    { name: 'orden', label: t('filters.sort'), value: filters.sort, options: SORTS.map((s) => [s, t(`filters.sort.${s}`)]), all: false },
    { name: 'tipo', label: t('filters.type'), value: filters.format ?? '', options: FORMATS.map((f) => [f, formatLabel(f)]) },
    { name: 'estado', label: t('filters.status'), value: filters.status ?? '', options: STATUSES.map((s) => [s, t(STATUS_LABELS[s])]) },
    { name: 'anio', label: t('filters.year'), value: filters.year ? String(filters.year) : '', options: yearOptions().map((y) => [String(y), String(y)]) },
  ]

  return (
    <form className="browse-filters" role="group" aria-label={t('filters.label')} onSubmit={(e) => e.preventDefault()}>
      {fields.map((f) => (
        <div className="browse-field" key={f.name}>
          <label htmlFor={`${id}-${f.name}`}>{f.label}</label>
          <select id={`${id}-${f.name}`} name={f.name} value={f.value} onChange={(e) => change({ [f.name]: e.target.value })}>
            {f.all !== false && <option value="">{t('filters.all')}</option>}
            {f.options.map(([value, text]) => (
              <option key={value} value={value}>
                {text}
              </option>
            ))}
          </select>
        </div>
      ))}
      {active && (
        <button type="button" className="btn btn-secondary browse-clear" onClick={() => change({ orden: DEFAULT_SORT, tipo: null, estado: null, anio: null, generos: [] })}>
          {t('filters.clear')}
        </button>
      )}
    </form>
  )
}
