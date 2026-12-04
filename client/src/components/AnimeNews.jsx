import { useT } from '../context/LanguageContext.jsx'
import { useApi } from '../hooks/useApi.js'
import { EmptyState, ErrorMessage } from './Feedback.jsx'
import NewsList, { NewsSkeleton } from './NewsList.jsx'

// Noticias relacionadas en la ficha de un anime.
export default function AnimeNews({ malId }) {
  const t = useT()
  const { data, error, loading, reload } = useApi(`/anime/${malId}/news`)

  return (
    <section aria-labelledby="anime-news-title">
      <h2 id="anime-news-title">{t('news.related')}</h2>
      {loading && <NewsSkeleton count={2} />}
      {error && <ErrorMessage message={error.message} onRetry={reload} />}
      {data && data.items.length === 0 && <EmptyState title={t('news.noneForAnime')} />}
      {data && data.items.length > 0 && <NewsList items={data.items} />}
    </section>
  )
}
