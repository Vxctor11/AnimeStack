import { useSearchParams } from 'react-router'
import CatalogResults from '../components/CatalogResults.jsx'
import { EmptyState } from '../components/Feedback.jsx'
import SearchBar from '../components/SearchBar.jsx'
import { useT } from '../context/LanguageContext.jsx'

export default function SearchPage() {
  const t = useT()
  const [params] = useSearchParams()
  const q = (params.get('q') ?? '').trim()

  return (
    <section className="page">
      <h1>{t('search.title')}</h1>
      <SearchBar key={q} initialQuery={q} />
      {q ? (
        <>
          <p className="muted">{t('search.resultsFor', { query: q })}</p>
          <CatalogResults
            key={q}
            endpoint={`/anime/search?q=${encodeURIComponent(q)}`}
            emptyTitle={t('search.noResults')}
            emptyText={t('search.tip')}
          />
        </>
      ) : (
        <EmptyState title={t('search.prompt')} />
      )}
    </section>
  )
}
