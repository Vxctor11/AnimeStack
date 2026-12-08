import { Link } from 'react-router'
import { useT } from '../context/LanguageContext.jsx'
import { useApi } from '../hooks/useApi.js'
import { displayTitle } from '../lib/titles.js'
import AnimeCard from './AnimeCard.jsx'
import { EmptyState, ErrorMessage } from './Feedback.jsx'

function RecommendationsSkeleton({ text }) {
  return (
    <div role="status" aria-live="polite">
      <span className="visually-hidden">{text}</span>
      <ul className="reco-row" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <li key={i}>
            <div className="anime-card">
              <div className="anime-card-cover skeleton-box" />
              <span className="skeleton-line skeleton-card-title" />
              <span className="skeleton-line skeleton-short skeleton-card-meta" />
              <span className="skeleton-line skeleton-badge" />
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

// «Porque te gustó X» (o «X y Y» si son dos).
function Because({ because }) {
  const t = useT()
  const [a, b] = because ?? []
  if (!a) return null
  const text = b
    ? t('recommendations.becauseTwo', { a: displayTitle(a), b: displayTitle(b) })
    : t('recommendations.because', { title: displayTitle(a) })
  return <p className="reco-because">{text}</p>
}

// «Te puede gustar» (C-15). Solo se monta con sesión; con 501 (proveedor sin recomendaciones) no pinta nada.
export default function Recommendations() {
  const t = useT()
  const { data, error, loading, reload } = useApi('/me/recommendations')

  if (error?.status === 501) return null

  let body
  if (loading) body = <RecommendationsSkeleton text={t('recommendations.loading')} />
  else if (error) body = <ErrorMessage message={error.message} onRetry={reload} />
  else if (data.reason === 'needsList' || !data.items.length) {
    body = (
      <EmptyState title={t(data.reason === 'needsList' ? 'recommendations.needsList' : 'recommendations.empty')}>
        <Link to="/mi-lista">{t('recommendations.goToList')}</Link>
      </EmptyState>
    )
  } else {
    body = (
      <ul className="reco-row">
        {data.items.map((anime) => (
          <li key={anime.malId}>
            <AnimeCard anime={anime}>
              <Because because={anime.because} />
            </AnimeCard>
          </li>
        ))}
      </ul>
    )
  }

  return (
    <section className="reco" aria-labelledby="reco-title" data-testid="recommendations">
      <h2 id="reco-title">{t('recommendations.title')}</h2>
      {body}
    </section>
  )
}
