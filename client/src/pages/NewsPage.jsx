import { FirstPageLink } from '../components/CatalogResults.jsx'
import { EmptyState, ErrorMessage } from '../components/Feedback.jsx'
import NewsList, { NewsCard, NewsSkeleton } from '../components/NewsList.jsx'
import Pagination, { usePageParam } from '../components/Pagination.jsx'
import { useT } from '../context/LanguageContext.jsx'
import { useApi } from '../hooks/useApi.js'

export default function NewsPage() {
  const t = useT()
  const [page, goTo] = usePageParam()
  const { data, error, loading, reload } = useApi(`/news?page=${page}`)

  // En la primera página, la noticia más reciente va destacada.
  const [featured, ...rest] = data?.items ?? []
  const showFeatured = page === 1 && featured
  // La fuente real del feed (MyAnimeList o ANN, según de dónde salgan hoy); neutro mientras carga o si falla.
  const kicker = featured?.source || t('news.kicker')

  return (
    <section className="page">
      <header className="news-hero">
        <p className="news-hero-kicker">{kicker}</p>
        <h1>{t('news.title')}</h1>
        <p>{t('news.intro')}</p>
      </header>

      {loading && <NewsSkeleton />}
      {error && <ErrorMessage message={error.message} onRetry={reload} />}
      {error?.status === 400 && page > 1 && <FirstPageLink />}
      {data && data.items.length === 0 && (
        <EmptyState title={t(page > 1 ? 'news.emptyPage' : 'news.empty')}>{page > 1 && <FirstPageLink />}</EmptyState>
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
