import { Link, useSearchParams } from 'react-router'
import { useT } from '../context/LanguageContext.jsx'
import { useApi } from '../hooks/useApi.js'
import AnimeGrid from './AnimeGrid.jsx'
import { EmptyState, ErrorMessage } from './Feedback.jsx'
import { CatalogSkeleton } from './Skeletons.jsx'
import Pagination, { usePageParam } from './Pagination.jsx'

// Para salir de un ?pagina= que ya no tiene contenido, conservando el resto de la URL.
export function FirstPageLink() {
  const [params] = useSearchParams()
  const t = useT()
  const next = new URLSearchParams(params)
  next.delete('pagina')
  return <Link to={{ search: next.toString() }}>{t('pagination.first')}</Link>
}

// Lista paginada de animes del catálogo. La página va en la URL (?pagina=2).
// unavailableText (opcional): aviso propio para un 501 (la función no está disponible con el proveedor actual).
// emptyAction (opcional): contenido extra en el vacío de la primera página (p. ej. «Limpiar filtros»).
export default function CatalogResults({ endpoint, emptyTitle, emptyText, emptyAction, unavailableText }) {
  const [page, goTo] = usePageParam()
  const t = useT()
  const separator = endpoint.includes('?') ? '&' : '?'
  const { data, error, loading, reload } = useApi(`${endpoint}${separator}page=${page}`)

  if (loading) return <CatalogSkeleton text={t('catalog.loading')} />
  if (error?.status === 501 && unavailableText) return <ErrorMessage message={unavailableText} />
  if (error) {
    return (
      <>
        <ErrorMessage message={error.message} onRetry={reload} />
        {/* El backend rechaza con 400 las páginas demasiado altas. */}
        {page > 1 && error.status === 400 && <FirstPageLink />}
      </>
    )
  }
  if (!data.items.length) {
    return page > 1 ? (
      <EmptyState title={t('catalog.emptyPage')}>
        <FirstPageLink />
      </EmptyState>
    ) : (
      <EmptyState title={emptyTitle}>
        {emptyText && <p>{emptyText}</p>}
        {emptyAction}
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
