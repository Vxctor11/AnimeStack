import { useSearchParams } from 'react-router'
import CatalogResults from '../components/CatalogResults.jsx'
import LatestNews from '../components/LatestNews.jsx'
import Recommendations from '../components/Recommendations.jsx'
import SearchBar from '../components/SearchBar.jsx'
import Tabs from '../components/Tabs.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useT } from '../context/LanguageContext.jsx'

const VIEWS = {
  temporada: { endpoint: '/anime/season', label: 'explore.season', title: 'explore.seasonTitle', subtitle: 'explore.seasonSubtitle' },
  top: { endpoint: '/anime/top', label: 'explore.top', title: 'explore.topTitle', subtitle: 'explore.topSubtitle' },
}

// Pantalla principal: animes del momento y, a un costado, las últimas noticias.
export default function ExplorePage() {
  const t = useT()
  const { user } = useAuth()
  const [params] = useSearchParams()
  const viewId = VIEWS[params.get('vista')] ? params.get('vista') : 'temporada'
  const view = VIEWS[viewId]

  return (
    <div className="page home">
      <div className="home-main">
        <h1>{t(view.title)}</h1>
        <p className="muted home-subtitle">{t(view.subtitle)}</p>
        <SearchBar />
        {/* Solo con sesión: el visitante no pide nada a /api/me/* */}
        {user && <Recommendations />}
        <Tabs
          label={t('explore.sections')}
          current={viewId}
          tabs={Object.entries(VIEWS).map(([id, v]) => ({ id, label: t(v.label), to: id === 'temporada' ? '/' : `/?vista=${id}` }))}
        />
        {/* key: al cambiar de pestaña se reinicia el componente */}
        <CatalogResults key={viewId} endpoint={view.endpoint} emptyTitle={t('explore.emptyTitle')} emptyText={t('explore.emptyText')} />
      </div>
      <LatestNews />
    </div>
  )
}
