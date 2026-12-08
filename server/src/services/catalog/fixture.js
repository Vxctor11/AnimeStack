// Proveedor de prueba para el E2E (CATALOG_PROVIDER=fixture): datos locales, sin red.
// Mismo modelo que Jikan y RapidAPI. Sin imágenes ni tráiler para que el navegador
// tampoco salga a internet. config.js no deja usarlo en producción.
import { HttpError } from '../../errors.js';
import { streamingFromExternalLinks } from './http.js';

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
    externalLinks: [
      { site: 'Crunchyroll', url: 'https://www.crunchyroll.com/series/GYQ4MW246/cowboy-bebop', type: 'STREAMING', isDisabled: false, color: '#F47521' },
      { site: 'Netflix', url: 'https://www.netflix.com/title/80001', type: 'STREAMING', isDisabled: false, color: '#E50914' },
      // Se descartan: no es https, está desactivado y no es de streaming.
      { site: 'Sitio inseguro', url: 'http://example.com/bebop', type: 'STREAMING', isDisabled: false, color: null },
      { site: 'Sitio caído', url: 'https://example.com/bebop', type: 'STREAMING', isDisabled: true, color: '#112233' },
      { site: 'Official Site', url: 'https://example.com/info', type: 'INFO', isDisabled: false, color: null },
    ],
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
    externalLinks: [{ site: 'Crunchyroll', url: 'https://www.crunchyroll.com/series/GRMG8ZQZR/one-piece', type: 'STREAMING', isDisabled: false, color: '#F47521' }],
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

// Animes que solo aparecen como recomendaciones (no salen en temporada, top ni búsqueda, para no
// cambiar lo que ya ve el E2E), pero sí tienen ficha. El 99001 es para adultos: nunca se recomienda.
const EXTRA = [
  { malId: 9253, title: 'Steins;Gate', titleEnglish: 'Steins;Gate', episodes: 24, score: 9.07, year: 2011, genres: ['Drama', 'Sci-Fi', 'Suspense'] },
  { malId: 11061, title: 'Hunter x Hunter (2011)', titleEnglish: 'Hunter x Hunter', episodes: 148, score: 9.03, year: 2011, genres: ['Action', 'Adventure', 'Fantasy'] },
  { malId: 1535, title: 'Death Note', titleEnglish: 'Death Note', episodes: 37, score: 8.62, year: 2006, genres: ['Mystery', 'Supernatural', 'Suspense'] },
  { malId: 30, title: 'Neon Genesis Evangelion', titleEnglish: 'Neon Genesis Evangelion', episodes: 26, score: 8.36, year: 1995, genres: ['Action', 'Sci-Fi', 'Drama'] },
  { malId: 99001, title: 'Fixture Adult', titleEnglish: null, episodes: 12, score: 7, year: 2020, genres: ['Hentai'], adult: true },
].map((a) => ({
  ...base,
  ...a,
  airing: false,
  airingStatus: 'finished',
  synopsis: 'Anime de prueba.',
  status: 'Finished Airing',
  season: 'spring',
  rank: null,
  scoredBy: null,
}));

// Recomendaciones fijas por semilla (C-15): [malId recomendado, votos]. Las semillas 1, 21 y 5114
// se solapan (9253 y 11061 salen en varias); la de 1 incluye al 21, que el usuario de prueba ya
// tiene en su lista, y al 99001 (adulto), que se descarta.
const RECOMMENDATIONS = {
  1: [[9253, 80], [21, 70], [1535, 40], [99001, 95]],
  21: [[11061, 90], [9253, 60], [5114, 30]],
  5114: [[11061, 70], [9253, 50], [30, 20]],
};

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
  const anime = [...ANIME, ...EXTRA.filter((a) => !a.adult)].find((a) => a.malId === malId);
  if (!anime) throw new HttpError(404, 'catalog.notFound');
  const { externalLinks, adult: _adult, ...detail } = anime;
  // Con las mismas reglas que AniList (C-17): solo STREAMING, activos y https.
  return { ...detail, genres: [...anime.genres], streaming: streamingFromExternalLinks(externalLinks) };
}

export function createFixtureProvider() {
  return {
    name: 'fixture',
    // Con géneros, el anime tiene que tener todos (como genre_in de AniList).
    async search(q, page = 1, genres = []) {
      const query = (q ?? '').trim().toLowerCase();
      const wanted = (genres ?? []).map((g) => g.toLowerCase());
      return toPage(
        ANIME.filter(
          (a) => a.title.toLowerCase().includes(query) && wanted.every((g) => a.genres.some((have) => have.toLowerCase() === g)),
        ),
        page,
      );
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
    // Recomendaciones (C-15): Map<malId, [{ rating, anime }]>. Una semilla desconocida no tiene ninguna.
    async recommendations(malIds) {
      const everyone = [...ANIME, ...EXTRA];
      const result = new Map();
      for (const id of new Set(malIds)) {
        const recs = [];
        for (const [recId, rating] of RECOMMENDATIONS[id] ?? []) {
          const anime = everyone.find((a) => a.malId === recId);
          // Igual que con AniList: sin adultos y sin votos netos positivos.
          if (!anime || anime.adult || !(rating > 0)) continue;
          recs.push({ rating, anime: { ...toSummary(anime), genres: [...anime.genres] } });
        }
        result.set(id, recs);
      }
      return result;
    },
    clearCache() {},
    // Sin noticias propias, y así tampoco se descarga el RSS de ANN para un anime.
    async animeNews(malId) {
      find(malId);
      return [];
    },
  };
}
