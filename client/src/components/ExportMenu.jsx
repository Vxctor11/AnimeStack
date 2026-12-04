import { useId, useState } from 'react'
import { downloadFile } from '../api/client.js'
import { useT } from '../context/LanguageContext.jsx'
import { csvSeparator } from '../lib/csv.js'
import { statusLabel } from '../lib/status.js'

const FORMATS = [
  { value: 'csv', label: 'CSV' },
  { value: 'json', label: 'JSON' },
]

// Descarga mi lista: la pestaña que estoy viendo o todo.
export default function ExportMenu({ status }) {
  const id = useId()
  const t = useT()
  const [scope, setScope] = useState('tab')
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)

  async function download(format) {
    setBusy(format)
    setError(null)
    const query = new URLSearchParams({ format })
    if (scope === 'tab') query.set('status', status.value)
    // `comma` es el valor por defecto del backend: solo se manda el otro.
    if (format === 'csv' && csvSeparator() === 'semicolon') query.set('sep', 'semicolon')
    try {
      await downloadFile(`/me/export?${query}`)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(null)
    }
  }

  return (
    <section className="export-menu" aria-label={t('export.section')}>
      <label htmlFor={`${id}-scope`}>{t('export.label')}</label>
      <select id={`${id}-scope`} value={scope} onChange={(e) => setScope(e.target.value)}>
        <option value="tab">{t('list.only', { status: statusLabel(status.value, t) })}</option>
        <option value="all">{t('list.all')}</option>
      </select>
      {FORMATS.map((f) => (
        <button
          key={f.value}
          type="button"
          className="btn btn-secondary btn-small"
          onClick={() => download(f.value)}
          disabled={busy !== null}
        >
          {busy === f.value ? t('export.downloading') : t('export.format', { format: f.label })}
        </button>
      ))}
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}
