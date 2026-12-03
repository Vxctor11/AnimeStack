import { useSearchParams } from 'react-router'
import CatalogResults from '../components/CatalogResults.jsx'
import { EmptyState } from '../components/Feedback.jsx'
import SearchBar, { SEARCH_TIP } from '../components/SearchBar.jsx'

export default function SearchPage() {
  const [params] = useSearchParams()
  const q = (params.get('q') ?? '').trim()

  return (
    <section className="page">
      <h1>Buscar</h1>
      <SearchBar key={q} initialQuery={q} />
      {q ? (
        <>
          <p className="muted">Resultados para «{q}»</p>
          <CatalogResults
            key={q}
            endpoint={`/anime/search?q=${encodeURIComponent(q)}`}
            emptyTitle="Sin resultados"
            emptyText={SEARCH_TIP}
          />
        </>
      ) : (
        <EmptyState title="Escribe el nombre de un anime para buscarlo" />
      )}
    </section>
  )
}
