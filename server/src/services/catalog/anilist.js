// Proveedor del catálogo: AniList (GraphQL, gratis y sin clave), https://graphql.anilist.co.
// Permite 30 consultas por minuto y no tiene cupo mensual. La app sigue usando el id de MyAnimeList:
// se pide `idMal` y se descartan los resultados que no lo tienen. Las consultas son texto fijo; lo que
// escribe el usuario va solo en `variables`. Sin noticias por anime: salen del RSS de ANN.
import { HttpError } from '../../errors.js';
import { createCache } from '../cache.js';
import { airingStatusFrom, createHttpClient, dedupeById, safeUrl, streamingFromExternalLinks } from './http.js';
import { TTL } from './ttl.js';

const MAX_TTL = Math.max(...Object.values(TTL));
const PER_PAGE = 24;
const REC_TTL = 24 * 60 * 60 * 1000; // recomendaciones por semilla: 24 h, compartidas entre usuarios
const REC_BATCH = 10; // semillas por consulta
const REC_PER_SEED = 10;

// Mismos textos que muestran los otros proveedores.
const TYPES = { TV: 'TV', TV_SHORT: 'TV', MOVIE: 'Movie', OVA: 'OVA', ONA: 'ONA', SPECIAL: 'Special', MUSIC: 'Music' };
const STATUSES = {
  RELEASING: 'Currently Airing',
  HIATUS: 'Currently Airing',
  FINISHED: 'Finished Airing',
  CANCELLED: 'Finished Airing',
  NOT_YET_RELEASED: 'Not yet aired',
};
const AIRING_STATUSES = { RELEASING: 'airing', HIATUS: 'airing', FINISHED: 'finished', CANCELLED: 'finished', NOT_YET_RELEASED: 'upcoming' };

const SUMMARY_FIELDS = `
  idMal
  title { romaji english }
  coverImage { large }
  format
  episodes
  averageScore
  seasonYear
  startDate { year }
  status`;

const DETAIL_FIELDS = `${SUMMARY_FIELDS}
  description(asHtml: false)
  genres
  season
  duration
  rankings { rank type allTime }
  trailer { id site }
  externalLinks { site url type isDisabled color }`;

const LIST_ARGS = 'type: ANIME, isAdult: false';

// Con varios géneros, genre_in devuelve los animes que tienen todos. Lo que falte (q o genres) va como
// null y AniList ignora ese argumento; el orden es una variable: SEARCH_MATCH con q, si no popularidad.
const SEARCH_QUERY = `query ($page: Int, $q: String, $genres: [String], $sort: [MediaSort]) {
  Page(page: $page, perPage: ${PER_PAGE}) {
    pageInfo { hasNextPage }
    media(search: $q, genre_in: $genres, ${LIST_ARGS}, sort: $sort) {${SUMMARY_FIELDS}
    }
  }
}`;

// Catálogo con filtros y orden (C-18). Lo que no se filtra NO se manda en `variables`: en AniList un
// null en format, status o startDate_like no se ignora (filtra por «sin valor» o da 400), pero una
// variable ausente sí deja el argumento sin usar.
const BROWSE_QUERY = `query ($page: Int, $genres: [String], $format: MediaFormat, $status: MediaStatus, $statusNot: MediaStatus, $startDate: String, $startAfter: FuzzyDateInt, $sort: [MediaSort]) {
  Page(page: $page, perPage: ${PER_PAGE}) {
    pageInfo { hasNextPage }
    media(genre_in: $genres, format: $format, status: $status, status_not: $statusNot, startDate_like: $startDate, startDate_greater: $startAfter, ${LIST_ARGS}, sort: $sort) {${SUMMARY_FIELDS}
    }
  }
}`;

const BROWSE_SORTS = { popularity: 'POPULARITY_DESC', score: 'SCORE_DESC', recent: 'START_DATE_DESC', title: 'TITLE_ROMAJI' };
const BROWSE_FORMATS = { tv: 'TV', movie: 'MOVIE', ova: 'OVA', ona: 'ONA', special: 'SPECIAL' };
const BROWSE_STATUSES = { airing: 'RELEASING', finished: 'FINISHED', upcoming: 'NOT_YET_RELEASED' };

// Filtros normalizados → variables de AniList. Con sort=recent no salen los animes sin fecha de inicio
// (AniList los pone primero al ordenar por fecha descendente) y, sin status, tampoco lo no estrenado,
// para que no salgan primero anuncios con fechas lejanas.
export function browseVariables({ sort = 'popularity', genres = [], format, status, year } = {}, page = 1) {
  const picked = [...new Set(genres)].sort();
  const recent = sort === 'recent';
  return {
    page,
    sort: [BROWSE_SORTS[sort] ?? BROWSE_SORTS.popularity],
    ...(picked.length && { genres: picked }),
    ...(BROWSE_FORMATS[format] && { format: BROWSE_FORMATS[format] }),
    ...(BROWSE_STATUSES[status] && { status: BROWSE_STATUSES[status] }),
    ...(recent && !BROWSE_STATUSES[status] && { statusNot: 'NOT_YET_RELEASED' }),
    ...(Number.isInteger(year) && { startDate: `${year}%` }),
    ...(recent && { startAfter: 19600000 }),
  };
}

