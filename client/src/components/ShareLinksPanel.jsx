import { useId, useState } from 'react'
import { api } from '../api/client.js'
import { useI18n } from '../context/LanguageContext.jsx'
import { useApi } from '../hooks/useApi.js'
import { formatDate } from '../lib/format.js'
import { STATUSES, statusLabel } from '../lib/status.js'
import { EmptyState, ErrorMessage, Loader } from './Feedback.jsx'

const scopeLabel = (status) => (status ? `Solo «${statusLabel(status)}»` : 'Toda la lista')

function ShareLinkRow({ link, onRevoked, onStale }) {
  const { lang } = useI18n()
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
      setError('No se pudo copiar. Selecciona el enlace y cópialo a mano.')
    }
  }

  async function revoke() {
    if (!window.confirm('¿Revocar este enlace? Quien lo tenga dejará de ver tu lista.')) return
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
        <strong>{scopeLabel(link.statusFilter)}</strong>
        <span className="muted small">
          Creado el {formatDate(link.createdAt, lang)}
          {revoked && ` · Revocado el ${formatDate(link.revokedAt, lang)}`}
        </span>
      </p>
      {!revoked && (
        <div className="share-link-actions">
          <label htmlFor={`${id}-url`} className="visually-hidden">
            Enlace público
          </label>
          <input id={`${id}-url`} type="text" readOnly value={fullUrl} onFocus={(e) => e.target.select()} />
          <button type="button" className="btn btn-secondary btn-small" onClick={copy}>
            {copied ? '¡Copiado!' : 'Copiar'}
          </button>
          <button type="button" className="btn-link" onClick={revoke} disabled={busy}>
            {busy ? 'Revocando…' : 'Revocar'}
          </button>
        </div>
      )}
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
    </li>
  )
}

// Crear, copiar y revocar enlaces de solo lectura a mi lista.
export default function ShareLinksPanel() {
  const id = useId()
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
      <summary>Enlaces públicos</summary>
      <p className="muted small">Cualquiera con el enlace puede ver tu lista, sin cuenta. No muestra tu correo.</p>

      {loading && <Loader text="Cargando tus enlaces…" />}
      {error && <ErrorMessage message={error.message} onRetry={reload} />}
      {data && (
        <>
          <form className="share-create" onSubmit={create}>
            <label htmlFor={`${id}-status`}>Compartir</label>
            <select id={`${id}-status`} value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">Toda la lista</option>
              {STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  Solo «{s.label}»
                </option>
              ))}
            </select>
            <button type="submit" className="btn btn-primary btn-small" disabled={creating}>
              {creating ? 'Creando…' : 'Crear enlace'}
            </button>
          </form>
          {createError && (
            <p className="field-error" role="alert">
              {createError}
            </p>
          )}
          {data.items.length === 0 ? (
            <EmptyState title="Aún no has creado ningún enlace" />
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
