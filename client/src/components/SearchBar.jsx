import { useEffect, useId, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { api } from '../api/client.js'
import { useI18n } from '../context/LanguageContext.jsx'
import { useDebouncedQuery } from '../hooks/useDebouncedQuery.js'
import { formatScore, formatType } from '../lib/format.js'
import { parseGenres, searchPath } from '../lib/genres.js'
import { displayTitle } from '../lib/titles.js'
import GenreChips from './GenreChips.jsx'
import OriginalTitle from './OriginalTitle.jsx'

const MIN_CHARS = 3
const DEBOUNCE_MS = 500
const MAX_SUGGESTIONS = 6

// Resultados ya pedidos en esta sesión: escribir lo mismo otra vez no gasta cuota.
// Usa la misma búsqueda que la página de resultados (misma caché en el backend).
const suggestionCache = new Map()

function fetchSuggestions(q, signal) {
  return api(`/anime/search?q=${encodeURIComponent(q)}&page=1`, { signal }).then((data) =>
    data.items.slice(0, MAX_SUGGESTIONS),
  )
}

// genreMode: 'search' (por defecto) o 'filter' (portada: los chips filtran el catálogo en el sitio).
export default function SearchBar({ initialQuery = '', genreMode = 'search' }) {
  const navigate = useNavigate()
  // Los géneros elegidos viven en la URL (/buscar?generos=…) y se conservan al buscar un texto.
  const [params] = useSearchParams()
  const genres = parseGenres(params.get('generos'))
  const { t, lang } = useI18n()
  const id = useId()
  const listId = `${id}-suggestions`
  const wrapperRef = useRef(null)

  const [query, setQuery] = useState(initialQuery)
  const [error, setError] = useState(null)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)

  const trimmed = query.trim()
  const canSuggest = trimmed.length >= MIN_CHARS
  const { current: suggestions } = useDebouncedQuery({
    query: trimmed,
    minChars: MIN_CHARS,
    delayMs: DEBOUNCE_MS,
    fetcher: fetchSuggestions,
    cache: suggestionCache,
    enabled: open,
  })
  const items = suggestions?.status === 'done' ? suggestions.data : []
  // Opciones navegables: sugerencias + "ver todos los resultados"
  const optionCount = items.length > 0 ? items.length + 1 : 0

  // Cerrar al hacer clic fuera.
  useEffect(() => {
    if (!open) return
    const onPointerDown = (e) => {
      if (!wrapperRef.current?.contains(e.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  function goToResults() {
    if (!trimmed && genres.length === 0) {
      setError('search.required') // clave: se traduce al pintar
      return
    }
    setError(null)
    setOpen(false)
    navigate(searchPath(trimmed, genres))
  }

  function goToAnime(anime) {
    setOpen(false)
    setActive(-1)
    navigate(`/anime/${anime.malId}`)
  }

  function handleSubmit(e) {
    e.preventDefault()
    if (open && active >= 0 && active < items.length) goToAnime(items[active])
    else goToResults()
  }

  function handleKeyDown(e) {
    if (e.key === 'Escape') {
      if (open) {
        e.preventDefault()
        setOpen(false)
        setActive(-1)
      }
      return
    }
    if (!optionCount) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setOpen(true)
      setActive((i) => (i + 1) % optionCount)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((i) => (i <= 0 ? optionCount - 1 : i - 1))
    }
  }

  const showPanel = open && canSuggest && suggestions !== null
  const optionId = (i) => `${id}-option-${i}`

  return (
    <form className="search-bar" role="search" onSubmit={handleSubmit} ref={wrapperRef}>
      <div className="search-combobox">
        <label htmlFor={`${id}-input`} className="visually-hidden">
          {t('search.label')}
        </label>
        <input
          id={`${id}-input`}
          type="search"
          role="combobox"
          autoComplete="off"
          placeholder={t('search.placeholder')}
          value={query}
          maxLength={100}
          aria-expanded={Boolean(showPanel && optionCount)}
          aria-controls={showPanel ? listId : undefined}
          aria-autocomplete="list"
          aria-activedescendant={showPanel && active >= 0 ? optionId(active) : undefined}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : `${id}-hint`}
          onChange={(e) => {
            setQuery(e.target.value)
            setActive(-1)
            setOpen(true)
            if (error) setError(null)
          }}
          onFocus={() => canSuggest && setOpen(true)}
          onKeyDown={handleKeyDown}
        />
        <span id={`${id}-hint`} className="visually-hidden">
          {t('search.hint', { count: MIN_CHARS })}
        </span>

        {showPanel && (
          <div className="search-panel">
            {suggestions.status === 'loading' && (
              <p className="search-panel-status" role="status">
                <span className="spinner spinner-small" aria-hidden="true" /> {t('common.searching')}
              </p>
            )}
            {suggestions.status === 'error' && (
              <p className="search-panel-status search-panel-error" role="status">
                {suggestions.message}
              </p>
            )}
            {suggestions.status === 'done' && items.length === 0 && (
              <p className="search-panel-status search-panel-empty" role="status">
                <span>{t('search.noResultsFor', { query: trimmed })}</span>
                <span className="search-panel-tip">{t('search.tip')}</span>
              </p>
            )}
            <ul id={listId} role="listbox" aria-label={t('search.suggestions')} hidden={items.length === 0}>
              {items.map((anime, i) => (
                <li
                  key={anime.malId}
                  id={optionId(i)}
                  role="option"
                  aria-selected={active === i}
                  className={active === i ? 'search-option active' : 'search-option'}
                  onPointerDown={(e) => e.preventDefault()}
                  onClick={() => goToAnime(anime)}
                  onPointerEnter={() => setActive(i)}
                >
                  {anime.imageUrl ? (
                    <img src={anime.imageUrl} alt="" width="40" height="57" loading="lazy" />
                  ) : (
                    <span className="search-option-noimg" aria-hidden="true" />
                  )}
                  <span className="search-option-text">
                    <span className="search-option-title">{displayTitle(anime)}</span>
                    <OriginalTitle anime={anime} />
                    <span className="search-option-meta">
                      {[formatType(anime.type, lang), anime.year, anime.score != null && `★ ${formatScore(anime.score, lang)}`]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </span>
                </li>
              ))}
              {items.length > 0 && (
                <li
                  id={optionId(items.length)}
                  role="option"
                  aria-selected={active === items.length}
                  className={active === items.length ? 'search-option search-option-all active' : 'search-option search-option-all'}
                  onPointerDown={(e) => e.preventDefault()}
                  onClick={goToResults}
                  onPointerEnter={() => setActive(items.length)}
                >
                  {t('search.seeAll', { query: trimmed })}
                </li>
              )}
            </ul>
          </div>
        )}
      </div>
      <button type="submit" className="btn btn-primary">
        {t('search.submit')}
      </button>
      <GenreChips mode={genreMode} />
      {error && (
        <p id={`${id}-error`} className="field-error search-error">
          {t(error)}
        </p>
      )}
    </form>
  )
}
