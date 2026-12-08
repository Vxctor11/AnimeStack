import AnimeCard from './AnimeCard.jsx'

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
