import { useState } from 'react'
import { api } from '../api/client.js'
import { useT } from '../context/LanguageContext.jsx'
import { useApi } from '../hooks/useApi.js'
import { STATUSES, statusLabel } from '../lib/status.js'
import EntryEditor from './EntryEditor.jsx'
import { ErrorMessage, Loader } from './Feedback.jsx'

// Bloque "Mi lista" de la ficha de un anime.
export default function ListControls({ malId }) {
  const t = useT()
  const { data, error, loading, reload, setData } = useApi(`/me/list/${malId}`)
  const [adding, setAdding] = useState(null)
  const [addError, setAddError] = useState(null)

  async function add(status) {
    setAdding(status)
    setAddError(null)
    try {
      const { entry } = await api(`/me/list/${malId}`, { method: 'PUT', body: { status } })
      setData(() => ({ entry }))
    } catch (err) {
      setAddError(err.message)
    } finally {
      setAdding(null)
    }
  }

  return (
    <section className="list-controls" aria-labelledby="list-controls-title">
      <h2 id="list-controls-title">{t('list.title')}</h2>
      {loading && <Loader text={t('list.loading')} />}
      {error && <ErrorMessage message={error.message} onRetry={reload} />}
      {data?.entry && <EntryEditor entry={data.entry} onChange={(entry) => setData(() => ({ entry }))} />}
      {data && !data.entry && (
        <>
          <p className="muted">{t('list.addPrompt')}</p>
          <div className="add-buttons">
            {STATUSES.map((s) => (
              <button
                key={s.value}
                type="button"
                className="btn btn-secondary"
                onClick={() => add(s.value)}
                disabled={adding !== null}
              >
                {adding === s.value ? t('list.adding') : statusLabel(s.value, t)}
              </button>
            ))}
          </div>
          {addError && (
            <p className="field-error" role="alert">
              {addError}
            </p>
          )}
        </>
      )}
    </section>
  )
}