const SEASON_QUERY = `query ($page: Int, $season: MediaSeason, $year: Int) {
  Page(page: $page, perPage: ${PER_PAGE}) {
    pageInfo { hasNextPage }
    media(season: $season, seasonYear: $year, ${LIST_ARGS}, sort: POPULARITY_DESC) {${SUMMARY_FIELDS}
    }
  }
}`;

const TOP_QUERY = `query ($page: Int) {
  Page(page: $page, perPage: ${PER_PAGE}) {
    pageInfo { hasNextPage }
    media(${LIST_ARGS}, sort: SCORE_DESC) {${SUMMARY_FIELDS}
    }
  }
}`;

const DETAIL_QUERY = `query ($id: Int) {
  Media(idMal: $id, ${LIST_ARGS}) {${DETAIL_FIELDS}
  }
}`;

// Recomendaciones de usuarios de AniList para varias semillas en una sola consulta: un alias fijo por
// semilla (m0…m9) y los ids solo en `variables`. El texto depende solo de cuántas semillas hay.
const REC_FIELDS = `
    idMal
    recommendations(sort: RATING_DESC, perPage: ${REC_PER_SEED}) {
      nodes {
        rating
        mediaRecommendation {
          idMal
          isAdult
          title { romaji english }
          coverImage { large }
          format
          episodes
          averageScore
          seasonYear
          startDate { year }
          status
          genres
        }
      }
    }`;
const recQueries = [];
function recommendationsQuery(count) {
  const vars = Array.from({ length: count }, (_, i) => `$id${i}: Int`).join(', ');
  const aliases = Array.from({ length: count }, (_, i) => `  m${i}: Media(idMal: $id${i}, type: ANIME) {${REC_FIELDS}
  }`);
  recQueries[count] ??= `query (${vars}) {\n${aliases.join('\n')}\n}`;
  return recQueries[count];
}

// Nodos de recomendación → [{ rating, anime }], sin adultos, sin idMal y sin votos netos positivos.
export function toRecommendations(media) {
  const out = [];
  for (const node of media?.recommendations?.nodes ?? []) {
    const m = node?.mediaRecommendation;
    if (!m || m.isAdult === true || !Number.isInteger(m.idMal)) continue;
    const rating = Number(node.rating);
    if (!(rating > 0)) continue;
    out.push({ rating, anime: { ...toAnimeSummary(m), genres: Array.isArray(m.genres) ? m.genres : [] } });
  }
  return out;
}

export function currentSeason(date = new Date()) {
  const seasons = ['WINTER', 'SPRING', 'SUMMER', 'FALL'];
  return { season: seasons[Math.floor(date.getUTCMonth() / 3)], year: date.getUTCFullYear() };
}

const NAMED_ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

// AniList devuelve la sinopsis con <br>, <i>, <b>… aunque se pida asHtml: false. Se deja texto plano:
// los <br> pasan a saltos de línea, el resto de etiquetas se quita y las entidades se decodifican
// (una sola pasada, para que "&amp;lt;" quede como "&lt;" y no como "<").
export function plainText(html) {
  if (typeof html !== 'string') return null;
  const text = html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|([a-z]+));/gi, (match, dec, hex, name) => {
      if (name) return Object.hasOwn(NAMED_ENTITIES, name.toLowerCase()) ? NAMED_ENTITIES[name.toLowerCase()] : match;
      const code = dec ? Number(dec) : Number.parseInt(hex, 16);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
    })
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return text || null;
}

export function toAnimeSummary(a) {
  const score = Number(a.averageScore);
  return {
    malId: a.idMal,
    title: a.title?.romaji ?? a.title?.english ?? null,
    titleEnglish: a.title?.english || null,
    imageUrl: safeUrl(a.coverImage?.large),
    type: TYPES[a.format] ?? null,
    episodes: a.episodes || null,
    score: score > 0 ? Math.round(score) / 10 : null, // 0–100 → 0–10 con un decimal, como MAL
    year: a.seasonYear ?? a.startDate?.year ?? null,
    airing: airingStatusFrom(AIRING_STATUSES, a.status) === 'airing',
    airingStatus: airingStatusFrom(AIRING_STATUSES, a.status),
  };
}

export function toAnimeDetail(a) {
  const rated = (a.rankings ?? []).find((r) => r.type === 'RATED' && r.allTime);
  return {
    ...toAnimeSummary(a),
    synopsis: plainText(a.description),
    genres: Array.isArray(a.genres) ? a.genres : [],
    status: STATUSES[a.status] ?? null,
    season: typeof a.season === 'string' ? a.season.toLowerCase() : null,
    durationMinutes: a.duration || null,
    rank: rated?.rank ?? null,
    scoredBy: null,
    trailerYoutubeId: a.trailer?.site === 'youtube' && a.trailer.id ? String(a.trailer.id) : null,
    streaming: streamingFromExternalLinks(a.externalLinks),
  };
}

