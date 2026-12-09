import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useT } from '../context/LanguageContext.jsx'
import { searchString, withFilters } from '../lib/browse.js'
import { GENRES, MAX_GENRES, parseGenres, searchPath } from '../lib/genres.js'

// Fila deslizable de chips de género (C-16, ajuste de la ronda 16). El estado vive en la URL:
// cada toque cambia el género (lógica Y, máximo 3).
// mode 'search' (por defecto): navega a /buscar?q=…&generos=…
// mode 'filter' (portada, C-18): pone `generos` en la URL de «/» y lleva a la pestaña Catálogo.
export default function GenreChips({ mode = 'search' }) {
  const t = useT()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const q = (params.get('q') ?? '').trim()
  const selected = parseGenres(params.get('generos'))
  const full = selected.length >= MAX_GENRES

  const rowRef = useRef(null)
  const scrollerRef = useRef(null)
  const [more, setMore] = useState({ start: false, end: false })

  // Qué bordes tienen más contenido (degradados y flechas).
  useEffect(() => {
    const scroller = scrollerRef.current
    const update = () => {
      const start = scroller.scrollLeft > 4
      const end = scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - 4
      setMore((m) => (m.start === start && m.end === end ? m : { start, end }))
    }
    update()
    scroller.addEventListener('scroll', update, { passive: true })
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(update) : null
    observer?.observe(scroller)
    return () => {
      scroller.removeEventListener('scroll', update)
      observer?.disconnect()
    }
  }, [])

  // Al montar, el chip elegido se pone a la vista sin mover la página.
  useEffect(() => {
    const chip = scrollerRef.current.querySelector('[aria-pressed="true"]:not(.genre-chip-all)')
    chip?.scrollIntoView?.({ inline: 'nearest', block: 'nearest' })
    // Solo al montar: después, el que se toca ya está a la vista.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function go(next) {
    if (mode === 'filter') {
      // Sin géneros elegidos, «Todos» ya está activo: no hay nada que cambiar.
      if (next.length === 0 && selected.length === 0) return
      const search = searchString(withFilters(params, { generos: next, vista: null }))
      navigate(`/${search ? `?${search}` : ''}`)
    } else navigate(searchPath(q, next))
  }

  function toggle(genre) {
    go(selected.includes(genre) ? selected.filter((g) => g !== genre) : [...selected, genre])
  }

  function scrollBy(direction) {
    const scroller = scrollerRef.current
    scroller.scrollBy({ left: direction * scroller.clientWidth * 0.75, behavior: 'smooth' })
  }

  const rowProps = {
    ...(more.start && { 'data-more-start': '' }),
    ...(more.end && { 'data-more-end': '' }),
  }

  return (
    <div className="genre-row" ref={rowRef} {...rowProps}>
      <button type="button" className="genre-arrow genre-arrow-start" aria-hidden="true" tabIndex={-1} onClick={() => scrollBy(-1)}>
        ‹
      </button>
      <div className="genre-scroller" role="group" aria-label={t('search.genres')} ref={scrollerRef}>
        <button type="button" className="genre-chip genre-chip-all" aria-pressed={selected.length === 0} onClick={() => go([])}>
          {t('search.genresAll')}
        </button>
        {GENRES.map((genre) => {
          const on = selected.includes(genre)
          return (
            <button
              key={genre}
              type="button"
              className="genre-chip"
              aria-pressed={on}
              disabled={!on && full}
              onClick={() => toggle(genre)}
            >
              {genre}
            </button>
          )
        })}
      </div>
      <button type="button" className="genre-arrow genre-arrow-end" aria-hidden="true" tabIndex={-1} onClick={() => scrollBy(1)}>
        ›
      </button>
      <p className="genre-limit" role="status">
        {full ? t('search.genresMax', { count: MAX_GENRES }) : ''}
      </p>
    </div>
  )
}
