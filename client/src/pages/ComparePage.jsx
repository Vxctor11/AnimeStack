import { Link, useParams } from 'react-router'
import { useAuth } from '../context/AuthContext.jsx'
import { EmptyState, ErrorMessage, Loader } from '../components/Feedback.jsx'
import UserAvatar from '../components/UserAvatar.jsx'
import { useApi } from '../hooks/useApi.js'
import { statusLabel } from '../lib/status.js'
import { compareByTitle, displayTitle } from '../lib/titles.js'
import OriginalTitle from '../components/OriginalTitle.jsx'

const PARTS = [
  { key: 'scores', label: 'Puntuaciones', hint: 'Qué tan parecidas son sus notas a los animes que ambos puntuaron' },
  { key: 'overlap', label: 'Animes en común', hint: 'Cuántos de los animes vistos coinciden' },
  { key: 'genres', label: 'Géneros', hint: 'Qué tan parecidos son los géneros que ven' },
]

function verdict(percent) {
  if (percent >= 80) return '¡Almas gemelas del anime!'
  if (percent >= 60) return 'Gustos muy parecidos'
  if (percent >= 40) return 'Tienen bastante en común'
  if (percent >= 20) return 'Algunos gustos en común'
  return 'Gustos muy distintos'
}

function Meter({ percent }) {
  return (
    <div className="compat-meter" style={{ '--pct': `${percent}%` }} role="img" aria-label={`${percent} % de compatibilidad`}>
      <span className="compat-meter-value">{percent}%</span>
    </div>
  )
}

function GenreList({ title, genres }) {
  const max = genres[0]?.count ?? 1
  return (
    <div className="genre-column">
      <h3>{title}</h3>
      {genres.length === 0 ? (
        <p className="muted small">Sin animes vistos todavía.</p>
      ) : (
        <ol className="genre-bars">
          {genres.map((g) => (
            <li key={g.genre}>
              <span className="genre-bar-label">{g.genre}</span>
              <span className="genre-bar" style={{ '--w': `${(g.count / max) * 100}%` }} aria-hidden="true" />
              <span className="genre-bar-count">{g.count}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

const scoreText = (score) => (score == null ? '—' : `★ ${score}`)

export default function ComparePage() {
  const { username } = useParams()
  const { user } = useAuth()
  const { data, error, loading, reload } = useApi(`/friends/${encodeURIComponent(username)}/compare`)
  const profile = `/u/${encodeURIComponent(username)}`

  if (error && [400, 403, 404].includes(error.status)) {
    return (
      <section className="page">
        <EmptyState title={error.message}>
          <Link to={profile}>Ver el perfil de @{username}</Link>
        </EmptyState>
      </section>
    )
  }

  return (
    <section className="page">
      <p className="breadcrumb">
        <Link to="/amigos">Amigos</Link> / <Link to={profile}>@{username}</Link>
      </p>
      <h1>Comparar gustos</h1>
      {loading && <Loader text="Comparando listas…" />}
      {error && <ErrorMessage message={error.message} onRetry={reload} />}
      {data && (
        <>
          <section className="compat-hero">
            <div className="compat-people">
              <span className="compat-person">
                <UserAvatar username={user.username} src={user.avatarUrl} size={48} />
                <span>Tú</span>
              </span>
              <span className="compat-amp" aria-hidden="true">
                ×
              </span>
              <span className="compat-person">
                <UserAvatar username={data.friend.username} src={data.friend.avatarUrl} size={48} />
                <span>@{data.friend.username}</span>
              </span>
            </div>
            {data.compatibility.percent == null ? (
              <EmptyState title="Aún no hay datos suficientes para compararlos">
                <p className="muted small">Marquen algunos animes como «Visto» o «Viendo» y pónganles nota.</p>
              </EmptyState>
            ) : (
              <>
                <Meter percent={data.compatibility.percent} />
                <p className="compat-verdict">{verdict(data.compatibility.percent)}</p>
                <ul className="compat-parts">
                  {PARTS.map((p) => (
                    <li key={p.key} title={p.hint}>
                      <span className="compat-part-label">{p.label}</span>
                      <span className="compat-part-value">
                        {data.compatibility.parts[p.key] == null ? 'Sin datos' : `${data.compatibility.parts[p.key]}%`}
                      </span>
                      <span className="compat-part-hint">{p.hint}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>

          <section className="compare-section">
            <h2>Géneros favoritos</h2>
            <div className="genre-columns">
              <GenreList title="Tú" genres={data.favoriteGenres.mine} />
              <GenreList title={`@${data.friend.username}`} genres={data.favoriteGenres.friend} />
            </div>
          </section>

          <section className="compare-section">
            <h2>
              Te recomienda <span className="tab-count">{data.recommendations.length}</span>
            </h2>
            <p className="muted small">Lo que @{data.friend.username} vio y puntuó con 7 o más, y tú aún no has visto.</p>
            {data.recommendations.length === 0 ? (
              <EmptyState title="Nada que recomendarte por ahora" />
            ) : (
              <ul className="rec-grid">
                {/* Por nota y, a igualdad, por el nombre que se ve */}
                {data.recommendations.toSorted((a, b) => b.friendScore - a.friendScore || compareByTitle(a, b)).map((r) => (
                  <li key={r.malId}>
                    <Link to={`/anime/${r.malId}`} className="rec-card">
                      {r.imageUrl ? (
                        <img src={r.imageUrl} alt="" loading="lazy" width="225" height="320" />
                      ) : (
                        <span className="cover-placeholder">Sin imagen</span>
                      )}
                      <span className="rec-score">★ {r.friendScore}</span>
                      {r.inMyPlanToWatch && <span className="rec-flag">En tu «Quiero ver»</span>}
                      <span className="rec-title">{displayTitle(r)}</span>
                      <OriginalTitle anime={r} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="compare-section">
            <h2>
              Animes en común <span className="tab-count">{data.common.length}</span>
            </h2>
            {data.common.length === 0 ? (
              <EmptyState title="Todavía no tienen animes en común" />
            ) : (
              <div className="common-table-wrap">
                <table className="common-table">
                  <thead>
                    <tr>
                      <th scope="col">Anime</th>
                      <th scope="col">Tú</th>
                      <th scope="col">@{data.friend.username}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.common.toSorted(compareByTitle).map((c) => (
                      <tr key={c.malId}>
                        <th scope="row">
                          <Link to={`/anime/${c.malId}`}>{displayTitle(c)}</Link>
                          <OriginalTitle anime={c} />
                        </th>
                        <td>
                          <span className="common-status">{statusLabel(c.mine.status)}</span> {scoreText(c.mine.score)}
                        </td>
                        <td>
                          <span className="common-status">{statusLabel(c.friend.status)}</span> {scoreText(c.friend.score)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </section>
  )
}
