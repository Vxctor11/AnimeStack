import { Link, useParams } from 'react-router'
import { EmptyState, ErrorMessage } from '../components/Feedback.jsx'
import { CatalogSkeleton } from '../components/Skeletons.jsx'
import { useT } from '../context/LanguageContext.jsx'
import { useApi } from '../hooks/useApi.js'
import { countsEpisodes, statusLabel } from '../lib/status.js'
import { displayTitle } from '../lib/titles.js'
import OriginalTitle from '../components/OriginalTitle.jsx'

// Lista compartida por enlace público: solo lectura y sin sesión. Las fichas de anime
// exigen sesión, por eso las tarjetas no son enlaces.
export default function SharedListPage() {
  const t = useT()
  const { token } = useParams()
  const { data, error, loading, reload } = useApi(`/public/share/${encodeURIComponent(token)}`)

  if (loading) {
    return (
      <section className="page">
        <CatalogSkeleton text={t('shared.loading')} />
      </section>
    )
  }
  if (error?.status === 404) {
    return (
      <section className="page">
        <EmptyState title={t('shared.gone')}>
          <p>{t('shared.askNew')}</p>
          <Link to="/">{t('shared.goHome')}</Link>
        </EmptyState>
      </section>
    )
  }
  if (error) return <ErrorMessage message={error.message} onRetry={reload} />

  return (
    <section className="page">
      <h1>{t('shared.title', { username: data.owner.username })}</h1>
      <p className="muted">
        {data.statusFilter ? t('list.only', { status: statusLabel(data.statusFilter, t) }) : t('shared.complete')}
      </p>
      {data.items.length === 0 ? (
        <EmptyState title={t('shared.empty')} />
      ) : (
        <ul className="anime-grid">
          {data.items.map((item) => (
            <li key={item.malId}>
              <div className="anime-card-cover">
                {item.imageUrl ? (
                  <img src={item.imageUrl} alt="" loading="lazy" width="225" height="320" />
                ) : (
                  <span className="cover-placeholder" aria-hidden="true">{t('common.noImage')}</span>
                )}
                {item.score != null && (
                  <span className="anime-card-score" role="img" aria-label={t('shared.theirScore', { score: item.score })}>
                    ★ {item.score}
                  </span>
                )}
              </div>
              <p className="anime-card-title">{displayTitle(item)}</p>
              <OriginalTitle anime={item} />
              <p className="anime-card-meta">
                {statusLabel(item.status, t)}
                {countsEpisodes(item.status) &&
                  ` · ${t('episodes.progress', { watched: item.episodesWatched, total: item.episodesTotal ?? '?' })}`}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
