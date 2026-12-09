// Noticias:
//  - Feed general: RSS público de MyAnimeList (https://myanimelist.net/rss/news.xml), parseado aquí y
//    cacheado 30 min. Si MAL falla (red, respuesta no ok o XML que no sirve), se usa el RSS de Anime
//    News Network como respaldo; si fallan los dos, 502. (ANN puso un challenge de Cloudflare a su RSS
//    y hoy suele responder 403 a clientes que no son navegadores.)
//  - Noticias de un anime: las del proveedor si las tiene (Jikan); si no (AniList, RapidAPI),
//    las del feed general cuyo título o resumen mencionan el anime.
import { XMLParser } from 'fast-xml-parser';
import { HttpError } from '../errors.js';
import { createCache } from './cache.js';
import { catalog as defaultCatalog } from './catalog/index.js';
import { safeUrl } from './catalog/http.js';

export { safeUrl };

const MAL_RSS_URL = 'https://myanimelist.net/rss/news.xml';
const ANN_RSS_URL = 'https://www.animenewsnetwork.com/all/rss.xml';
const FEED_TTL = 30 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 10_000;
const MAX_ANIME_NEWS = 15;

const parser = new XMLParser({
  ignoreAttributes: true,
  htmlEntities: true,
  isArray: (name) => name === 'item',
});

const NAMED_ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

function decodeEntities(text) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code) => {
    if (code[0] === '#') {
      const n = code[1].toLowerCase() === 'x' ? Number.parseInt(code.slice(2), 16) : Number(code.slice(1));
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : match;
    }
    return NAMED_ENTITIES[code.toLowerCase()] ?? match;
  });
}

// La descripción del RSS es HTML: quitamos etiquetas, decodificamos entidades y
// sobrantes de espacios. El resultado se pinta siempre como texto, nunca como HTML.
function plainText(value) {
  if (value == null) return null;
  const text = decodeEntities(String(value).replace(/<[^>]*>/g, ''))
    .replace(/\s+/g, ' ')
    .trim();
  return text || null;
}

// Tipo de artículo según la URL de ANN: /news/, /review/, /interest/ o columnas.
export function annKind(url) {
  const section = new URL(url).pathname.split('/')[1];
  if (section === 'news' || section === 'review' || section === 'interest') return section;
  return 'column';
}

export function parseAnnRss(xml) {
  const items = parser.parse(xml)?.rss?.channel?.item ?? [];
  return items
    .map((item) => {
      const url = safeUrl(item.link);
      const title = plainText(item.title);
      if (!url || !title) return null;
      const date = item.pubDate ? new Date(item.pubDate) : null;
      return {
        id: plainText(item.guid) ?? url,
        title,
        date: date && !Number.isNaN(date.getTime()) ? date.toISOString() : null,
        url,
        source: 'Anime News Network',
        excerpt: plainText(item.description),
        category: plainText(item.category),
        kind: annKind(url),
      };
    })
    .filter(Boolean);
}

// MAL doble-escapa las entidades de title y description (`&#039;` y `&amp;#039;`): el parser quita
// una capa y plainText la otra. Su URL puede traer ?_location=rss, que no hace falta.
function cleanMalUrl(link) {
  const url = safeUrl(link);
  if (!url) return null;
  const parsed = new URL(url);
  parsed.searchParams.delete('_location');
  return parsed.toString();
}

export function parseMalRss(xml) {
  const items = parser.parse(xml)?.rss?.channel?.item ?? [];
  return items
    .map((item) => {
      const url = cleanMalUrl(item.link);
      const title = plainText(item.title);
      if (!url || !title) return null;
      const date = item.pubDate ? new Date(item.pubDate) : null;
      return {
        id: plainText(item.guid) ?? url,
        title,
        date: date && !Number.isNaN(date.getTime()) ? date.toISOString() : null,
        url,
        source: 'MyAnimeList',
        excerpt: plainText(item.description),
        category: null,
        kind: 'news',
      };
    })
    .filter(Boolean);
}

// ---------- Coincidencia de noticias con un anime ----------

function normalize(text) {
  return ` ${String(text ?? '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()} `;
}

// Nombres con los que se puede mencionar el anime: título, título en inglés
// y la parte antes de ":" ("Frieren: Beyond Journey's End" → "Frieren").
export function animeNames(anime) {
  const names = new Set();
  for (const title of [anime.title, anime.titleEnglish]) {
    if (!title) continue;
    names.add(normalize(title));
    names.add(normalize(title.split(':')[0]));
    // Sin sufijo de temporada: "Sousou no Frieren 2nd Season" → "Sousou no Frieren"
    names.add(normalize(title.replace(/\b(\d+(st|nd|rd|th) season|season \d+|part \d+)\b.*$/i, '')));
  }
  // Nombres de menos de 4 letras darían demasiados falsos positivos.
  return [...names].filter((n) => n.trim().length >= 4);
}

export function filterNewsForAnime(items, anime) {
  const names = animeNames(anime);
  if (!names.length) return [];
  return items
    .filter((item) => {
      const haystack = normalize(`${item.title} ${item.excerpt ?? ''}`);
      return names.some((name) => haystack.includes(name));
    })
    .slice(0, MAX_ANIME_NEWS);
}

// ---------- Servicio ----------

export function createNewsService({
  catalog = defaultCatalog,
  fetchImpl = (...args) => fetch(...args),
  now = Date.now,
} = {}) {
  const cache = createCache({ maxEntries: 10, now });

  // Descarga y parsea un feed. 502 si no hay red, no responde bien o no es un RSS con noticias.
  async function fetchFeed(url, parse) {
    let res;
    try {
      res = await fetchImpl(url, {
        headers: { Accept: 'application/rss+xml, application/xml', 'User-Agent': 'AnimeStack/1.0' },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch {
      throw new HttpError(502, 'news.unavailable');
    }
    if (!res.ok) throw new HttpError(502, 'news.unavailable');
    let items;
    try {
      items = parse(await res.text());
    } catch {
      throw new HttpError(502, 'news.unreadable');
    }
    if (!items.length) throw new HttpError(502, 'news.unreadable'); // un feed sin noticias no sirve
    return items;
  }

  // MAL primero; ANN solo si MAL falla. Si fallan los dos, el error es el de ANN.
  async function loadFeed() {
    try {
      return await fetchFeed(MAL_RSS_URL, parseMalRss);
    } catch {
      return fetchFeed(ANN_RSS_URL, parseAnnRss);
    }
  }

  const getFeed = () => cache.getOrLoad('feed', FEED_TTL, loadFeed);

  return {
    getFeed,
    async getAnimeNews(malId) {
      if (catalog.animeNews) return catalog.animeNews(malId);
      const [anime, feed] = await Promise.all([catalog.detail(malId), getFeed()]);
      return filterNewsForAnime(feed, anime);
    },
  };
}

export const news = createNewsService();
