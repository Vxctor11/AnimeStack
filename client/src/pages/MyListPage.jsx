import { Link, useSearchParams } from 'react-router'
import EntryEditor from '../components/EntryEditor.jsx'
import ExportMenu from '../components/ExportMenu.jsx'
import { EmptyState, ErrorMessage, Loader } from '../components/Feedback.jsx'
import ShareLinksPanel from '../components/ShareLinksPanel.jsx'
import Tabs from '../components/Tabs.jsx'
import { useT } from '../context/LanguageContext.jsx'
import { useApi } from '../hooks/useApi.js'
import { STATUSES, statusFromSlug, statusLabel } from '../lib/status.js'
import { displayTitle } from '../lib/titles.js'
import OriginalTitle from '../components/OriginalTitle.jsx'

export default function MyListPage() {
  const t = useT()
  const [params] = useSearchParams()
  const current = statusFromSlug(params.get('estado'))
  const { data, error, loading, reload, setData } = useApi(`/me/list?status=${current.value}`)

  // Tras editar: si cambió de estado, sale de esta pestaña y se ajustan los contadores.
  function handleChange(before, after) {
    setData((d) => {
      const counts = { ...d.counts, [before.status]: d.counts[before.status] - 1 }
      if (after) counts[after.status] += 1
      const items =
        after && after.status === current.value
          ? d.items.map((i) => (i.malId === after.malId ? after : i))
          : d.items.filter((i) => i.malId !== before.malId)
      return { items, counts }
    })
  }

  return (
    <section className="page">
      <h1>{t('list.title')}</h1>
      <Tabs
        label={t('list.states')}
        current={current.value}
        tabs={STATUSES.map((s) => ({
          id: s.value,
          label: statusLabel(s.value, t),
          to: `/mi-lista?estado=${s.slug}`,
          count: data?.counts[s.value],
        }))}
      />

      <div className="list-tools">
        <ExportMenu status={current} />
        <ShareLinksPanel />
      </div>

      {loading && <Loader text={t('list.loading')} />}
      {error && <ErrorMessage message={error.message} onRetry={reload} />}
      {data && data.items.length === 0 && (
        <EmptyState title={t(`list.empty.${current.value}`)}>
          <Link to="/">{t('list.explore')}</Link>
        </EmptyState>
      )}
      {data && data.items.length > 0 && (
        <ul className="my-list">
          {data.items.map((entry) => (
            <li key={entry.malId} className="my-list-item">
              <Link to={`/anime/${entry.malId}`} className="my-list-cover" tabIndex={-1} aria-hidden="true">
                {entry.imageUrl ? <img src={entry.imageUrl} alt="" loading="lazy" width="90" height="128" /> : <span className="cover-placeholder" />}
              </Link>
              <div className="my-list-body">
                <Link to={`/anime/${entry.malId}`} className="my-list-title">
                  {displayTitle(entry)}
                  <OriginalTitle anime={entry} />
                </Link>
                <EntryEditor entry={entry} onChange={(after) => handleChange(entry, after)} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
