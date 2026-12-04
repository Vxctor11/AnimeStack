import { useSearchParams } from 'react-router'
import { useT } from '../context/LanguageContext.jsx'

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
  const t = useT()
  if (page <= 1 && !hasNextPage) return null
  return (
    <nav className="pagination" aria-label={t('pagination.label')}>
      <button type="button" className="btn btn-secondary" onClick={() => onChange(page - 1)} disabled={page <= 1}>
        {t('pagination.previous')}
      </button>
      <span>{lastPage ? t('pagination.pageOf', { page, last: Math.max(lastPage, page) }) : t('pagination.page', { page })}</span>
      <button type="button" className="btn btn-secondary" onClick={() => onChange(page + 1)} disabled={!hasNextPage}>
        {t('pagination.next')}
      </button>
    </nav>
  )
}
