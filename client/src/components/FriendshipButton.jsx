import { useState } from 'react'
import { Link } from 'react-router'
import { api } from '../api/client.js'
import { useT } from '../context/LanguageContext.jsx'

// Acciones de amistad según la relación con "username":
// none → Agregar · pending_sent → Cancelar · pending_received → Aceptar / Rechazar
// friends → Comparar gustos / Eliminar · self → nada.
export default function FriendshipButton({ username, friendship, onChange, compact = false }) {
  const t = useT()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  async function run(action) {
    setBusy(true)
    setError(null)
    try {
      onChange(await action())
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const none = { status: 'none', requestId: null }
  const send = () => run(async () => (await api('/friends/requests', { method: 'POST', body: { username } })).friendship)
  const accept = () => run(async () => (await api(`/friends/requests/${friendship.requestId}/accept`, { method: 'POST' })).friendship)
  const removeRequest = () =>
    run(async () => {
      await api(`/friends/requests/${friendship.requestId}`, { method: 'DELETE' })
      return none
    })
  const unfriend = () => {
    if (!window.confirm(t('friendship.confirmRemove', { username }))) return
    run(async () => {
      await api(`/friends/${encodeURIComponent(username)}`, { method: 'DELETE' })
      return none
    })
  }

  const size = compact ? ' btn-small' : ''
  let content = null
  switch (friendship.status) {
    case 'none':
      content = (
        <button type="button" className={`btn btn-primary${size}`} onClick={send} disabled={busy}>
          {t(busy ? 'friendship.sending' : 'friendship.add')}
        </button>
      )
      break
    case 'pending_sent':
      content = (
        <>
          <span className="friend-badge">{t('friendship.sent')}</span>
          <button type="button" className={`btn btn-secondary${size}`} onClick={removeRequest} disabled={busy}>
            {t('common.cancel')}
          </button>
        </>
      )
      break
    case 'pending_received':
      content = (
        <>
          <button type="button" className={`btn btn-primary${size}`} onClick={accept} disabled={busy}>
            {t('friendship.accept')}
          </button>
          <button type="button" className={`btn btn-secondary${size}`} onClick={removeRequest} disabled={busy}>
            {t('friendship.reject')}
          </button>
        </>
      )
      break
    case 'friends':
      content = (
        <>
          <Link to={`/amigos/${encodeURIComponent(username)}/comparar`} className={`btn btn-primary${size}`}>
            {t('friendship.compare')}
          </Link>
          {!compact && (
            <button type="button" className="btn-link" onClick={unfriend} disabled={busy}>
              {t('friendship.remove')}
            </button>
          )}
        </>
      )
      break
    default:
      return null
  }

  return (
    <div className="friend-actions">
      {content}
      {error && (
        <p className="field-error friend-error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