function toPage(media, pageInfo, page) {
  // Sin idMal no hay forma de abrir la ficha ni de guardarlo en la lista: se descarta.
  const items = (media ?? []).filter((a) => Number.isInteger(a?.idMal)).map(toAnimeSummary);
  return { items: dedupeById(items), pagination: { page, lastPage: null, hasNextPage: Boolean(pageInfo?.hasNextPage) } };
}

export function createAniListProvider({ fetchImpl, sleep, now } = {}) {
  const cache = createCache({ maxEntries: 500, now });
  const request = createHttpClient({
    baseUrl: 'https://graphql.anilist.co',
    minIntervalMs: 2000,
    maxPerWindow: 30,
    fetchImpl,
    sleep,
    now,
  });

  // Una consulta fija con sus variables. Los errores GraphQL vienen en el cuerpo: «Not Found» es 404.
  async function query(text, variables) {
    const json = await request('', { method: 'POST', body: { query: text, variables } });
    if (Array.isArray(json?.errors) && json.errors.length) {
      const notFound = json.errors.some((e) => e?.status === 404 || /not found/i.test(String(e?.message)));
      throw new HttpError(notFound ? 404 : 502, notFound ? 'catalog.notFound' : 'catalog.unavailable');
    }
    if (!json?.data) throw new HttpError(502, 'catalog.unavailable');
    return json.data;
  }

  return {
    name: 'anilist',
    search(q, page = 1, genres = []) {
      const text = (q ?? '').trim();
      const picked = [...new Set(genres ?? [])].sort();
      return cache.getOrLoad(`search:${text.toLowerCase()}:${picked.join(',')}:${page}`, MAX_TTL, async () => {
        const variables = {
          page,
          q: text || null,
          genres: picked.length ? picked : null,
          sort: [text ? 'SEARCH_MATCH' : 'POPULARITY_DESC'],
        };
        const { Page } = await query(SEARCH_QUERY, variables);
        return toPage(Page?.media, Page?.pageInfo, page);
      });
    },
    // Opcional (C-18): catálogo con filtros y orden. Caché con la clave normalizada.
    browse(filters = {}, page = 1) {
      const variables = browseVariables(filters, page);
      const key = ['browse', variables.sort[0], variables.genres?.join(',') ?? '', variables.format ?? '', variables.status ?? '', variables.startDate ?? '', page].join(':');
      return cache.getOrLoad(key, MAX_TTL, async () => {
        const { Page } = await query(BROWSE_QUERY, variables);
        return toPage(Page?.media, Page?.pageInfo, page);
      });
    },
    seasonNow(page = 1) {
      const { season, year } = currentSeason(new Date(now ? now() : Date.now()));
      return cache.getOrLoad(`season:${year}:${season}:${page}`, MAX_TTL, async () => {
        const { Page } = await query(SEASON_QUERY, { page, season, year });
        return toPage(Page?.media, Page?.pageInfo, page);
      });
    },
    top(page = 1) {
      return cache.getOrLoad(`top:${page}`, MAX_TTL, async () => {
        const { Page } = await query(TOP_QUERY, { page });
        return toPage(Page?.media, Page?.pageInfo, page);
      });
    },
    detail(malId) {
      return cache.getOrLoad(`detail:${malId}`, MAX_TTL, async () => {
        const { Media } = await query(DETAIL_QUERY, { id: malId });
        if (!Number.isInteger(Media?.idMal)) throw new HttpError(404, 'catalog.notFound');
        return toAnimeDetail(Media);
      });
    },
    // Opcional (C-15): Map<malId, [{ rating, anime }]> con las recomendaciones de cada semilla.
    // Una semilla en caché no se vuelve a pedir; las demás van en lotes de hasta 10 por consulta.
    async recommendations(malIds) {
      const ids = [...new Set(malIds)].filter(Number.isInteger);
      const result = new Map();
      const missing = [];
      for (const id of ids) {
        const cached = cache.peek(`rec:${id}`);
        if (cached) result.set(id, cached);
        else missing.push(id);
      }
      // Si un id del lote no existe en AniList, la respuesta es 404 y TODOS los alias vienen null:
      // se parte el lote en mitades hasta aislarlo. El id desconocido se guarda como [] (24 h).
      const load = async (chunk) => {
        const variables = Object.fromEntries(chunk.map((id, n) => [`id${n}`, id]));
        let data;
        try {
          data = await query(recommendationsQuery(chunk.length), variables);
        } catch (err) {
          if (err?.status !== 404) throw err;
          if (chunk.length === 1) data = {};
          else {
            const half = Math.ceil(chunk.length / 2);
            await load(chunk.slice(0, half));
            await load(chunk.slice(half));
            return;
          }
        }
        chunk.forEach((id, n) => {
          const recs = toRecommendations(data[`m${n}`]);
          cache.set(`rec:${id}`, recs, REC_TTL);
          result.set(id, recs);
        });
      };
      for (let i = 0; i < missing.length; i += REC_BATCH) await load(missing.slice(i, i + REC_BATCH));
      return result;
    },
    clearCache: () => cache.clear(),
    // Sin animeNews: el servicio de noticias usa el RSS de ANN filtrado por título.
  };
}
