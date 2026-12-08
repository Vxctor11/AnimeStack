// QA-27: proveedor AniList (contrato C-11, PLAN-R12 §1; BACK-23) con fetch simulado.
// Consultas fijas con el texto del usuario solo en `variables`, isAdult: false en todas, descarte de
// resultados sin idMal, normalización al modelo de siempre, 404 y errores GraphQL, 429 con
// Retry-After y caché. No sale nada a la red.
import { describe, it, expect, vi } from 'vitest';
import {
  createAniListProvider,
  currentSeason,
  plainText,
  toAnimeDetail,
  toAnimeSummary,
} from '../src/services/catalog/anilist.js';
import { createCatalog } from '../src/services/catalog/index.js';
import { es } from '../src/i18n/es.js';

const URL_ANILIST = 'https://graphql.anilist.co';

// Forma real de un Media de AniList (recortada), Cowboy Bebop.
const media = (overrides = {}) => ({
  idMal: 1,
  title: { romaji: 'Cowboy Bebop', english: 'Cowboy Bebop' },
  coverImage: { large: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx1-CXtrrkMpJ8Zq.png' },
  format: 'TV',
  episodes: 26,
  averageScore: 86,
  seasonYear: 1998,
  startDate: { year: 1998 },
  status: 'FINISHED',
  description: 'Enter a world in the distant future.<br><br>\n<i>(Source: Sunrise)</i>',
  genres: ['Action', 'Adventure', 'Drama', 'Sci-Fi'],
  season: 'SPRING',
  duration: 24,
  rankings: [
    { rank: 12, type: 'POPULAR', allTime: true },
    { rank: 3, type: 'RATED', allTime: false },
    { rank: 46, type: 'RATED', allTime: true },
  ],
  trailer: { id: 'qig4KOK2R2g', site: 'youtube' },
  ...overrides,
});

const fakeClock = (start = Date.UTC(2026, 11, 7)) => {
  let t = start;
  const sleeps = [];
  return {
    now: () => t,
    sleep: async (ms) => {
      sleeps.push(ms);
      t += ms;
    },
    sleeps,
  };
};

const jsonResponse = (body, status = 200, headers = {}) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: (name) => headers[name.toLowerCase()] ?? null },
  json: async () => body,
});

const pageOf = (list, hasNextPage = false) => ({ data: { Page: { pageInfo: { hasNextPage }, media: list } } });

function setup(handler, clockStart) {
  const clock = fakeClock(clockStart);
  const fetchImpl = vi.fn(async (url, init) => handler(JSON.parse(init.body), url, init));
  const provider = createAniListProvider({ fetchImpl, now: clock.now, sleep: clock.sleep });
  const bodies = () => fetchImpl.mock.calls.map(([, init]) => JSON.parse(init.body));
  return { provider, fetchImpl, clock, bodies };
}

