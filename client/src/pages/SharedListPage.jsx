import { Link, useParams } from 'react-router'
import { EmptyState, ErrorMessage, Loader } from '../components/Feedback.jsx'
import { useApi } from '../hooks/useApi.js'
import { countsEpisodes, statusLabel } from '../lib/status.js'
import { displayTitle } from '../lib/titles.js'
import OriginalTitle from '../components/OriginalTitle.jsx'

// Lista compartida por enlace público: solo lectura y sin sesión. Las fichas de anime
// exigen sesión, por eso las tarjetas no son enlaces.
export default function SharedListPage() {
  const { token } = useParams()
  const { data, error, loading, reload } = useApi(`/public/share/${encodeURIComponent(token)}`)

  if (loading) return <Loader text="Cargando la lista…" />
  if (error?.status === 404) {
    return (
      <section className="page">
        <EmptyState title="Este enlace no existe o fue revocado">
          <p>Pide un enlace nuevo a quien te lo compartió.</p>
          <Link to="/">Ir a AnimeStack</Link>
        </EmptyState>
      </section>
    )
  }
  if (error) return <ErrorMessage message={error.message} onRetry={reload} />

  return (
    <section className="page">
      <h1>La lista de @{data.owner.username}</h1>
      <p className="muted">{data.statusFilter ? `Solo «${statusLabel(data.statusFilter)}»` : 'Lista completa'}</p>
      {data.items.length === 0 ? (
        <EmptyState title="No hay animes en esta lista" />
      ) : (
        <ul className="anime-grid">
          {data.items.map((item) => (
            <li key={item.malId}>
              <div className="anime-card-cover">
                {item.imageUrl ? (
                  <img src={item.imageUrl} alt="" loading="lazy" width="225" height="320" />
                ) : (
                  <span className="cover-placeholder" aria-hidden="true">Sin imagen</span>
                )}
                {item.score != null && (
                  <span className="anime-card-score" role="img" aria-label={`Su nota: ${item.score}`}>
                    ★ {item.score}
                  </span>
                )}
              </div>
              <p className="anime-card-title">{displayTitle(item)}</p>
              <OriginalTitle anime={item} />
              <p className="anime-card-meta">
                {statusLabel(item.status)}
                {countsEpisodes(item.status) && ` · ${item.episodesWatched} / ${item.episodesTotal ?? '?'} eps`}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
