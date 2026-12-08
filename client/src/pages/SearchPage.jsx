import { Link, useSearchParams } from 'react-router'
import CatalogResults from '../components/CatalogResults.jsx'
import { EmptyState } from '../components/Feedback.jsx'
import SearchBar from '../components/SearchBar.jsx'
import { useT } from '../context/LanguageContext.jsx'
import { parseGenres, searchPath } from '../lib/genres.js'

export default function SearchPage() {
  const t = useT()
  const [params] = useSearchParams()
  const q = (params.get('q') ?? '').trim()
  const genres = parseGenres(params.get('generos'))
  const genresKey = genres.join(',')
  const hasGenres = genres.length > 0

  let subtitle = null
  if (q && hasGenres) subtitle = t('search.resultsForWithGenres', { query: q, genres: genres.join(' + ') })
  else if (q) subtitle = t('search.resultsFor', { query: q })
  else if (hasGenres) subtitle = t('search.animesOf', { genres: genres.join(' + ') })

  const endpoint = `/anime/search?${[q && `q=${encodeURIComponent(q)}`, hasGenres && `genres=${genres.map(encodeURIComponent).join(',')}`]
    .filter(Boolean)
    .join('&')}`

  return (
    <section className="page">
      <h1>{t('search.title')}</h1>
      <SearchBar key={`${q}|${genresKey}`} initialQuery={q} initialGenres={genres} />
      {q || hasGenres ? (
        <>
          {hasGenres && (
            <ul className="active-genres" aria-label={t('search.activeGenres')}>
              {genres.map((genre) => (
                <li key={genre} className="active-genre">
                  <span>{genre}</span>
                  <Link to={searchPath(q, genres.filter((g) => g !== genre))} aria-label={t('search.removeGenre', { genre })} replace>
                    <span aria-hidden="true">×</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <p className="muted">{subtitle}</p>
          <CatalogResults
            key={`${q}|${genresKey}`}
            endpoint={endpoint}
            emptyTitle={t('search.noResults')}
            emptyText={hasGenres ? t('search.noResultsGenres') : t('search.tip')}
            unavailableText={hasGenres ? t('search.genresUnavailable') : undefined}
          />
        </>
      ) : (
        <EmptyState title={t('search.prompt')} />
      )}
    </section>
  )
}
