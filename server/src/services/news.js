// Noticias:
//  - Feed general: RSS de Anime News Network, parseado aquí y cacheado 30 min.
//  - Noticias de un anime: las del proveedor si las tiene (Jikan); si no (RapidAPI),
//    las del RSS de ANN cuyo título o resumen mencionan el anime.
import { XMLParser } from 'fast-xml-parser';
import { HttpError } from '../errors.js';
import { createCache } from './cache.js';
import { catalog as defaultCatalog } from './catalog/index.js';

export const ANN_RSS_URL = 'https://www.animenewsnetwork.com/all/rss.xml';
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

// Solo enlaces http(s): evita "javascript:" y similares en el href.
export function safeUrl(value) {
  try {
    const url = new URL(String(value).trim());
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null;
  } catch {
    return null;
  }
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

  async function loadFeed() {
    let res;
    try {
      res = await fetchImpl(ANN_RSS_URL, {
        headers: { Accept: 'application/rss+xml, application/xml', 'User-Agent': 'AnimeStack/1.0' },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch {
      throw new HttpError(502, 'Las noticias no están disponibles ahora mismo. Prueba de nuevo en un momento.');
    }
    if (!res.ok) throw new HttpError(502, 'Las noticias no están disponibles ahora mismo. Prueba de nuevo en un momento.');
    try {
      return parseAnnRss(await res.text());
    } catch {
      throw new HttpError(502, 'No pudimos leer el feed de noticias.');
    }
  }

  const getFeed = () => cache.getOrLoad('ann', FEED_TTL, loadFeed);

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
