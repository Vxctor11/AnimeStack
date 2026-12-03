// Anime con la forma de la respuesta de Jikan v4 (/anime/{id}/full).
export function animeFixture(overrides = {}) {
  return {
    mal_id: 5114,
    title: 'Fullmetal Alchemist: Brotherhood',
    title_english: 'Fullmetal Alchemist: Brotherhood',
    images: {
      jpg: { image_url: 'https://cdn.myanimelist.net/images/anime/1208/94745.jpg' },
      webp: {
        image_url: 'https://cdn.myanimelist.net/images/anime/1208/94745.webp',
        large_image_url: 'https://cdn.myanimelist.net/images/anime/1208/94745l.webp',
      },
    },
    trailer: { youtube_id: '--IcmZkvL0Q', url: 'https://www.youtube.com/watch?v=--IcmZkvL0Q', embed_url: null },
    type: 'TV',
    episodes: 64,
    status: 'Finished Airing',
    airing: false,
    score: 9.1,
    scored_by: 2000000,
    rank: 1,
    synopsis: 'Dos hermanos buscan la piedra filosofal.',
    season: 'spring',
    year: 2009,
    duration: '24 min per ep',
    genres: [{ name: 'Action' }, { name: 'Adventure' }, { name: 'Drama' }],
    ...overrides,
  };
}

// Lo que devuelve jikan.detail() ya normalizado (para simular el servicio).
export function animeDetail(overrides = {}) {
  return {
    malId: 5114,
    title: 'Fullmetal Alchemist: Brotherhood',
    titleEnglish: null,
    imageUrl: 'https://cdn.myanimelist.net/images/anime/1208/94745l.webp',
    type: 'TV',
    episodes: 64,
    score: 9.1,
    year: 2009,
    airing: false,
    synopsis: '…',
    genres: ['Action', 'Adventure', 'Drama'],
    status: 'Finished Airing',
    season: 'spring',
    durationMinutes: 24,
    rank: 1,
    scoredBy: 1,
    trailerYoutubeId: null,
    ...overrides,
  };
}
