import { Link } from 'react-router'
import { useApi } from '../hooks/useApi.js'
import { EmptyState, ErrorMessage } from './Feedback.jsx'
import { NewsCard } from './NewsList.jsx'

const HOW_MANY = 5

// Columna de últimas noticias de la pantalla principal.
export default function LatestNews() {
  const { data, error, loading, reload } = useApi('/news?page=1')
  const items = data?.items.slice(0, HOW_MANY) ?? []

  return (
    <aside className="latest-news" aria-labelledby="latest-news-title">
      <div className="latest-news-header">
        <h2 id="latest-news-title">Últimas noticias</h2>
        <Link to="/noticias" className="latest-news-all">
          Ver todas →
        </Link>
      </div>

      {loading && (
        <div role="status" aria-live="polite">
          <span className="visually-hidden">Cargando noticias…</span>
          <ul className="latest-news-list" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <li key={i} className="news-card news-card-compact news-skeleton">
                <span className="skeleton-line skeleton-badge" />
                <span className="skeleton-line" />
                <span className="skeleton-line skeleton-short" />
              </li>
            ))}
          </ul>
        </div>
      )}
      {error && <ErrorMessage message={error.message} onRetry={reload} />}
      {data && items.length === 0 && <EmptyState title="No hay noticias por ahora" />}
      {items.length > 0 && (
        <ul className="latest-news-list">
          {items.map((item) => (
            <li key={item.id}>
              <NewsCard item={item} compact />
            </li>
          ))}
        </ul>
      )}
    </aside>
  )
}
