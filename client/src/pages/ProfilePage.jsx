import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { useAuth } from '../context/AuthContext.jsx'
import { useI18n } from '../context/LanguageContext.jsx'
import { EmptyState, ErrorMessage } from '../components/Feedback.jsx'
import FriendshipButton from '../components/FriendshipButton.jsx'
import ProfileSettings from '../components/ProfileSettings.jsx'
import { ProfileHeaderSkeleton, ProfileListSkeleton } from '../components/Skeletons.jsx'
import Tabs from '../components/Tabs.jsx'
import UserAvatar from '../components/UserAvatar.jsx'
import { useApi } from '../hooks/useApi.js'
import { formatDate, formatEpisodes } from '../lib/format.js'
import { STATUSES, countsEpisodes, statusFromSlug, statusLabel } from '../lib/status.js'
import { displayTitle } from '../lib/titles.js'
import OriginalTitle from '../components/OriginalTitle.jsx'
import NotFoundPage from './NotFoundPage.jsx'

function progress(entry, t, lang) {
  if (countsEpisodes(entry.status)) {
    return t('episodes.progress', { watched: entry.episodesWatched, total: entry.episodesTotal ?? '?' })
  }
  if (entry.status === 'watched' && entry.episodesTotal) return formatEpisodes(entry.episodesTotal, lang)
  return null
}

// Lista de otro usuario, solo lectura.
function ProfileList({ username }) {
  const { t, lang } = useI18n()
  const [params] = useSearchParams()
  const current = statusFromSlug(params.get('estado'))
  const base = `/u/${encodeURIComponent(username)}`
  const { data, error, loading, reload } = useApi(`/users/${encodeURIComponent(username)}/list?status=${current.value}`)

  return (
    <>
      <Tabs
        label={t('list.states')}
        current={current.value}
        tabs={STATUSES.map((s) => ({
          id: s.value,
          label: statusLabel(s.value, t),
          to: `${base}?estado=${s.slug}`,
          count: data?.counts[s.value],
        }))}
      />
      {loading && <ProfileListSkeleton text={t('profile.listLoading')} />}
      {error && <ErrorMessage message={error.message} onRetry={reload} />}
      {data?.items.length === 0 && <EmptyState title={t('profile.emptyStatus', { status: statusLabel(current.value, t) })} />}
      {data?.items.length > 0 && (
        <ul className="profile-list">
          {data.items.map((entry) => (
            <li key={entry.malId}>
              <Link to={`/anime/${entry.malId}`} className="profile-entry">
                {entry.imageUrl ? (
                  <img src={entry.imageUrl} alt="" loading="lazy" width="56" height="80" />
                ) : (
                  <span className="cover-placeholder profile-entry-noimg" aria-hidden="true" />
                )}
                <span className="profile-entry-text">
                  <span className="profile-entry-title">{displayTitle(entry)}</span>
                  <OriginalTitle anime={entry} />
                  <span className="profile-entry-meta">
                    {[progress(entry, t, lang), entry.score != null && `★ ${entry.score}/10`].filter(Boolean).join(' · ') ||
                      t('entry.noScore')}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

export default function ProfilePage() {
  const { username } = useParams()
  const navigate = useNavigate()
  const { user: me } = useAuth()
  const { t, lang } = useI18n()
  const { data, error, loading, reload, setData } = useApi(`/users/${encodeURIComponent(username)}`)

  if (error?.status === 404 || error?.status === 400) return <NotFoundPage />

  return (
    <section className="page">
      {loading && <ProfileHeaderSkeleton text={t('profile.loading')} />}
      {error && <ErrorMessage message={error.message} onRetry={reload} />}
      {data && (
        <>
          <header className="profile-header">
            <UserAvatar
              username={data.user.username}
              src={data.friendship.status === 'self' ? me.avatarUrl : data.user.avatarUrl}
              size={72}
            />
            <div className="profile-header-text">
              <h1>@{data.user.username}</h1>
              <p className="muted small">{t('profile.since', { date: formatDate(data.user.createdAt, lang) })}</p>
              <p className="profile-stats">
                {STATUSES.map((s) => (
                  <span key={s.value}>
                    <strong>{data.counts[s.value]}</strong> {statusLabel(s.value, t).toLowerCase()}
                  </span>
                ))}
              </p>
            </div>
            {data.friendship.status === 'self' ? (
              <Link to="/mi-lista" className="btn btn-secondary">
                {t('profile.editList')}
              </Link>
            ) : (
              <FriendshipButton
                username={data.user.username}
                friendship={data.friendship}
                onChange={(friendship) => setData((d) => ({ ...d, friendship }))}
              />
            )}
          </header>
          {data.friendship.status === 'self' && (
            <ProfileSettings onRenamed={(name) => navigate(`/u/${encodeURIComponent(name)}`, { replace: true })} />
          )}
          <ProfileList key={data.user.username} username={data.user.username} />
        </>
      )}
    </section>
  )
}
