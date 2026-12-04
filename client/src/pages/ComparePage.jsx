import { Link, useParams } from 'react-router'
import { useAuth } from '../context/AuthContext.jsx'
import { useT } from '../context/LanguageContext.jsx'
import { EmptyState, ErrorMessage, Loader } from '../components/Feedback.jsx'
import UserAvatar from '../components/UserAvatar.jsx'
import { useApi } from '../hooks/useApi.js'
import { statusLabel } from '../lib/status.js'
import { compareByTitle, displayTitle } from '../lib/titles.js'
import OriginalTitle from '../components/OriginalTitle.jsx'

const PARTS = ['scores', 'overlap', 'genres']

// Clave del texto según el porcentaje.
function verdict(percent) {
  if (percent >= 80) return 'compare.verdict.soulmates'
  if (percent >= 60) return 'compare.verdict.verySimilar'
  if (percent >= 40) return 'compare.verdict.quiteSimilar'
  if (percent >= 20) return 'compare.verdict.someInCommon'
  return 'compare.verdict.different'
}

function Meter({ percent }) {
  const t = useT()
  return (
    <div className="compat-meter" style={{ '--pct': `${percent}%` }} role="img" aria-label={t('compare.meter', { percent })}>
      <span className="compat-meter-value">{percent}%</span>
    </div>
  )
}

function GenreList({ title, genres }) {
  const t = useT()
  const max = genres[0]?.count ?? 1
  return (
    <div className="genre-column">
      <h3>{title}</h3>
      {genres.length === 0 ? (
        <p className="muted small">{t('compare.noWatched')}</p>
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
  const t = useT()
  const { data, error, loading, reload } = useApi(`/friends/${encodeURIComponent(username)}/compare`)
  const profile = `/u/${encodeURIComponent(username)}`

  if (error && [400, 403, 404].includes(error.status)) {
    return (
      <section className="page">
        <EmptyState title={error.message}>
          <Link to={profile}>{t('compare.viewProfile', { username })}</Link>
        </EmptyState>
      </section>
    )
  }

  return (
    <section className="page">
      <p className="breadcrumb">
        <Link to="/amigos">{t('friends.title')}</Link> / <Link to={profile}>@{username}</Link>
      </p>
      <h1>{t('compare.title')}</h1>
      {loading && <Loader text={t('compare.loading')} />}
      {error && <ErrorMessage message={error.message} onRetry={reload} />}
      {data && (
        <>
          <section className="compat-hero">
            <div className="compat-people">
              <span className="compat-person">
                <UserAvatar username={user.username} src={user.avatarUrl} size={48} />
                <span>{t('compare.you')}</span>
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
              <EmptyState title={t('compare.notEnough')}>
                <p className="muted small">{t('compare.notEnoughHint')}</p>
              </EmptyState>
            ) : (
              <>
                <Meter percent={data.compatibility.percent} />
                <p className="compat-verdict">{t(verdict(data.compatibility.percent))}</p>
                <ul className="compat-parts">
                  {PARTS.map((key) => (
                    <li key={key} title={t(`compare.${key}Hint`)}>
                      <span className="compat-part-label">{t(`compare.${key}`)}</span>
                      <span className="compat-part-value">
                        {data.compatibility.parts[key] == null ? t('compare.noData') : `${data.compatibility.parts[key]}%`}
                      </span>
                      <span className="compat-part-hint">{t(`compare.${key}Hint`)}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>

          <section className="compare-section">
            <h2>{t('compare.favoriteGenres')}</h2>
            <div className="genre-columns">
              <GenreList title={t('compare.you')} genres={data.favoriteGenres.mine} />
              <GenreList title={`@${data.friend.username}`} genres={data.favoriteGenres.friend} />
            </div>
          </section>

          <section className="compare-section">
            <h2>
              {t('compare.recommends')} <span className="tab-count">{data.recommendations.length}</span>
            </h2>
            <p className="muted small">{t('compare.recommendsHint', { username: data.friend.username })}</p>
            {data.recommendations.length === 0 ? (
              <EmptyState title={t('compare.noRecommendations')} />
            ) : (
              <ul className="rec-grid">
                {/* Por nota y, a igualdad, por el nombre que se ve */}
                {data.recommendations.toSorted((a, b) => b.friendScore - a.friendScore || compareByTitle(a, b)).map((r) => (
                  <li key={r.malId}>
                    <Link to={`/anime/${r.malId}`} className="rec-card">
                      {r.imageUrl ? (
                        <img src={r.imageUrl} alt="" loading="lazy" width="225" height="320" />
                      ) : (
                        <span className="cover-placeholder">{t('common.noImage')}</span>
                      )}
                      <span className="rec-score">★ {r.friendScore}</span>
                      {r.inMyPlanToWatch && <span className="rec-flag">{t('compare.inPlan')}</span>}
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
              {t('compare.common')} <span className="tab-count">{data.common.length}</span>
            </h2>
            {data.common.length === 0 ? (
              <EmptyState title={t('compare.noCommon')} />
            ) : (
              <div className="common-table-wrap">
                <table className="common-table">
                  <thead>
                    <tr>
                      <th scope="col">{t('compare.anime')}</th>
                      <th scope="col">{t('compare.you')}</th>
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
                          <span className="common-status">{statusLabel(c.mine.status, t)}</span> {scoreText(c.mine.score)}
                        </td>
                        <td>
                          <span className="common-status">{statusLabel(c.friend.status, t)}</span> {scoreText(c.friend.score)}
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
