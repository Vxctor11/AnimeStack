// Proveedor de prueba para el E2E (CATALOG_PROVIDER=fixture): datos locales, sin red.
// Mismo modelo que Jikan y RapidAPI. Sin imágenes ni tráiler para que el navegador
// tampoco salga a internet. config.js no deja usarlo en producción.
import { HttpError } from '../../errors.js';

const base = { imageUrl: null, type: 'TV', durationMinutes: 24, trailerYoutubeId: null };

const ANIME = [
  {
    ...base,
    malId: 1,
    title: 'Cowboy Bebop',
    titleEnglish: 'Cowboy Bebop',
    episodes: 26,
    score: 8.75,
    year: 1998,
    airing: false,
    airingStatus: 'finished',
    synopsis: 'Cazarrecompensas a bordo de la nave Bebop.',
    genres: ['Action', 'Award Winning', 'Sci-Fi'],
    status: 'Finished Airing',
    season: 'spring',
    rank: 46,
    scoredBy: 1000000,
  },
  {
    ...base,
    malId: 21,
    title: 'One Piece',
    titleEnglish: 'One Piece',
    episodes: null, // en emisión: total desconocido
    score: 8.72,
    year: 1999,
    airing: true,
    airingStatus: 'airing',
    synopsis: 'Luffy busca el tesoro One Piece.',
    genres: ['Action', 'Adventure', 'Fantasy'],
    status: 'Currently Airing',
    season: 'fall',
    rank: 55,
    scoredBy: 1400000,
  },
  {
    ...base,
    malId: 5114,
    title: 'Fullmetal Alchemist: Brotherhood',
    // Distinto de title a propósito: así el E2E ve el subtítulo.
    titleEnglish: 'The Alchemist of Steel: Brotherhood',
    episodes: 64,
    score: 9.1,
    year: 2009,
    airing: false,
    airingStatus: 'upcoming', // para que haya uno de cada estado
    synopsis: 'Dos hermanos buscan la piedra filosofal.',
    genres: ['Action', 'Adventure', 'Drama'],
    status: 'Not yet aired',
    season: 'spring',
    rank: 1,
    scoredBy: 2000000,
  },
];

const toSummary = ({ malId, title, titleEnglish, imageUrl, type, episodes, score, year, airing, airingStatus }) => ({
  malId,
  title,
  titleEnglish,
  imageUrl,
  type,
  episodes,
  score,
  year,
  airing,
  airingStatus,
});

// Todo cabe en una página.
const toPage = (list, page) => ({
  items: page === 1 ? list.map(toSummary) : [],
  pagination: { page, lastPage: 1, hasNextPage: false },
});

function find(malId) {
  const anime = ANIME.find((a) => a.malId === malId);
  if (!anime) throw new HttpError(404, 'catalog.notFound');
  return { ...anime, genres: [...anime.genres] };
}

export function createFixtureProvider() {
  return {
    name: 'fixture',
    async search(q, page = 1) {
      const query = q.trim().toLowerCase();
      return toPage(ANIME.filter((a) => a.title.toLowerCase().includes(query)), page);
    },
    async seasonNow(page = 1) {
      return toPage(ANIME, page);
    },
    async top(page = 1) {
      return toPage(ANIME, page);
    },
    async detail(malId) {
      return find(malId);
    },
    // Sin noticias propias, y así tampoco se descarga el RSS de ANN para un anime.
    async animeNews(malId) {
      find(malId);
      return [];
    },
  };
}
