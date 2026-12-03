import { useSearchParams } from 'react-router'
import CatalogResults from '../components/CatalogResults.jsx'
import LatestNews from '../components/LatestNews.jsx'
import SearchBar from '../components/SearchBar.jsx'
import Tabs from '../components/Tabs.jsx'

const VIEWS = {
  temporada: { endpoint: '/anime/season', label: 'Del momento' },
  top: { endpoint: '/anime/top', label: 'Top de siempre' },
}

// Pantalla principal: animes del momento y, a un costado, las últimas noticias.
export default function ExplorePage() {
  const [params] = useSearchParams()
  const viewId = VIEWS[params.get('vista')] ? params.get('vista') : 'temporada'
  const view = VIEWS[viewId]

  return (
    <div className="page home">
      <div className="home-main">
        <h1>{viewId === 'temporada' ? 'Animes del momento' : 'Los mejores animes'}</h1>
        <p className="muted home-subtitle">
          {viewId === 'temporada'
            ? 'Lo que se está emitiendo esta temporada.'
            : 'Los mejor puntuados en MyAnimeList.'}
        </p>
        <SearchBar />
        <Tabs
          label="Secciones del catálogo"
          current={viewId}
          tabs={Object.entries(VIEWS).map(([id, v]) => ({ id, label: v.label, to: id === 'temporada' ? '/' : `/?vista=${id}` }))}
        />
        {/* key: al cambiar de pestaña se reinicia el componente */}
        <CatalogResults
          key={viewId}
          endpoint={view.endpoint}
          emptyTitle="No hay animes que mostrar"
          emptyText="El catálogo no devolvió resultados para esta sección."
        />
      </div>
      <LatestNews />
    </div>
  )
}
