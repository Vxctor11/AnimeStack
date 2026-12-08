// Proveedor alternativo: API "MyAnimeList" (myanimelist5) de RapidAPI.
// Requiere RAPIDAPI_KEY. El plan gratis da ~250 peticiones al mes, por eso la caché
// usa el máximo permitido (30 min) y no se reintenta si la cuota está agotada.
// No ofrece noticias por anime: esas salen del RSS de ANN (ver services/news.js).
import { HttpError } from '../../errors.js';
import { createCache } from '../cache.js';
import { airingStatusFrom, createHttpClient, dedupeById, youtubeIdFromUrl } from './http.js';
import { TTL } from './ttl.js';

const MAX_TTL = Math.max(...Object.values(TTL));

const TYPES = { tv: 'TV', movie: 'Movie', ova: 'OVA', ona: 'ONA', special: 'Special', tv_special: 'TV Special', music: 'Music', cm: 'CM', pv: 'PV' };
const STATUSES = { finished_airing: 'Finished Airing', currently_airing: 'Currently Airing', not_yet_aired: 'Not yet aired' };
const AIRING_STATUSES = { currently_airing: 'airing', finished_airing: 'finished', not_yet_aired: 'upcoming' };

// "spring 2009" → { season: 'spring', year: 2009 }
function parseSeason(text) {
  const match = /^(winter|spring|summer|fall)\s+(\d{4})$/.exec(text || '');
  return match ? { season: match[1], year: Number(match[2]) } : { season: null, year: null };
}

export function currentSeason(date = new Date()) {
  const seasons = ['winter', 'spring', 'summer', 'fall'];
  return { season: seasons[Math.floor(date.getUTCMonth() / 3)], year: date.getUTCFullYear() };
}

export function toAnimeSummary(a) {
  const { year } = parseSeason(a.season);
  return {
    malId: a.anime_id,
    title: a.title,
    titleEnglish: a.title_english || null,
    imageUrl: a.image || null,
    type: TYPES[a.type] ?? a.type ?? null,
    episodes: a.episodes || null, // 0 = desconocido (en emisión)
    score: a.score ?? null,
    year: year ?? (a.start_date ? Number(a.start_date.slice(0, 4)) : null),
    airing: a.status === 'currently_airing',
    airingStatus: airingStatusFrom(AIRING_STATUSES, a.status),
  };
}

export function toAnimeDetail(a) {
  const trailer = (a.videos ?? []).map((v) => youtubeIdFromUrl(v.url)).find(Boolean) ?? null;
  return {
    ...toAnimeSummary(a),
    synopsis: a.synopsis ?? null,
    genres: a.genres ?? [],
    status: STATUSES[a.status] ?? a.status ?? null,
    season: parseSeason(a.season).season,
    durationMinutes: a.episode_duration_minutes || null,
    rank: a.rank ?? null,
    scoredBy: a.scored_by ?? null,
    trailerYoutubeId: trailer,
    streaming: [], // myanimelist5 no lo da (C-17)
  };
}

// Como MyAnimeList: primero los estrenos de esta temporada y después los que continúan
// (One Piece, Conan…). Dentro de cada grupo se mantiene el orden por popularidad.
function newThisSeasonFirst(list, season, year) {
  const isNew = (a) => a.season === `${season} ${year}`;
  const all = list ?? [];
  return [...all.filter(isNew), ...all.filter((a) => !isNew(a))];
}

// Paridad con sfw=true de Jikan: fuera el contenido para adultos.
const sfw = (list) => (list ?? []).filter((a) => !a.nsfw);

function toPage(list, json, page) {
  return {
    items: dedupeById(sfw(list).map(toAnimeSummary)),
    pagination: { page, lastPage: null, hasNextPage: Boolean(json.has_next_page) },
  };
}

export function createRapidApiProvider({ host, key, fetchImpl, sleep, now } = {}) {
  if (!key || !host) throw new Error('Faltan RAPIDAPI_HOST o RAPIDAPI_KEY en server/.env para usar CATALOG_PROVIDER=rapidapi');

  const cache = createCache({ maxEntries: 500, now });
  const request = createHttpClient({
    baseUrl: `https://${host}/api/myanimelist/v1`,
    headers: { 'x-rapidapi-host': host, 'x-rapidapi-key': key },
    minIntervalMs: 1000,
    maxPerWindow: 30,
    isQuotaExhausted: (res) => res.status === 429 && res.headers?.get?.('x-ratelimit-requests-remaining') === '0',
    fetchImpl,
    sleep,
    now,
  });
  const qs = (params) => new URLSearchParams(params).toString();

  return {
    name: 'rapidapi',
    search(q, page = 1, genres = []) {
      // No filtran por género (C-16): lo dice la API en vez de devolver resultados que no son.
      if (genres?.length) throw new HttpError(501, 'search.genresUnavailable');
      const query = q.trim();
      return cache.getOrLoad(`search:${query.toLowerCase()}:${page}`, MAX_TTL, async () => {
        try {
          const json = await request(`/search/anime?${qs({ query, page })}`);
          return toPage(json.results, json, page);
        } catch (err) {
          // Esta API responde 404 cuando la búsqueda no tiene resultados: es una lista vacía.
          if (err.status === 404) return { items: [], pagination: { page, lastPage: page, hasNextPage: false } };
          throw err;
        }
      });
    },
    seasonNow(page = 1) {
      const { season, year } = currentSeason(new Date(now ? now() : Date.now()));
      return cache.getOrLoad(`season:${year}:${season}:${page}`, MAX_TTL, async () => {
        const json = await request(`/anime/seasonal?${qs({ season, year, page })}`);
        return toPage(newThisSeasonFirst(json.anime, season, year), json, page);
      });
    },
    top(page = 1) {
      return cache.getOrLoad(`top:${page}`, MAX_TTL, async () => {
        const json = await request(`/anime/ranking?${qs({ type: 'all', page })}`);
        return toPage(json.ranking, json, page);
      });
    },
    detail(malId) {
      return cache.getOrLoad(`detail:${malId}`, MAX_TTL, async () => {
        const json = await request(`/anime/details?${qs({ anime_id: malId })}`);
        if (!json?.anime_id) throw new HttpError(404, 'catalog.notFound');
        return toAnimeDetail(json);
      });
    },
    // Sin animeNews: el servicio de noticias usa el RSS de ANN filtrado por título.
  };
}
