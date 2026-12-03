import { useId, useState } from 'react'
import { downloadFile } from '../api/client.js'
import { csvSeparator } from '../lib/csv.js'

const FORMATS = [
  { value: 'csv', label: 'CSV' },
  { value: 'json', label: 'JSON' },
]

// Descarga mi lista: la pestaña que estoy viendo o todo.
export default function ExportMenu({ status }) {
  const id = useId()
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
    <section className="export-menu" aria-label="Exportar mi lista">
      <label htmlFor={`${id}-scope`}>Exportar</label>
      <select id={`${id}-scope`} value={scope} onChange={(e) => setScope(e.target.value)}>
        <option value="tab">Solo «{status.label}»</option>
        <option value="all">Toda la lista</option>
      </select>
      {FORMATS.map((f) => (
        <button
          key={f.value}
          type="button"
          className="btn btn-secondary btn-small"
          onClick={() => download(f.value)}
          disabled={busy !== null}
        >
          {busy === f.value ? 'Descargando…' : `Exportar ${f.label}`}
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
