import { useSearchParams } from 'react-router'
import CatalogResults from '../components/CatalogResults.jsx'
import LatestNews from '../components/LatestNews.jsx'
import Recommendations from '../components/Recommendations.jsx'
import SearchBar from '../components/SearchBar.jsx'
import Tabs from '../components/Tabs.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useT } from '../context/LanguageContext.jsx'
import { browseEndpoint, hasBrowseFilters, parseBrowse, searchString, withFilters } from '../lib/browse.js'

// El Catálogo (C-18) es la pestaña por defecto; «Para ti» (recomendaciones, C-15) solo existe con sesión.
const VIEWS = {
  catalogo: { label: 'explore.catalog', title: 'explore.catalogTitle', subtitle: 'explore.catalogSubtitle', to: '/' },
  'para-ti': { label: 'explore.forYou', title: 'explore.forYou', subtitle: 'explore.forYouSubtitle', to: '/?vista=para-ti', needsUser: true },
  temporada: { endpoint: '/anime/season', label: 'explore.season', title: 'explore.seasonTitle', subtitle: 'explore.seasonSubtitle', to: '/?vista=temporada' },
  top: { endpoint: '/anime/top', label: 'explore.top', title: 'explore.topTitle', subtitle: 'explore.topSubtitle', to: '/?vista=top' },
}

// Pantalla principal: catálogo, temporada y top y, a un costado, las últimas noticias.
export default function ExplorePage() {
  const t = useT()
  const { user } = useAuth()
  const [params, setParams] = useSearchParams()
  // Las pestañas disponibles; sin sesión, «?vista=para-ti» muestra el Catálogo.
  const views = Object.entries(VIEWS).filter(([, v]) => user || !v.needsUser)
  const requested = params.get('vista')
  const viewId = views.some(([id]) => id === requested) ? requested : 'catalogo'
  const view = VIEWS[viewId]
  const isCatalog = viewId === 'catalogo'
  const filters = parseBrowse(params)
  const filtersKey = JSON.stringify(filters)
  const clearFilters = () => setParams(searchString(withFilters(params, { generos: [] })))

  return (
    <div className="page home">
      <div className="home-main">
        <h1>{t(view.title)}</h1>
        <p className="muted home-subtitle">{t(view.subtitle)}</p>
        <SearchBar genreMode="filter" />
        <Tabs
          label={t('explore.sections')}
          current={viewId}
          tabs={views.map(([id, v]) => ({ id, label: t(v.label), to: v.to }))}
        />
        {/* key: al cambiar de pestaña o de filtros se reinicia el componente (y vuelve a la página 1) */}
        {viewId === 'para-ti' ? (
          <Recommendations />
        ) : isCatalog ? (
          <CatalogResults
            key={`catalogo|${filtersKey}`}
            endpoint={browseEndpoint(filters)}
            emptyTitle={t(hasBrowseFilters(filters) ? 'filters.empty' : 'explore.emptyTitle')}
            emptyText={hasBrowseFilters(filters) ? undefined : t('explore.emptyText')}
            emptyAction={
              hasBrowseFilters(filters) ? (
                <button type="button" className="btn btn-secondary" onClick={clearFilters}>
                  {t('filters.clear')}
                </button>
              ) : undefined
            }
            unavailableText={t('filters.unavailable')}
          />
        ) : (
          <CatalogResults key={viewId} endpoint={view.endpoint} emptyTitle={t('explore.emptyTitle')} emptyText={t('explore.emptyText')} />
        )}
      </div>
      <LatestNews />
    </div>
  )
}
