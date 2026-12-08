// Proveedor Jikan v4 (https://api.jikan.moe/v4), gratis y sin key.
// Límite de Jikan: 3 req/s y 60/min → usamos 400 ms entre llamadas y 55/min.
import { HttpError } from '../../errors.js';
import { createCache } from '../cache.js';
import { airingStatusFrom, createHttpClient, dedupeById, safeUrl, streamingLinks, youtubeIdFromUrl } from './http.js';
import { TTL } from './ttl.js';

const PAGE_SIZE = 24; // múltiplo de 2, 3 y 4 columnas
const AIRING_STATUSES = { 'Currently Airing': 'airing', 'Finished Airing': 'finished', 'Not yet aired': 'upcoming' };

// ---------- Normalización: solo lo que usa la app ----------

function imageOf(a) {
  return a.images?.webp?.large_image_url || a.images?.webp?.image_url || a.images?.jpg?.large_image_url || a.images?.jpg?.image_url || null;
}

// "24 min per ep", "1 hr 55 min" → minutos
function parseDurationMinutes(text) {
  if (!text) return null;
  const hours = Number(/(\d+)\s*hr/.exec(text)?.[1] ?? 0);
  const minutes = Number(/(\d+)\s*min/.exec(text)?.[1] ?? 0);
  return hours * 60 + minutes || null;
}

export function toAnimeSummary(a) {
  return {
    malId: a.mal_id,
    title: a.title,
    titleEnglish: a.title_english ?? null,
    imageUrl: imageOf(a),
    type: a.type ?? null,
    episodes: a.episodes || null,
    score: a.score ?? null,
    year: a.year ?? a.aired?.prop?.from?.year ?? null,
    airing: Boolean(a.airing),
    airingStatus: airingStatusFrom(AIRING_STATUSES, a.status),
  };
}

export function toAnimeDetail(a) {
  return {
    ...toAnimeSummary(a),
    synopsis: a.synopsis ?? null,
    genres: (a.genres ?? []).map((g) => g.name),
    status: a.status ?? null,
    season: a.season ?? null,
    durationMinutes: parseDurationMinutes(a.duration),
    rank: a.rank ?? null,
    scoredBy: a.scored_by ?? null,
    trailerYoutubeId: a.trailer?.youtube_id || youtubeIdFromUrl(a.trailer?.embed_url || a.trailer?.url),
    // «Dónde verlo» (C-17): /full trae streaming [{ name, url }]; Jikan no da colores.
    streaming: streamingLinks((Array.isArray(a.streaming) ? a.streaming : []).map((s) => ({ site: s?.name, url: s?.url, color: null }))),
  };
}

function toNewsItem(n) {
  const date = n.date ? new Date(n.date) : null;
  return {
    id: String(n.mal_id ?? n.url),
    title: n.title,
    date: date && !Number.isNaN(date.getTime()) ? date.toISOString() : null,
    url: safeUrl(n.url),
    source: 'MyAnimeList',
    excerpt: n.excerpt ?? null,
    category: null,
    kind: 'news',
  };
}

function toPage(json, page) {
  return {
    // Jikan a veces repite un anime en /seasons/now: quitamos duplicados.
    items: dedupeById((json.data ?? []).map(toAnimeSummary)),
    pagination: {
      page,
      lastPage: json.pagination?.last_visible_page ?? null,
      hasNextPage: Boolean(json.pagination?.has_next_page),
    },
  };
}

// ---------- Proveedor ----------

export function createJikanProvider({ fetchImpl, sleep, now } = {}) {
  const cache = createCache({ maxEntries: 500, now });
  const request = createHttpClient({
    baseUrl: 'https://api.jikan.moe/v4',
    minIntervalMs: 400,
    maxPerWindow: 55,
    fetchImpl,
    sleep,
    now,
  });
  const qs = (params) => new URLSearchParams(params).toString();

  return {
    name: 'jikan',
    search(q, page = 1, genres = []) {
      // No filtran por género (C-16): lo dice la API en vez de devolver resultados que no son.
      if (genres?.length) throw new HttpError(501, 'search.genresUnavailable');
      const query = q.trim();
      return cache.getOrLoad(`search:${query.toLowerCase()}:${page}`, TTL.search, async () =>
        toPage(await request(`/anime?${qs({ q: query, page, limit: PAGE_SIZE, sfw: 'true' })}`), page),
      );
    },
    seasonNow(page = 1) {
      return cache.getOrLoad(`season:${page}`, TTL.season, async () =>
        toPage(await request(`/seasons/now?${qs({ page, limit: PAGE_SIZE, sfw: 'true' })}`), page),
      );
    },
    top(page = 1) {
      return cache.getOrLoad(`top:${page}`, TTL.top, async () =>
        toPage(await request(`/top/anime?${qs({ page, limit: PAGE_SIZE, sfw: 'true' })}`), page),
      );
    },
    detail(malId) {
      return cache.getOrLoad(`detail:${malId}`, TTL.detail, async () => {
        const json = await request(`/anime/${malId}/full`);
        if (!json?.data) throw new HttpError(404, 'catalog.notFound');
        return toAnimeDetail(json.data);
      });
    },
    animeNews(malId) {
      return cache.getOrLoad(`news:${malId}`, TTL.news, async () => {
        const json = await request(`/anime/${malId}/news`);
        return (json.data ?? []).map(toNewsItem).filter((item) => item.url);
      });
    },
  };
}
