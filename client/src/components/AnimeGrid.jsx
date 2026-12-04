import { Link } from 'react-router'
import { useI18n } from '../context/LanguageContext.jsx'
import { formatEpisodes, formatScore, formatType } from '../lib/format.js'
import { displayTitle } from '../lib/titles.js'
import AiringBadge from './AiringBadge.jsx'
import OriginalTitle from './OriginalTitle.jsx'

function AnimeCard({ anime }) {
  const { t, lang } = useI18n()
  const score = formatScore(anime.score, lang)
  const meta = [formatType(anime.type, lang), formatEpisodes(anime.episodes, lang)].filter(Boolean).join(' · ')
  return (
    <Link to={`/anime/${anime.malId}`} className="anime-card">
      <div className="anime-card-cover">
        {anime.imageUrl ? (
          <img src={anime.imageUrl} alt="" loading="lazy" width="225" height="320" />
        ) : (
          <span className="cover-placeholder" aria-hidden="true">{t('common.noImage')}</span>
        )}
        {anime.score != null && (
          <span className="anime-card-score" role="img" aria-label={t('anime.score', { score })}>
            ★ {score}
          </span>
        )}
      </div>
      <p className="anime-card-title">{displayTitle(anime)}</p>
      <OriginalTitle anime={anime} />
      <p className="anime-card-meta">{meta}</p>
      <AiringBadge status={anime.airingStatus} />
    </Link>
  )
}

export default function AnimeGrid({ items }) {
  return (
    <ul className="anime-grid">
      {items.map((anime) => (
        <li key={anime.malId}>
          <AnimeCard anime={anime} />
        </li>
      ))}
    </ul>
  )
}
