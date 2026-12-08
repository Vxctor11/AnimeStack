import { Link, useParams } from 'react-router'
import AiringBadge from '../components/AiringBadge.jsx'
import { EmptyState, ErrorMessage } from '../components/Feedback.jsx'
import { AnimeDetailSkeleton } from '../components/Skeletons.jsx'
import GuestListCard from '../components/GuestListCard.jsx'
import ListControls from '../components/ListControls.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useI18n } from '../context/LanguageContext.jsx'
import { useApi } from '../hooks/useApi.js'
import WhereToWatch from '../components/WhereToWatch.jsx'
import AnimeNews from '../components/AnimeNews.jsx'
import { formatDuration, formatScore, formatSeason, formatType } from '../lib/format.js'
import { displayTitle, originalTitle } from '../lib/titles.js'

export default function AnimePage() {
  const { malId } = useParams()
  const { t, lang } = useI18n()
  const { user } = useAuth()
  const validId = /^\d{1,9}$/.test(malId)
  const { data, error, loading, reload } = useApi(validId ? `/anime/${malId}` : null)

  if (!validId || error?.status === 404) {
    return (
      <section className="page">
        <EmptyState title={t('detail.notFound')}>
          <Link to="/">{t('detail.back')}</Link>
        </EmptyState>
      </section>
    )
  }
  if (loading) return <AnimeDetailSkeleton text={t('detail.loading')} />
  if (error) return <ErrorMessage message={error.message} onRetry={reload} />

  const { anime } = data
  const facts = [
    [t('detail.type'), formatType(anime.type, lang)],
    [t('detail.episodes'), anime.episodes ?? t('detail.unknown')],
    [t('detail.season'), formatSeason(anime.season, anime.year, lang)],
    [t('detail.duration'), formatDuration(anime.durationMinutes, lang)],
    [t('detail.rank'), anime.rank ? `#${anime.rank}` : null],
  ].filter(([, value]) => value != null && value !== '')

  return (
    <article className="page anime-detail">
      {/* Solo se ve en oscuro: la portada desenfocada detrás de la cabecera (decorativa) */}
      {anime.imageUrl && (
        <div className="anime-backdrop" aria-hidden="true">
          <img src={anime.imageUrl} alt="" />
        </div>
      )}

      <div className="anime-detail-cover">
        {anime.imageUrl ? (
          <img src={anime.imageUrl} alt={t('detail.cover', { title: displayTitle(anime) })} width="225" height="320" />
        ) : (
          <span className="cover-placeholder">{t('common.noImage')}</span>
        )}
      </div>

      <div className="anime-detail-main">
        <h1>{displayTitle(anime)}</h1>
        {originalTitle(anime) && <p className="muted">{originalTitle(anime)}</p>}
        <AiringBadge status={anime.airingStatus} />

        {anime.genres.length > 0 && (
          <ul className="genre-list" aria-label={t('detail.genres')}>
            {anime.genres.map((g) => (
              <li key={g}>{g}</li>
            ))}
          </ul>
        )}
      </div>

      <div className="anime-mal block">
        <p className="anime-mal-key">{t('detail.onMal')}</p>
        {anime.score != null ? (
          <p className="anime-mal-score">★ {formatScore(anime.score, lang)}</p>
        ) : (
          <p className="anime-mal-meta">{t('detail.noScore')}</p>
        )}
        {facts.length > 0 && (
          <>
            <h2>{t('detail.facts')}</h2>
            <dl className="facts">
              {facts.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </>
        )}
        <WhereToWatch streaming={anime.streaming} />
      </div>

      {user ? <ListControls malId={anime.malId} /> : <GuestListCard />}

      <section>
        <h2>{t('detail.synopsis')}</h2>
        {anime.synopsis ? (
          <p className="synopsis">{anime.synopsis}</p>
        ) : (
          <p className="muted">{t('detail.noSynopsis')}</p>
        )}
        <p className="muted small">{t('detail.synopsisSource')}</p>
      </section>

      <section>
        <h2>{t('detail.trailer')}</h2>
        {anime.trailerYoutubeId ? (
          <div className="trailer">
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${anime.trailerYoutubeId}`}
              title={t('detail.trailerOf', { title: displayTitle(anime) })}
              loading="lazy"
              allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        ) : (
          <p className="muted">{t('detail.noTrailer')}</p>
        )}
      </section>

      <AnimeNews malId={anime.malId} />
    </article>
  )
}
