import { useId, useState } from 'react'
import { Link } from 'react-router'
import { api } from '../api/client.js'
import { EmptyState, ErrorMessage, Loader } from '../components/Feedback.jsx'
import FriendshipButton from '../components/FriendshipButton.jsx'
import UserAvatar from '../components/UserAvatar.jsx'
import { useT } from '../context/LanguageContext.jsx'
import { useApi } from '../hooks/useApi.js'
import { useDebouncedQuery } from '../hooks/useDebouncedQuery.js'
import { USERNAME_PARTIAL_RE } from '../lib/validation.js'

const MIN_CHARS = 2
const DEBOUNCE_MS = 350

function fetchUsers(q, signal) {
  return api(`/users/search?q=${encodeURIComponent(q)}`, { signal }).then((data) => data.items)
}

function UserRow({ username, avatarUrl, children }) {
  return (
    <li className="user-row">
      <Link to={`/u/${encodeURIComponent(username)}`} className="user-row-name">
        <UserAvatar username={username} src={avatarUrl} />
        <span>@{username}</span>
      </Link>
      {children}
    </li>
  )
}

// friendshipVersion cambia cada vez que se toca una amistad en cualquier sección.
function UserSearch({ friendshipVersion, onFriendshipChange }) {
  const id = useId()
  const t = useT()
  const [query, setQuery] = useState('')
  const trimmed = query.trim()
  const valid = USERNAME_PARTIAL_RE.test(trimmed)

  const { current, retry, setData } = useDebouncedQuery({
    query: trimmed,
    minChars: MIN_CHARS,
    delayMs: DEBOUNCE_MS,
    fetcher: fetchUsers,
    enabled: valid,
    refreshKey: friendshipVersion,
  })

  function updateItem(username, friendship) {
    setData((items) => items.map((u) => (u.username === username ? { ...u, friendship } : u)))
    onFriendshipChange()
  }

  return (
    <section className="friends-card" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{t('friends.search')}</h2>
      <label htmlFor={`${id}-input`} className="visually-hidden">
        {t('friends.username')}
      </label>
      <input
        id={`${id}-input`}
        type="search"
        className="user-search-input"
        placeholder={t('friends.usernamePlaceholder')}
        autoComplete="off"
        maxLength={30}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-invalid={!valid}
        aria-describedby={`${id}-hint`}
      />
      <p id={`${id}-hint`} className={valid ? 'field-hint' : 'field-error'}>
        {valid ? t('friends.minChars', { count: MIN_CHARS }) : t('friends.invalidChars')}
      </p>

      {trimmed.length >= MIN_CHARS && valid && (
        <div aria-live="polite">
          {(!current || current.status === 'loading') && <Loader text={t('common.searching')} />}
          {current?.status === 'error' && <ErrorMessage message={current.message} onRetry={retry} />}
          {current?.status === 'done' && current.data.length === 0 && (
            <EmptyState title={t('friends.nobody', { query: trimmed })} />
          )}
          {current?.status === 'done' && current.data.length > 0 && (
            <ul className="user-list">
              {current.data.map((u) => (
                <UserRow key={u.username} username={u.username} avatarUrl={u.avatarUrl}>
                  <FriendshipButton
                    compact
                    username={u.username}
                    friendship={u.friendship}
                    onChange={(f) => updateItem(u.username, f)}
                  />
                </UserRow>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  )
}

export default function FriendsPage() {
  const t = useT()
  const friends = useApi('/friends')
  const requests = useApi('/friends/requests')
  const { reload: reloadFriends } = friends
  const { reload: reloadRequests } = requests

  const [friendshipVersion, setFriendshipVersion] = useState(0)

  function refresh() {
    reloadFriends()
    reloadRequests()
    setFriendshipVersion((v) => v + 1)
  }

  const incoming = requests.data?.incoming ?? []
  const outgoing = requests.data?.outgoing ?? []

  // Carga y error comunes a las dos secciones de solicitudes (vienen de la misma petición).
  const requestsStatus = (
    <>
      {requests.loading && <Loader text={t('friends.loadingRequests')} />}
      {requests.error && <ErrorMessage message={requests.error.message} onRetry={reloadRequests} />}
    </>
  )

  return (
    <section className="page">
      <h1>{t('friends.title')}</h1>
      <div className="friends-layout">
        <div className="friends-main">
          <section
            className={incoming.length > 0 ? 'friends-card friends-card-highlight' : 'friends-card'}
            aria-labelledby="incoming-title"
          >
            <h2 id="incoming-title">
              {t('friends.incoming')} {requests.data && <span className="tab-count">{incoming.length}</span>}
            </h2>
            {requestsStatus}
            {requests.data && incoming.length === 0 && <EmptyState title={t('friends.noIncoming')} />}
            {incoming.length > 0 && (
              <ul className="user-list">
                {incoming.map((r) => (
                  <UserRow key={r.id} username={r.username} avatarUrl={r.avatarUrl}>
                    <FriendshipButton
                      compact
                      username={r.username}
                      friendship={{ status: 'pending_received', requestId: r.id }}
                      onChange={refresh}
                    />
                  </UserRow>
                ))}
              </ul>
            )}
          </section>

          <section className="friends-card" aria-labelledby="friends-title">
            <h2 id="friends-title">
              {t('friends.mine')} {friends.data && <span className="tab-count">{friends.data.items.length}</span>}
            </h2>
            {friends.loading && <Loader text={t('friends.loading')} />}
            {friends.error && <ErrorMessage message={friends.error.message} onRetry={reloadFriends} />}
            {friends.data?.items.length === 0 && (
              <EmptyState title={t('friends.none')}>
                <p className="muted small">{t('friends.noneHint')}</p>
              </EmptyState>
            )}
            {friends.data?.items.length > 0 && (
              <ul className="user-list">
                {friends.data.items.map((f) => (
                  <UserRow key={f.username} username={f.username} avatarUrl={f.avatarUrl}>
                    <FriendshipButton compact username={f.username} friendship={{ status: 'friends' }} onChange={refresh} />
                  </UserRow>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="friends-side">
          <UserSearch friendshipVersion={friendshipVersion} onFriendshipChange={refresh} />

          <section className="friends-card" aria-labelledby="outgoing-title">
            <h2 id="outgoing-title">{t('friends.outgoing')}</h2>
            {requestsStatus}
            {requests.data && outgoing.length === 0 && <EmptyState title={t('friends.noOutgoing')} />}
            {outgoing.length > 0 && (
              <ul className="user-list">
                {outgoing.map((r) => (
                  <UserRow key={r.id} username={r.username} avatarUrl={r.avatarUrl}>
                    <FriendshipButton
                      compact
                      username={r.username}
                      friendship={{ status: 'pending_sent', requestId: r.id }}
                      onChange={refresh}
                    />
                  </UserRow>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </section>
  )
}
