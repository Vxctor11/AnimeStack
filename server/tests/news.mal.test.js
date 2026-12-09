// BACK-32: el feed general sale del RSS público de MyAnimeList, con el de Anime News Network de
// respaldo (ANN responde 403 con un challenge de Cloudflare a clientes que no son navegadores).
import { describe, it, expect, vi } from 'vitest';
import { createNewsService, parseMalRss } from '../src/services/news.js';

const MAL_URL = 'https://myanimelist.net/rss/news.xml';
const ANN_URL = 'https://www.animenewsnetwork.com/all/rss.xml';

// Forma real del RSS de MAL: entidades doble-escapadas y ?_location=rss en los enlaces.
const MAL_RSS = `<?xml version="1.0" encoding="UTF-8"?>
<rss xmlns:media="http://search.yahoo.com/mrss/" version="2.0">
<channel>
<title>MyAnimeList.net - Anime News</title>
<item>
<title>&#039;Shishite Ikiru&#039; Anime Film Reveals Cast</title>
<link>https://myanimelist.net/news/70000001?_location=rss</link>
<guid isPermaLink="true">https://myanimelist.net/news/70000001</guid>
<pubDate>Tue, 09 Dec 2026 10:00:00 -0600</pubDate>
<description>Bill K&amp;#039;s &amp;quot;new&amp;quot; film &amp;amp; more. &lt;b&gt;Read&lt;/b&gt;</description>
<media:thumbnail>https://cdn.myanimelist.net/s/common/uploaded_files/1.jpg</media:thumbnail>
</item>
<item>
<title>Frieren Season 2 Announced</title>
<link>https://myanimelist.net/news/70000002?_location=rss&amp;x=1</link>
<guid isPermaLink="true">https://myanimelist.net/news/70000002</guid>
<pubDate>Mon, 08 Dec 2026 09:00:00 -0600</pubDate>
<description>Sousou no Frieren returns.</description>
</item>
<item><title>Sin enlace</title></item>
<item><title>Enlace malo</title><link>javascript:alert(1)</link></item>
</channel>
</rss>`;

const ANN_RSS = `<?xml version="1.0" encoding="utf-8" ?>
<rss version="2.0"><channel>
<item><title>Noticia de ANN</title><link>https://www.animenewsnetwork.com/news/2026-12-09/x/1</link><guid>ann-1</guid>
<pubDate>Tue, 09 Dec 2026 10:00:00 GMT</pubDate><description>Resumen</description><category>Anime</category></item>
</channel></rss>`;

const res = (body, status = 200) => ({ ok: status >= 200 && status < 300, status, text: async () => body });
const routes = (map) => vi.fn(async (url) => {
  const r = map[url];
  if (r instanceof Error) throw r;
  return r;
});

describe('parseMalRss', () => {
  const items = parseMalRss(MAL_RSS);

  it('mismo modelo que ANN, con source MyAnimeList, category null y kind news', () => {
    expect(items[0]).toEqual({
      id: 'https://myanimelist.net/news/70000001',
      title: "'Shishite Ikiru' Anime Film Reveals Cast",
      date: '2026-12-09T16:00:00.000Z',
      url: 'https://myanimelist.net/news/70000001',
      source: 'MyAnimeList',
      excerpt: 'Bill K\'s "new" film & more. Read',
      category: null,
      kind: 'news',
    });
  });

  it('quita ?_location=rss y deja el resto de la query; descarta lo que no tiene enlace https/http válido', () => {
    expect(items.map((i) => i.url)).toEqual(['https://myanimelist.net/news/70000001', 'https://myanimelist.net/news/70000002?x=1']);
  });

  it('no añade el campo image (el front no lo usa)', () => {
    expect(items.every((i) => !('image' in i))).toBe(true);
  });

  it('un XML sin channel/item da una lista vacía', () => {
    expect(parseMalRss('<rss><channel></channel></rss>')).toEqual([]);
  });
});

describe('feed general: MAL primero, ANN de respaldo', () => {
  it('MAL ok → items de MAL y ANN ni se toca; segunda lectura desde la caché', async () => {
    const fetchImpl = routes({ [MAL_URL]: res(MAL_RSS) });
    const service = createNewsService({ catalog: {}, fetchImpl });
    const feed = await service.getFeed();
    expect(feed.map((i) => i.source)).toEqual(['MyAnimeList', 'MyAnimeList']);
    await service.getFeed();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl.mock.calls[0][0]).toBe(MAL_URL);
    expect(fetchImpl.mock.calls[0][1].headers['User-Agent']).toBe('AnimeStack/1.0');
  });

  it.each([
    ['MAL responde 503', { [MAL_URL]: res('', 503) }],
    ['MAL sin red', { [MAL_URL]: new Error('red caída') }],
    ['MAL con XML roto', { [MAL_URL]: res('esto <no es> un rss') }],
    ['MAL sin noticias', { [MAL_URL]: res('<rss><channel></channel></rss>') }],
  ])('%s → cae a ANN', async (_name, mal) => {
    const fetchImpl = routes({ ...mal, [ANN_URL]: res(ANN_RSS) });
    const feed = await createNewsService({ catalog: {}, fetchImpl }).getFeed();
    expect(feed).toHaveLength(1);
    expect(feed[0]).toMatchObject({ source: 'Anime News Network', kind: 'news', category: 'Anime' });
    expect(fetchImpl.mock.calls.map((c) => c[0])).toEqual([MAL_URL, ANN_URL]);
  });

  it('fallan las dos → 502', async () => {
    const fetchImpl = routes({ [MAL_URL]: res('', 500), [ANN_URL]: res('', 403) });
    await expect(createNewsService({ catalog: {}, fetchImpl }).getFeed()).rejects.toMatchObject({ status: 502 });
  });

  it('MAL caído y ANN con XML que no sirve → 502', async () => {
    const fetchImpl = routes({ [MAL_URL]: res('', 500), [ANN_URL]: res('<rss><channel></channel></rss>') });
    await expect(createNewsService({ catalog: {}, fetchImpl }).getFeed()).rejects.toMatchObject({ status: 502 });
  });

  it('las noticias de un anime se filtran del feed resultante', async () => {
    const catalog = { detail: vi.fn().mockResolvedValue({ title: 'Sousou no Frieren', titleEnglish: 'Frieren: Beyond Journey\'s End' }) };
    const fetchImpl = routes({ [MAL_URL]: res(MAL_RSS) });
    const items = await createNewsService({ catalog, fetchImpl }).getAnimeNews(52991);
    expect(items.map((i) => i.title)).toEqual(['Frieren Season 2 Announced']);
  });
});