describe('AniList: petición (C-11)', () => {
  it('POST a graphql.anilist.co con JSON y Accept; sin clave', async () => {
    const { provider, fetchImpl } = setup(() => jsonResponse(pageOf([media()])));
    await provider.top(1);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe(URL_ANILIST);
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({ Accept: 'application/json', 'Content-Type': 'application/json' });
    expect(Object.keys(init.headers).map((h) => h.toLowerCase())).not.toContain('authorization');
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(Object.keys(JSON.parse(init.body)).sort()).toEqual(['query', 'variables']);
  });

  it('el texto del usuario va solo en variables, nunca dentro de la consulta (ni con comillas, llaves o $)', async () => {
    const evil = 'x") { id } } query { Viewer { id } } #"$q';
    const { provider, bodies } = setup(() => jsonResponse(pageOf([])));
    await provider.search(`  ${evil}  `, 3);
    const [{ query, variables }] = bodies();
    // recortado, sin más cambios; los géneros que faltan van en null y el orden en la variable $sort (C-16)
    expect(variables).toEqual({ page: 3, q: evil, genres: null, sort: ['SEARCH_MATCH'] });
    expect(query).not.toContain(evil);
    expect(query).not.toContain('Viewer');
    expect(query).toMatch(/search:\s*\$q/);
    expect(query).toMatch(/genre_in:\s*\$genres/);
    expect(query).toMatch(/sort:\s*\$sort/);
    expect(query).not.toContain('SEARCH_MATCH');
  });

  it('la consulta es texto fijo: la misma para dos búsquedas distintas', async () => {
    const { provider, bodies } = setup(() => jsonResponse(pageOf([])));
    await provider.search('bebop', 1);
    await provider.search('naruto', 2);
    const [a, b] = bodies();
    expect(a.query).toBe(b.query);
  });

  it('isAdult: false y type: ANIME en las cuatro consultas', async () => {
    const { provider, bodies } = setup((body) =>
      jsonResponse(body.query.includes('Media(') ? { data: { Media: media() } } : pageOf([media()])),
    );
    await provider.search('a', 1);
    await provider.seasonNow(1);
    await provider.top(1);
    await provider.detail(1);
    const queries = bodies().map((b) => b.query);
    expect(queries).toHaveLength(4);
    for (const q of queries) {
      expect(q).toMatch(/isAdult:\s*false/);
      expect(q).toMatch(/type:\s*ANIME/);
      expect(q).not.toMatch(/isAdult:\s*true/);
    }
  });

  it('listas: Page con perPage 24 y pageInfo; temporada y top con su orden', async () => {
    const { provider, bodies } = setup(() => jsonResponse(pageOf([])), Date.UTC(2026, 11, 7));
    await provider.seasonNow(2);
    await provider.top(5);
    const [season, top] = bodies();
    for (const b of [season, top]) {
      expect(b.query).toMatch(/perPage:\s*24/);
      expect(b.query).toMatch(/pageInfo\s*\{\s*hasNextPage\s*\}/);
      expect(b.query).toMatch(/idMal/);
    }
    expect(season.variables).toEqual({ page: 2, season: 'FALL', year: 2026 });
    expect(season.query).toMatch(/sort:\s*POPULARITY_DESC/);
    expect(top.variables).toEqual({ page: 5 });
    expect(top.query).toMatch(/sort:\s*SCORE_DESC/);
  });

  it('detail(malId) busca por idMal con una variable entera', async () => {
    const { provider, bodies } = setup(() => jsonResponse({ data: { Media: media({ idMal: 5114 }) } }));
    await provider.detail(5114);
    const [{ query, variables }] = bodies();
    expect(variables).toEqual({ id: 5114 });
    expect(query).toMatch(/Media\(idMal:\s*\$id/);
    expect(query).toMatch(/description\(asHtml:\s*false\)/);
  });
});

describe('AniList: currentSeason (UTC)', () => {
  it.each([
    [Date.UTC(2026, 0, 1), 'WINTER', 2026],
    [Date.UTC(2026, 2, 31, 23, 59), 'WINTER', 2026],
    [Date.UTC(2026, 3, 1), 'SPRING', 2026],
    [Date.UTC(2026, 6, 15), 'SUMMER', 2026],
    [Date.UTC(2026, 9, 1), 'FALL', 2026],
    [Date.UTC(2026, 11, 31, 23, 59), 'FALL', 2026],
  ])('%s → %s %s', (ms, season, year) => {
    expect(currentSeason(new Date(ms))).toEqual({ season, year });
  });
});

describe('AniList: listas', () => {
  it('descarta los resultados sin idMal (null, ausente, no entero) y los repetidos', async () => {
    const list = [
      media({ idMal: 1 }),
      media({ idMal: null, title: { romaji: 'Sin MAL' } }),
      Object.fromEntries(Object.entries(media({ title: { romaji: 'Sin campo' } })).filter(([k]) => k !== 'idMal')),
      media({ idMal: '5', title: { romaji: 'Texto' } }),
      media({ idMal: 1.5, title: { romaji: 'Decimal' } }),
      null,
      media({ idMal: 20, title: { romaji: 'Naruto' } }),
      media({ idMal: 1 }),
    ];
    const { provider } = setup(() => jsonResponse(pageOf(list, true)));
    const page = await provider.search('x', 2);
    expect(page.items.map((a) => a.malId)).toEqual([1, 20]);
    expect(page.pagination).toEqual({ page: 2, lastPage: null, hasNextPage: true });
  });

  it('sin media o sin pageInfo → página vacía, sin romper', async () => {
    const { provider } = setup(() => jsonResponse({ data: { Page: null } }));
    expect(await provider.top(1)).toEqual({ items: [], pagination: { page: 1, lastPage: null, hasNextPage: false } });
  });

  it('las tarjetas no llevan sinopsis ni campos del detalle', async () => {
    const { provider } = setup(() => jsonResponse(pageOf([media()])));
    const [card] = (await provider.top(1)).items;
    expect(Object.keys(card).sort()).toEqual(
      ['airing', 'airingStatus', 'episodes', 'imageUrl', 'malId', 'score', 'title', 'titleEnglish', 'type', 'year'].sort(),
    );
  });
});

describe('AniList: normalización (C-11)', () => {
  it('detalle completo de Cowboy Bebop', () => {
    expect(toAnimeDetail(media())).toEqual({
      malId: 1,
      title: 'Cowboy Bebop',
      titleEnglish: 'Cowboy Bebop',
      imageUrl: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx1-CXtrrkMpJ8Zq.png',
      type: 'TV',
      episodes: 26,
      score: 8.6,
      year: 1998,
      airing: false,
      airingStatus: 'finished',
      synopsis: 'Enter a world in the distant future.\n\n(Source: Sunrise)',
      genres: ['Action', 'Adventure', 'Drama', 'Sci-Fi'],
      status: 'Finished Airing',
      season: 'spring',
      durationMinutes: 24,
      rank: 46,
      scoredBy: null,
      trailerYoutubeId: 'qig4KOK2R2g',
      streaming: [], // sin externalLinks en la respuesta: lista vacía (C-17)
    });
  });

  it.each([
    ['TV', 'TV'],
    ['TV_SHORT', 'TV'],
    ['MOVIE', 'Movie'],
    ['OVA', 'OVA'],
    ['ONA', 'ONA'],
    ['SPECIAL', 'Special'],
    ['MUSIC', 'Music'],
    ['MANGA', null],
    [null, null],
    [undefined, null],
  ])('format %s → type %s', (format, type) => {
    expect(toAnimeSummary(media({ format })).type).toBe(type);
  });

  it.each([
    [86, 8.6],
    [100, 10],
    [1, 0.1],
    [75, 7.5],
    [0, null],
    [null, null],
    [undefined, null],
    [-5, null],
  ])('averageScore %s → score %s (escala 0–10, un decimal)', (averageScore, score) => {
    expect(toAnimeSummary(media({ averageScore })).score).toBe(score);
  });

  it.each([
    ['RELEASING', 'airing', true, 'Currently Airing'],
    ['HIATUS', 'airing', true, 'Currently Airing'],
    ['FINISHED', 'finished', false, 'Finished Airing'],
    ['CANCELLED', 'finished', false, 'Finished Airing'],
    ['NOT_YET_RELEASED', 'upcoming', false, 'Not yet aired'],
    ['RARO', null, false, null],
    [null, null, false, null],
  ])('status %s → airingStatus %s, airing %s, status %s', (status, airingStatus, airing, text) => {
    const d = toAnimeDetail(media({ status }));
    expect(d).toMatchObject({ airingStatus, airing, status: text });
  });

  it('título: romaji; inglés o null (cadena vacía → null); sin romaji usa el inglés', () => {
    expect(toAnimeSummary(media({ title: { romaji: 'Shingeki no Kyojin', english: 'Attack on Titan' } }))).toMatchObject({
      title: 'Shingeki no Kyojin',
      titleEnglish: 'Attack on Titan',
    });
    expect(toAnimeSummary(media({ title: { romaji: 'Gintama', english: null } })).titleEnglish).toBeNull();
    expect(toAnimeSummary(media({ title: { romaji: 'Gintama', english: '' } })).titleEnglish).toBeNull();
    expect(toAnimeSummary(media({ title: { romaji: null, english: 'Only English' } })).title).toBe('Only English');
  });

  it('año: seasonYear, si no startDate.year, si no null', () => {
    expect(toAnimeSummary(media({ seasonYear: 2001, startDate: { year: 2000 } })).year).toBe(2001);
    expect(toAnimeSummary(media({ seasonYear: null, startDate: { year: 2000 } })).year).toBe(2000);
    expect(toAnimeSummary(media({ seasonYear: null, startDate: null })).year).toBeNull();
  });

  it('episodios y duración: 0 o null → null', () => {
    expect(toAnimeDetail(media({ episodes: 0, duration: 0 }))).toMatchObject({ episodes: null, durationMinutes: null });
    expect(toAnimeDetail(media({ episodes: null, duration: null }))).toMatchObject({ episodes: null, durationMinutes: null });
  });

  it('imagen: solo http(s); javascript: o basura → null', () => {
    expect(toAnimeSummary(media({ coverImage: { large: 'javascript:alert(1)' } })).imageUrl).toBeNull();
    expect(toAnimeSummary(media({ coverImage: { large: 'no es url' } })).imageUrl).toBeNull();
    expect(toAnimeSummary(media({ coverImage: null })).imageUrl).toBeNull();
  });

  it('rank: solo el RATED de todos los tiempos; si no hay → null', () => {
    expect(toAnimeDetail(media({ rankings: [{ rank: 3, type: 'RATED', allTime: false }] })).rank).toBeNull();
    expect(toAnimeDetail(media({ rankings: [{ rank: 9, type: 'POPULAR', allTime: true }] })).rank).toBeNull();
    expect(toAnimeDetail(media({ rankings: null })).rank).toBeNull();
  });

  it('tráiler: solo si site es youtube (dailymotion u otro → null)', () => {
    expect(toAnimeDetail(media({ trailer: { id: 'x7abc', site: 'dailymotion' } })).trailerYoutubeId).toBeNull();
    expect(toAnimeDetail(media({ trailer: { id: null, site: 'youtube' } })).trailerYoutubeId).toBeNull();
    expect(toAnimeDetail(media({ trailer: null })).trailerYoutubeId).toBeNull();
  });

  it('temporada en minúsculas; géneros no array → []', () => {
    expect(toAnimeDetail(media({ season: 'FALL' })).season).toBe('fall');
    expect(toAnimeDetail(media({ season: null })).season).toBeNull();
    expect(toAnimeDetail(media({ genres: null })).genres).toEqual([]);
  });
});

describe('AniList: sinopsis sin HTML (plainText)', () => {
  it.each([
    ['<br> y <br/> y <BR /> → saltos de línea', 'a<br>b<br/>c<BR />d', 'a\nb\nc\nd'],
    ['etiquetas fuera, texto dentro', '<i>Italic</i> y <b>bold</b> y <a href="https://x.y">link</a>', 'Italic y bold y link'],
    ['un <script> no queda como etiqueta', 'Hola<script>alert(1)</script>', 'Holaalert(1)'],
    ['entidades con nombre', 'Tom &amp; Jerry &quot;x&quot; &lt;3 &apos;y&apos;', 'Tom & Jerry "x" <3 \'y\''],
    ['entidades numéricas', '&#39;a&#39; &#x2014; &#8212;', "'a' — —"],
    ['una sola pasada: &amp;lt; queda &lt;', '&amp;lt;b&amp;gt;', '&lt;b&gt;'],
    ['una entidad desconocida se deja tal cual', '&foo; &#0;', '&foo; &#0;'],
    ['como mucho una línea en blanco seguida', 'a<br><br><br><br>b', 'a\n\nb'],
    ['espacios antes de un salto se quitan', 'a   <br>b', 'a\nb'],
  ])('%s', (_name, html, text) => {
    expect(plainText(html)).toBe(text);
  });

  it('decodificar no vuelve a crear etiquetas: &lt;img&gt; queda como texto, nunca como HTML que se pinte', () => {
    // La app pinta la sinopsis como texto (React escapa), así que «<img…>» literal es inofensivo.
    expect(plainText('&lt;img src=x onerror=alert(1)&gt;')).toBe('<img src=x onerror=alert(1)>');
  });

  it('vacía, solo etiquetas o no cadena → null', () => {
    expect(plainText('')).toBeNull();
    expect(plainText('<br><br>')).toBeNull();
    expect(plainText(null)).toBeNull();
    expect(plainText(undefined)).toBeNull();
    expect(toAnimeDetail(media({ description: null })).synopsis).toBeNull();
  });
});

describe('AniList: errores (C-11)', () => {
  it('Media null → 404 catalog.notFound', async () => {
    const { provider } = setup(() => jsonResponse({ data: { Media: null } }));
    await expect(provider.detail(999999)).rejects.toMatchObject({ status: 404, message: es['catalog.notFound'] });
  });

  it('Media sin idMal → 404 (no se puede abrir con el id de MAL)', async () => {
    const { provider } = setup(() => jsonResponse({ data: { Media: media({ idMal: null }) } }));
    await expect(provider.detail(1)).rejects.toMatchObject({ status: 404 });
  });

  it('HTTP 404 con errors «Not Found.» (lo que devuelve AniList de verdad) → 404 sin reintentar', async () => {
    const { provider, fetchImpl } = setup(() =>
      jsonResponse({ errors: [{ message: 'Not Found.', status: 404 }], data: { Media: null } }, 404),
    );
    await expect(provider.detail(999999)).rejects.toMatchObject({ status: 404, message: es['catalog.notFound'] });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('HTTP 200 con errors «Not Found» en el cuerpo → 404', async () => {
    const { provider } = setup(() => jsonResponse({ errors: [{ message: 'Not Found.' }], data: null }));
    await expect(provider.detail(1)).rejects.toMatchObject({ status: 404 });
  });

  it('HTTP 200 con errors de otro tipo → 502 catalog.unavailable (sin filtrar el mensaje de AniList)', async () => {
    const { provider } = setup(() => jsonResponse({ errors: [{ message: 'Internal secreto de AniList', status: 500 }], data: null }));
    const err = await provider.top(1).catch((e) => e);
    expect(err).toMatchObject({ status: 502, message: es['catalog.unavailable'] });
    expect(err.message).not.toContain('secreto');
  });

  it('respuesta sin data → 502', async () => {
    const { provider } = setup(() => jsonResponse({}));
    await expect(provider.top(1)).rejects.toMatchObject({ status: 502 });
  });

  it('respuesta que no es JSON → 502', async () => {
    const { provider } = setup(() => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => { throw new SyntaxError('x'); } }));
    await expect(provider.top(1)).rejects.toMatchObject({ status: 502 });
  });

  it('fallo de red → 502', async () => {
    const { provider } = setup(() => {
      throw new TypeError('fetch failed');
    });
    await expect(provider.search('a', 1)).rejects.toMatchObject({ status: 502, message: es['catalog.unavailable'] });
  });

  it('HTTP 500 → 502', async () => {
    const { provider } = setup(() => jsonResponse({ errors: [{ message: 'boom' }] }, 500));
    await expect(provider.top(1)).rejects.toMatchObject({ status: 502 });
  });

  it('un error no se guarda en la caché: el siguiente intento vuelve a pedir', async () => {
    let fail = true;
    const { provider, fetchImpl } = setup(() => (fail ? jsonResponse({ errors: [{ message: 'x' }] }) : jsonResponse(pageOf([media()]))));
    await expect(provider.top(1)).rejects.toMatchObject({ status: 502 });
    fail = false;
    expect((await provider.top(1)).items).toHaveLength(1);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });
});

describe('AniList: 429 y Retry-After', () => {
  it('429 con Retry-After: 7 → espera 7 s y reintenta', async () => {
    let n = 0;
    const { provider, clock, fetchImpl } = setup(() => (n++ === 0 ? jsonResponse({ errors: [{ message: 'Too Many Requests.', status: 429 }] }, 429, { 'retry-after': '7' }) : jsonResponse(pageOf([media()]))));
    const page = await provider.top(1);
    expect(page.items).toHaveLength(1);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(clock.sleeps).toContain(7000);
  });

  it('Retry-After enorme se acota a 10 s', async () => {
    let n = 0;
    const { provider, clock } = setup(() => (n++ === 0 ? jsonResponse({}, 429, { 'retry-after': '3600' }) : jsonResponse(pageOf([]))));
    await provider.top(1);
    expect(clock.sleeps).toContain(10_000);
    expect(clock.sleeps.some((ms) => ms > 10_000)).toBe(false);
  });

  it('429 sin Retry-After → backoff 1 s, 2 s, 4 s y luego 502 (4 intentos en total)', async () => {
    const { provider, clock, fetchImpl } = setup(() => jsonResponse({}, 429));
    await expect(provider.top(1)).rejects.toMatchObject({ status: 502 });
    expect(fetchImpl).toHaveBeenCalledTimes(4);
    for (const ms of [1000, 2000, 4000]) expect(clock.sleeps).toContain(ms);
  });

  it('cola: como mucho 30 consultas por minuto y 2 s entre una y otra', async () => {
    const times = [];
    const clock = fakeClock();
    const fetchImpl = vi.fn(async () => {
      times.push(clock.now());
      return jsonResponse(pageOf([]));
    });
    const provider = createAniListProvider({ fetchImpl, now: clock.now, sleep: clock.sleep });
    for (let p = 1; p <= 32; p++) await provider.top(p);
    for (let i = 1; i < times.length; i++) expect(times[i] - times[i - 1]).toBeGreaterThanOrEqual(2000);
    for (let i = 30; i < times.length; i++) expect(times[i] - times[i - 30]).toBeGreaterThanOrEqual(60_000);
  });
});

describe('AniList: caché', () => {
  it('la misma búsqueda (mayúsculas y espacios aparte) sale de la caché; otra página no', async () => {
    const { provider, fetchImpl } = setup(() => jsonResponse(pageOf([media()])));
    await provider.search('  Bebop ', 1);
    await provider.search('bebop', 1);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    await provider.search('bebop', 2);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('detail, top y season se guardan 30 min y luego se vuelven a pedir', async () => {
    const { provider, fetchImpl, clock } = setup((body) =>
      jsonResponse(body.query.includes('Media(') ? { data: { Media: media() } } : pageOf([media()])),
    );
    await provider.detail(1);
    await provider.top(1);
    await provider.seasonNow(1);
    await provider.detail(1);
    await provider.top(1);
    await provider.seasonNow(1);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    await clock.sleep(31 * 60_000);
    await provider.detail(1);
    // Vencido: se entrega el valor viejo mientras se recarga, pero sí se vuelve a pedir.
    await new Promise((r) => setTimeout(r, 0));
    expect(fetchImpl.mock.calls.length).toBeGreaterThanOrEqual(4);
  });

  it('dos fichas iguales pedidas a la vez → una sola consulta', async () => {
    const { provider, fetchImpl } = setup(() => jsonResponse({ data: { Media: media() } }));
    const [a, b] = await Promise.all([provider.detail(1), provider.detail(1)]);
    expect(a).toEqual(b);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});

describe('AniList: elección del proveedor', () => {
  it('createCatalog({ provider: "anilist" }) da el proveedor AniList, sin animeNews (noticias del RSS)', () => {
    const c = createCatalog({ provider: 'anilist' });
    expect(c.name).toBe('anilist');
    expect(c.animeNews).toBeUndefined();
    for (const fn of ['search', 'seasonNow', 'top', 'detail']) expect(typeof c[fn]).toBe('function');
  });
});
