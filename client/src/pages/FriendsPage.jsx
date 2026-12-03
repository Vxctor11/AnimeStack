import { useEffect, useId, useState } from 'react'
import { Link } from 'react-router'
import { api } from '../api/client.js'
import { EmptyState, ErrorMessage, Loader } from '../components/Feedback.jsx'
import FriendshipButton from '../components/FriendshipButton.jsx'
import UserAvatar from '../components/UserAvatar.jsx'
import { useApi } from '../hooks/useApi.js'

const MIN_CHARS = 2
const DEBOUNCE_MS = 350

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

function UserSearch({ onFriendshipChange }) {
  const id = useId()
  const [query, setQuery] = useState('')
  // { q, status: 'loading' | 'done' | 'error', items, message }
  const [result, setResult] = useState(null)
  const trimmed = query.trim()
  const valid = /^[a-zA-Z0-9_]*$/.test(trimmed)

  useEffect(() => {
    if (trimmed.length < MIN_CHARS || !valid) return
    const controller = new AbortController()
    const timer = setTimeout(() => {
      setResult({ q: trimmed, status: 'loading', items: [] })
      api(`/users/search?q=${encodeURIComponent(trimmed)}`, { signal: controller.signal })
        .then((data) => setResult({ q: trimmed, status: 'done', items: data.items }))
        .catch((err) => {
          if (err.name !== 'AbortError') setResult({ q: trimmed, status: 'error', items: [], message: err.message })
        })
    }, DEBOUNCE_MS)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [trimmed, valid])

  const current = result?.q === trimmed ? result : null

  function updateItem(username, friendship) {
    setResult((r) => ({ ...r, items: r.items.map((u) => (u.username === username ? { ...u, friendship } : u)) }))
    onFriendshipChange()
  }

  return (
    <section className="friends-card" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>Buscar personas</h2>
      <label htmlFor={`${id}-input`} className="visually-hidden">
        Nombre de usuario
      </label>
      <input
        id={`${id}-input`}
        type="search"
        className="user-search-input"
        placeholder="Nombre de usuario…"
        autoComplete="off"
        maxLength={30}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-invalid={!valid}
        aria-describedby={`${id}-hint`}
      />
      <p id={`${id}-hint`} className={valid ? 'field-hint' : 'field-error'}>
        {valid ? `Escribe al menos ${MIN_CHARS} caracteres.` : 'Solo letras, números o guion bajo.'}
      </p>

      {trimmed.length >= MIN_CHARS && valid && (
        <div aria-live="polite">
          {(!current || current.status === 'loading') && <Loader text="Buscando…" />}
          {current?.status === 'error' && <ErrorMessage message={current.message} />}
          {current?.status === 'done' && current.items.length === 0 && <EmptyState title={`Nadie se llama «${trimmed}»`} />}
          {current?.status === 'done' && current.items.length > 0 && (
            <ul className="user-list">
              {current.items.map((u) => (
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
  const friends = useApi('/friends')
  const requests = useApi('/friends/requests')
  const { reload: reloadFriends } = friends
  const { reload: reloadRequests } = requests

  function refresh() {
    reloadFriends()
    reloadRequests()
  }

  const incoming = requests.data?.incoming ?? []
  const outgoing = requests.data?.outgoing ?? []

  return (
    <section className="page">
      <h1>Amigos</h1>
      <div className="friends-layout">
        <div className="friends-main">
          {incoming.length > 0 && (
            <section className="friends-card friends-card-highlight" aria-labelledby="incoming-title">
              <h2 id="incoming-title">
                Solicitudes recibidas <span className="tab-count">{incoming.length}</span>
              </h2>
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
            </section>
          )}

          <section className="friends-card" aria-labelledby="friends-title">
            <h2 id="friends-title">
              Mis amigos {friends.data && <span className="tab-count">{friends.data.items.length}</span>}
            </h2>
            {friends.loading && <Loader text="Cargando tus amigos…" />}
            {friends.error && <ErrorMessage message={friends.error.message} onRetry={reloadFriends} />}
            {friends.data?.items.length === 0 && (
              <EmptyState title="Aún no tienes amigos en AnimeStack">
                <p className="muted small">Búscalos por su nombre de usuario y envíales una solicitud.</p>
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
          <UserSearch onFriendshipChange={refresh} />

          {requests.error && <ErrorMessage message={requests.error.message} onRetry={reloadRequests} />}
          {outgoing.length > 0 && (
            <section className="friends-card" aria-labelledby="outgoing-title">
              <h2 id="outgoing-title">Solicitudes enviadas</h2>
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
            </section>
          )}
        </div>
      </div>
    </section>
  )
}
