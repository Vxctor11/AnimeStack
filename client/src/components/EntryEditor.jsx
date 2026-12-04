import { useId, useState } from 'react'
import { api } from '../api/client.js'
import { useT } from '../context/LanguageContext.jsx'
import { SCORES, STATUSES, countsEpisodes, statusLabel } from '../lib/status.js'
import { displayTitle } from '../lib/titles.js'

// Controles de un anime que ya está en mi lista: estado, episodios, puntuación y quitar.
// onChange(entryActualizada) tras guardar, u onChange(null) si se quitó de la lista.
export default function EntryEditor({ entry, onChange }) {
  const id = useId()
  const t = useT()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [episodesDraft, setEpisodesDraft] = useState(null) // null = sin editar

  const path = `/me/list/${entry.malId}`
  const total = entry.episodesTotal
  const finished = entry.status === 'watching' && total != null && entry.episodesWatched >= total

  async function run(request) {
    setBusy(true)
    setError(null)
    try {
      const data = await request()
      onChange(data ? data.entry : null)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const changeStatus = (status) => run(() => api(path, { method: 'PUT', body: { status } }))
  const plusOne = () => run(() => api(path, { method: 'PATCH', body: { delta: 1 } }))
  const changeScore = (value) =>
    run(() => api(path, { method: 'PATCH', body: { score: value === '' ? null : Number(value) } }))

  function saveEpisodes() {
    if (episodesDraft === null) return
    const draft = episodesDraft.trim()
    setEpisodesDraft(null)
    const n = Number(draft)
    if (draft === '' || n === entry.episodesWatched) return
    if (!Number.isInteger(n) || n < 0) {
      setError('entry.invalidEpisodes') // clave: se traduce al pintar
      return
    }
    run(() => api(path, { method: 'PATCH', body: { episodesWatched: n } }))
  }

  function remove() {
    if (!window.confirm(t('entry.confirmRemove', { title: displayTitle(entry) }))) return
    run(() => api(path, { method: 'DELETE' }))
  }

  return (
    <div className="entry-editor" aria-busy={busy}>
      <div className="entry-row">
        <label htmlFor={`${id}-status`}>{t('entry.status')}</label>
        <select id={`${id}-status`} value={entry.status} disabled={busy} onChange={(e) => changeStatus(e.target.value)}>
          {STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {statusLabel(s.value, t)}
            </option>
          ))}
        </select>
      </div>

      {countsEpisodes(entry.status) && (
        <div className="entry-row">
          <label htmlFor={`${id}-episodes`}>{t('entry.episodes')}</label>
          <div className="episode-counter">
            <input
              id={`${id}-episodes`}
              type="number"
              inputMode="numeric"
              min="0"
              max={total ?? undefined}
              value={episodesDraft ?? String(entry.episodesWatched)}
              disabled={busy}
              onChange={(e) => setEpisodesDraft(e.target.value)}
              onBlur={saveEpisodes}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            />
            <span className="episode-total">/ {total ?? '?'}</span>
            {entry.status === 'watching' && (
              <button
                type="button"
                className="btn btn-primary btn-small"
                onClick={plusOne}
                disabled={busy || finished}
                aria-label={t('entry.addOne')}
              >
                +1
              </button>
            )}
          </div>
        </div>
      )}

      {finished && (
        <button type="button" className="btn btn-secondary btn-small entry-finish" onClick={() => changeStatus('watched')} disabled={busy}>
          {t('entry.finish')}
        </button>
      )}

      {entry.status !== 'plan_to_watch' && (
        <div className="entry-row">
          <label htmlFor={`${id}-score`}>{t('entry.score')}</label>
          <select id={`${id}-score`} value={entry.score ?? ''} disabled={busy} onChange={(e) => changeScore(e.target.value)}>
            <option value="">{t('entry.noScore')}</option>
            {SCORES.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </div>
      )}

      <button type="button" className="btn-link entry-remove" onClick={remove} disabled={busy}>
        {t('entry.remove')}
      </button>

      {error && (
        <p className="field-error" role="alert">
          {t(error)}
        </p>
      )}
    </div>
  )
}
