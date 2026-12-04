import { useId, useState } from 'react'
import { api } from '../api/client.js'
import { useI18n, useT } from '../context/LanguageContext.jsx'
import { useApi } from '../hooks/useApi.js'
import { formatDate } from '../lib/format.js'
import { STATUSES, statusLabel } from '../lib/status.js'
import { EmptyState, ErrorMessage, Loader } from './Feedback.jsx'

const scopeLabel = (status, t) => (status ? t('list.only', { status: statusLabel(status, t) }) : t('list.all'))

function ShareLinkRow({ link, onRevoked, onStale }) {
  const { t, lang } = useI18n()
  const id = useId()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [copied, setCopied] = useState(false)
  const fullUrl = `${window.location.origin}${link.url}`
  const revoked = link.revokedAt !== null

  async function copy() {
    setError(null)
    try {
      await navigator.clipboard.writeText(fullUrl)
      setCopied(true)
    } catch {
      setError('share.copyError') // clave: se traduce al pintar
    }
  }

  async function revoke() {
    if (!window.confirm(t('share.confirmRevoke'))) return
    setBusy(true)
    setError(null)
    try {
      await api(`/me/share-links/${link.id}`, { method: 'DELETE' })
      onRevoked(link.id)
    } catch (err) {
      // 404: ya estaba revocado (p. ej. desde otro dispositivo).
      if (err.status === 404) onStale()
      else setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <li className="share-link">
      <p className="share-link-meta">
        <strong>{scopeLabel(link.statusFilter, t)}</strong>
        <span className="muted small">
          {t('share.createdOn', { date: formatDate(link.createdAt, lang) })}
          {revoked && ` · ${t('share.revokedOn', { date: formatDate(link.revokedAt, lang) })}`}
        </span>
      </p>
      {!revoked && (
        <div className="share-link-actions">
          <label htmlFor={`${id}-url`} className="visually-hidden">
            {t('share.url')}
          </label>
          <input id={`${id}-url`} type="text" readOnly value={fullUrl} onFocus={(e) => e.target.select()} />
          <button type="button" className="btn btn-secondary btn-small" onClick={copy}>
            {t(copied ? 'share.copied' : 'share.copy')}
          </button>
          <button type="button" className="btn-link" onClick={revoke} disabled={busy}>
            {t(busy ? 'share.revoking' : 'share.revoke')}
          </button>
        </div>
      )}
      {error && (
        <p className="field-error" role="alert">
          {t(error)}
        </p>
      )}
    </li>
  )
}

// Crear, copiar y revocar enlaces de solo lectura a mi lista.
export default function ShareLinksPanel() {
  const id = useId()
  const t = useT()
  const [open, setOpen] = useState(false)
  // La lista de enlaces solo se pide cuando se abre el panel.
  const { data, error, loading, reload, setData } = useApi(open ? '/me/share-links' : null)
  const [status, setStatus] = useState('')
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState(null)

  async function create(e) {
    e.preventDefault()
    setCreating(true)
    setCreateError(null)
    try {
      const { link } = await api('/me/share-links', { method: 'POST', body: { status: status || null } })
      setData((d) => ({ items: [link, ...d.items] }))
    } catch (err) {
      setCreateError(err.message)
    } finally {
      setCreating(false)
    }
  }

  function markRevoked(linkId) {
    const revokedAt = new Date().toISOString()
    setData((d) => ({ items: d.items.map((l) => (l.id === linkId ? { ...l, revokedAt } : l)) }))
  }

  return (
    <details className="share-panel" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{t('share.title')}</summary>
      <p className="muted small">{t('share.help')}</p>

      {loading && <Loader text={t('share.loading')} />}
      {error && <ErrorMessage message={error.message} onRetry={reload} />}
      {data && (
        <>
          <form className="share-create" onSubmit={create}>
            <label htmlFor={`${id}-status`}>{t('share.label')}</label>
            <select id={`${id}-status`} value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">{t('list.all')}</option>
              {STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {scopeLabel(s.value, t)}
                </option>
              ))}
            </select>
            <button type="submit" className="btn btn-primary btn-small" disabled={creating}>
              {t(creating ? 'share.creating' : 'share.create')}
            </button>
          </form>
          {createError && (
            <p className="field-error" role="alert">
              {createError}
            </p>
          )}
          {data.items.length === 0 ? (
            <EmptyState title={t('share.empty')} />
          ) : (
            <ul className="share-list">
              {data.items.map((link) => (
                <ShareLinkRow key={link.id} link={link} onRevoked={markRevoked} onStale={reload} />
              ))}
            </ul>
          )}
        </>
      )}
    </details>
  )
}
