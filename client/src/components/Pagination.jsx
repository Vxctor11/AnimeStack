import { useSearchParams } from 'react-router'

// Página actual desde la URL (?pagina=2).
// oxlint-disable-next-line react/only-export-components
export function usePageParam() {
  const [params, setParams] = useSearchParams()
  const page = Math.max(1, Number.parseInt(params.get('pagina'), 10) || 1)

  function goTo(nextPage) {
    const next = new URLSearchParams(params)
    if (nextPage === 1) next.delete('pagina')
    else next.set('pagina', String(nextPage))
    setParams(next)
    window.scrollTo({ top: 0 })
  }

  return [page, goTo]
}

export default function Pagination({ page, lastPage, hasNextPage, onChange }) {
  if (page <= 1 && !hasNextPage) return null
  return (
    <nav className="pagination" aria-label="Paginación">
      <button type="button" className="btn btn-secondary" onClick={() => onChange(page - 1)} disabled={page <= 1}>
        ← Anterior
      </button>
      <span>{lastPage ? `Página ${page} de ${Math.max(lastPage, page)}` : `Página ${page}`}</span>
      <button type="button" className="btn btn-secondary" onClick={() => onChange(page + 1)} disabled={!hasNextPage}>
        Siguiente →
      </button>
    </nav>
  )
}
