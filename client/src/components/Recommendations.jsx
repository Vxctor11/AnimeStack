import { Link } from 'react-router'
import { useT } from '../context/LanguageContext.jsx'
import { useApi } from '../hooks/useApi.js'
import { displayTitle } from '../lib/titles.js'
import AnimeCard from './AnimeCard.jsx'
import { EmptyState, ErrorMessage } from './Feedback.jsx'
import { CatalogSkeleton } from './Skeletons.jsx'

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

// Contenido de la pestaña «Para ti» (C-15): recomendaciones personales en la cuadrícula del catálogo,
// sin paginación (hasta 12). Solo se monta con sesión: el visitante no pide nada a /api/me/*.
export default function Recommendations() {
  const t = useT()
  const { data, error, loading, reload } = useApi('/me/recommendations')

  let body
  if (loading) body = <CatalogSkeleton text={t('recommendations.loading')} count={12} />
  // 501: el proveedor de catálogo actual no tiene recomendaciones; reintentar no sirve.
  else if (error?.status === 501) body = <ErrorMessage message={t('recommendations.unavailable')} />
  else if (error) body = <ErrorMessage message={error.message} onRetry={reload} />
  else if (data.reason === 'needsList' || !data.items.length) {
    body = (
      <EmptyState title={t(data.reason === 'needsList' ? 'recommendations.needsList' : 'recommendations.empty')}>
        <Link to="/mi-lista">{t('recommendations.goToList')}</Link>
      </EmptyState>
    )
  } else {
    body = (
      <ul className="anime-grid">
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

  return <div data-testid="recommendations">{body}</div>
}
