import { Link, useParams } from 'react-router'
import { EmptyState, ErrorMessage, Loader } from '../components/Feedback.jsx'
import ListControls from '../components/ListControls.jsx'
import { useI18n } from '../context/LanguageContext.jsx'
import { useApi } from '../hooks/useApi.js'
import AnimeNews from '../components/AnimeNews.jsx'
import { formatAiring, formatDuration, formatEpisodes, formatScore, formatSeason, formatType } from '../lib/format.js'
import { displayTitle, originalTitle } from '../lib/titles.js'

export default function AnimePage() {
  const { malId } = useParams()
  const { lang } = useI18n()
  const validId = /^\d{1,9}$/.test(malId)
  const { data, error, loading, reload } = useApi(validId ? `/anime/${malId}` : null)

  if (!validId || error?.status === 404) {
    return (
      <section className="page">
        <EmptyState title="No encontramos ese anime">
          <Link to="/">Volver a Explorar</Link>
        </EmptyState>
      </section>
    )
  }
  if (loading) return <Loader text="Cargando ficha…" />
  if (error) return <ErrorMessage message={error.message} onRetry={reload} />

  const { anime } = data
  const facts = [
    ['Tipo', formatType(anime.type)],
    ['Episodios', anime.episodes ?? 'Desconocido'],
    ['Estado', formatAiring(anime.status)],
    ['Temporada', formatSeason(anime.season, anime.year)],
    ['Duración', formatDuration(anime.durationMinutes)],
    ['Ranking', anime.rank ? `#${anime.rank}` : null],
  ].filter(([, value]) => value != null && value !== '')

  return (
    <article className="page anime-detail">
      <div className="anime-detail-cover">
        {anime.imageUrl ? (
          <img src={anime.imageUrl} alt={`Portada de ${displayTitle(anime)}`} width="225" height="320" />
        ) : (
          <span className="cover-placeholder">Sin imagen</span>
        )}
      </div>

      <div className="anime-detail-main">
        <h1>{displayTitle(anime)}</h1>
        {originalTitle(anime) && <p className="muted">{originalTitle(anime)}</p>}

        <p className="anime-detail-score">
          {anime.score != null ? (
            <>
              <strong>★ {formatScore(anime.score, lang)}</strong>
              <span className="muted"> en MyAnimeList · {formatEpisodes(anime.episodes)}</span>
            </>
          ) : (
            <span className="muted">Sin puntuación todavía · {formatEpisodes(anime.episodes)}</span>
          )}
        </p>

        {anime.genres.length > 0 && (
          <ul className="genre-list" aria-label="Géneros">
            {anime.genres.map((g) => (
              <li key={g}>{g}</li>
            ))}
          </ul>
        )}

        <ListControls malId={anime.malId} />

        <section>
          <h2>Sinopsis</h2>
          {anime.synopsis ? (
            <p className="synopsis">{anime.synopsis}</p>
          ) : (
            <p className="muted">Este anime todavía no tiene sinopsis.</p>
          )}
          <p className="muted small">Sinopsis original de MyAnimeList (en inglés).</p>
        </section>

        {facts.length > 0 && (
          <section>
            <h2>Datos</h2>
            <dl className="facts">
              {facts.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}

        <section>
          <h2>Tráiler</h2>
          {anime.trailerYoutubeId ? (
            <div className="trailer">
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${anime.trailerYoutubeId}`}
                title={`Tráiler de ${displayTitle(anime)}`}
                loading="lazy"
                allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          ) : (
            <p className="muted">Este anime no tiene tráiler disponible.</p>
          )}
        </section>

        <AnimeNews malId={anime.malId} />
      </div>
    </article>
  )
}
