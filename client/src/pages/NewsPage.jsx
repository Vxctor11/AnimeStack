import { FirstPageLink } from '../components/CatalogResults.jsx'
import { EmptyState, ErrorMessage } from '../components/Feedback.jsx'
import NewsList, { NewsCard, NewsSkeleton } from '../components/NewsList.jsx'
import Pagination, { usePageParam } from '../components/Pagination.jsx'
import { useApi } from '../hooks/useApi.js'

export default function NewsPage() {
  const [page, goTo] = usePageParam()
  const { data, error, loading, reload } = useApi(`/news?page=${page}`)

  // En la primera página, la noticia más reciente va destacada.
  const [featured, ...rest] = data?.items ?? []
  const showFeatured = page === 1 && featured

  return (
    <section className="page">
      <header className="news-hero">
        <p className="news-hero-kicker">Anime News Network</p>
        <h1>Noticias</h1>
        <p>Estrenos, anuncios, reseñas y todo lo que pasa en el mundo del anime. Se actualiza cada 30 minutos.</p>
      </header>

      {loading && <NewsSkeleton />}
      {error && <ErrorMessage message={error.message} onRetry={reload} />}
      {error?.status === 400 && page > 1 && <FirstPageLink />}
      {data && data.items.length === 0 && (
        <EmptyState title={page > 1 ? 'No hay noticias en esta página' : 'No hay noticias por ahora'}>
          {page > 1 && <FirstPageLink />}
        </EmptyState>
      )}
      {data && data.items.length > 0 && (
        <>
          {showFeatured && <NewsCard item={featured} featured />}
          <NewsList items={showFeatured ? rest : data.items} />
          <Pagination {...data.pagination} page={page} onChange={goTo} />
        </>
      )}
    </section>
  )
}
