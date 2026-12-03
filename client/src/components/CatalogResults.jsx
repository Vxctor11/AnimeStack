import { useApi } from '../hooks/useApi.js'
import AnimeGrid from './AnimeGrid.jsx'
import { EmptyState, ErrorMessage, Loader } from './Feedback.jsx'
import Pagination, { usePageParam } from './Pagination.jsx'

// Lista paginada de animes del catálogo. La página va en la URL (?pagina=2).
export default function CatalogResults({ endpoint, emptyTitle, emptyText }) {
  const [page, goTo] = usePageParam()
  const separator = endpoint.includes('?') ? '&' : '?'
  const { data, error, loading, reload } = useApi(`${endpoint}${separator}page=${page}`)

  if (loading) return <Loader text="Cargando animes…" />
  if (error) return <ErrorMessage message={error.message} onRetry={reload} />
  if (!data.items.length) {
    return (
      <EmptyState title={emptyTitle}>
        <p>{emptyText}</p>
      </EmptyState>
    )
  }

  return (
    <>
      <AnimeGrid items={data.items} />
      <Pagination {...data.pagination} page={page} onChange={goTo} />
    </>
  )
}
