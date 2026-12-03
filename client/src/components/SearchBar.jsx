import { useEffect, useId, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { api } from '../api/client.js'
import { formatScore, formatType } from '../lib/format.js'

const MIN_CHARS = 3
const DEBOUNCE_MS = 500
const MAX_SUGGESTIONS = 6
export const SEARCH_TIP = 'Prueba separando las palabras (p. ej. «solo leveling») o con el título en japonés.'

// Resultados ya pedidos en esta sesión: escribir lo mismo otra vez no gasta cuota.
// Usa la misma búsqueda que la página de resultados (misma caché en el backend).
const suggestionCache = new Map()

function suggestionPath(q) {
  return `/anime/search?q=${encodeURIComponent(q)}&page=1`
}

export default function SearchBar({ initialQuery = '' }) {
  const navigate = useNavigate()
  const id = useId()
  const listId = `${id}-suggestions`
  const wrapperRef = useRef(null)

  const [query, setQuery] = useState(initialQuery)
  const [error, setError] = useState(null)
  const [open, setOpen] = useState(false)
  // { q, status: 'loading' | 'done' | 'error', items, message }
  const [suggestions, setSuggestions] = useState(null)
  const [active, setActive] = useState(-1)

  const trimmed = query.trim()
  const canSuggest = trimmed.length >= MIN_CHARS
  const items = suggestions?.q === trimmed && suggestions.status === 'done' ? suggestions.items : []
  // Opciones navegables: sugerencias + "ver todos los resultados"
  const optionCount = items.length > 0 ? items.length + 1 : 0

  // Pide sugerencias cuando el usuario deja de escribir.
  useEffect(() => {
    if (!open || !canSuggest) return
    if (suggestionCache.has(trimmed)) {
      const timer = setTimeout(() => setSuggestions({ q: trimmed, status: 'done', items: suggestionCache.get(trimmed) }), 0)
      return () => clearTimeout(timer)
    }
    const controller = new AbortController()
    const timer = setTimeout(() => {
      setSuggestions({ q: trimmed, status: 'loading', items: [] })
      api(suggestionPath(trimmed), { signal: controller.signal })
        .then((data) => {
          const found = data.items.slice(0, MAX_SUGGESTIONS)
          suggestionCache.set(trimmed, found)
          setSuggestions({ q: trimmed, status: 'done', items: found })
        })
        .catch((err) => {
          if (err.name !== 'AbortError') setSuggestions({ q: trimmed, status: 'error', items: [], message: err.message })
        })
    }, DEBOUNCE_MS)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [trimmed, open, canSuggest])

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
    if (!trimmed) {
      setError('Escribe el nombre de un anime')
      return
    }
    setError(null)
    setOpen(false)
    navigate(`/buscar?q=${encodeURIComponent(trimmed)}`)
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

  const showPanel = open && canSuggest && suggestions?.q === trimmed
  const optionId = (i) => `${id}-option-${i}`

  return (
    <form className="search-bar" role="search" onSubmit={handleSubmit} ref={wrapperRef}>
      <div className="search-combobox">
        <label htmlFor={`${id}-input`} className="visually-hidden">
          Buscar anime
        </label>
        <input
          id={`${id}-input`}
          type="search"
          role="combobox"
          autoComplete="off"
          placeholder="Buscar anime…"
          value={query}
          maxLength={100}
          aria-expanded={Boolean(showPanel && optionCount)}
          aria-controls={listId}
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
          Escribe al menos {MIN_CHARS} letras para ver sugerencias. Usa las flechas para elegir.
        </span>

        {showPanel && (
          <div className="search-panel">
            {suggestions.status === 'loading' && (
              <p className="search-panel-status" role="status">
                <span className="spinner spinner-small" aria-hidden="true" /> Buscando…
              </p>
            )}
            {suggestions.status === 'error' && (
              <p className="search-panel-status search-panel-error" role="status">
                {suggestions.message}
              </p>
            )}
            {suggestions.status === 'done' && items.length === 0 && (
              <p className="search-panel-status search-panel-empty" role="status">
                <span>Sin resultados para «{trimmed}».</span>
                <span className="search-panel-tip">{SEARCH_TIP}</span>
              </p>
            )}
            <ul id={listId} role="listbox" aria-label="Sugerencias" hidden={items.length === 0}>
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
                    <span className="search-option-title">{anime.title}</span>
                    <span className="search-option-meta">
                      {[formatType(anime.type), anime.year, anime.score != null && `★ ${formatScore(anime.score)}`]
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
                  Ver todos los resultados de «{trimmed}» →
                </li>
              )}
            </ul>
          </div>
        )}
      </div>
      <button type="submit" className="btn btn-primary">
        Buscar
      </button>
      {error && (
        <p id={`${id}-error`} className="field-error search-error">
          {error}
        </p>
      )}
    </form>
  )
}
