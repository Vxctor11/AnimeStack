import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import { animeNames, createNewsService, filterNewsForAnime, parseAnnRss, safeUrl } from '../src/services/news.js';
import { app } from '../src/app.js';
import { animeDetail } from './helpers/fixtures.js';

// Extracto con la forma real del RSS de ANN (descripción con HTML escapado).
const RSS = `<?xml version="1.0" encoding="utf-8" ?>
<rss version="2.0"><channel><title>Anime News Network</title>
  <item>
    <title>Frieren Season 3 Anime Announced</title>
    <link>https://www.animenewsnetwork.com/news/2026-12-02/frieren-season-3/.1</link>
    <guid isPermaLink="true">https://www.animenewsnetwork.com/cms/.1</guid>
    <description>&lt;i&gt;Sousou no Frieren&lt;/i&gt; returns &amp;amp; more</description>
    <pubDate>Wed, 02 Dec 2026 10:56:54 -0500</pubDate>
    <category>Anime</category>
  </item>
  <item>
    <title>The One Piece Anime Remake's Trailer</title>
    <link>https://www.animenewsnetwork.com/news/.2</link>
    <guid isPermaLink="true">https://www.animenewsnetwork.com/cms/.2</guid>
    <description>Zoro, Nami retain cast</description>
    <pubDate>Wed, 02 Dec 2026 10:31:07 -0500</pubDate>
  </item>
  <item>
    <title>Enlace malicioso</title>
    <link>javascript:alert(1)</link>
    <description>no debe salir</description>
  </item>
</channel></rss>`;

const textResponse = (body, status = 200) => ({ ok: status === 200, status, text: async () => body });

describe('RSS de Anime News Network', () => {
  it('extrae título, fecha, fuente, enlace y resumen en texto plano', () => {
    const [first] = parseAnnRss(RSS);
    expect(first).toEqual({
      id: 'https://www.animenewsnetwork.com/cms/.1',
      title: 'Frieren Season 3 Anime Announced',
      date: '2026-12-02T15:56:54.000Z',
      url: 'https://www.animenewsnetwork.com/news/2026-12-02/frieren-season-3/.1',
      source: 'Anime News Network',
      excerpt: 'Sousou no Frieren returns & more',
      category: 'Anime',
      kind: 'news',
    });
  });

  it('distingue noticias, reseñas, curiosidades y columnas por la URL', async () => {
    const { annKind } = await import('../src/services/news.js');
    expect(annKind('https://www.animenewsnetwork.com/news/2026-12-02/x/.1')).toBe('news');
    expect(annKind('https://www.animenewsnetwork.com/review/x/.2')).toBe('review');
    expect(annKind('https://www.animenewsnetwork.com/interest/x/.3')).toBe('interest');
    expect(annKind('https://www.animenewsnetwork.com/this-week-in-anime/x/.4')).toBe('column');
  });

  it('descarta noticias con enlaces que no son http(s)', () => {
    const items = parseAnnRss(RSS);
    expect(items).toHaveLength(2);
    expect(safeUrl('javascript:alert(1)')).toBeNull();
    expect(safeUrl('https://ok.example/a')).toBe('https://ok.example/a');
  });

  it('un solo <item> también se lee como lista', () => {
    const one = RSS.replace(/<item>[\s\S]*?<\/item>\s*<item>[\s\S]*?<\/item>/, '');
    expect(Array.isArray(parseAnnRss(one))).toBe(true);
  });
});

describe('noticias de un anime filtradas del RSS', () => {
  const feed = parseAnnRss(RSS);

  it('encuentra menciones por título, título en inglés o nombre base', () => {
    const frieren = animeDetail({ title: 'Sousou no Frieren 2nd Season', titleEnglish: "Frieren: Beyond Journey's End Season 2" });
    expect(animeNames(frieren)).toContain(' frieren ');
    expect(filterNewsForAnime(feed, frieren).map((n) => n.title)).toEqual(['Frieren Season 3 Anime Announced']);
  });

  it('no confunde palabras parciales ni nombres muy cortos', () => {
    expect(filterNewsForAnime(feed, animeDetail({ title: 'Piece', titleEnglish: null }))).toHaveLength(1);
    expect(filterNewsForAnime(feed, animeDetail({ title: 'One', titleEnglish: null }))).toHaveLength(0);
    expect(filterNewsForAnime(feed, animeDetail({ title: 'Frier', titleEnglish: null }))).toHaveLength(0);
  });
});

describe('servicio de noticias', () => {
  it('cachea el feed: dos lecturas = una descarga', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(textResponse(RSS));
    const service = createNewsService({ catalog: {}, fetchImpl });
    await service.getFeed();
    await service.getFeed();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('si ANN falla responde 502 con mensaje en español', async () => {
    const service = createNewsService({ catalog: {}, fetchImpl: vi.fn().mockResolvedValue(textResponse('', 500)) });
    await expect(service.getFeed()).rejects.toMatchObject({ status: 502, message: expect.stringMatching(/noticias/) });
  });

  it('usa las noticias del proveedor si las tiene (Jikan)', async () => {
    const catalog = { animeNews: vi.fn().mockResolvedValue([{ id: '1', title: 'De MAL' }]), detail: vi.fn() };
    const fetchImpl = vi.fn();
    const items = await createNewsService({ catalog, fetchImpl }).getAnimeNews(5114);
    expect(items).toEqual([{ id: '1', title: 'De MAL' }]);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('si el proveedor no las tiene (RapidAPI), filtra el RSS de ANN', async () => {
    const catalog = { detail: vi.fn().mockResolvedValue(animeDetail({ title: 'One Piece', titleEnglish: null })) };
    const fetchImpl = vi.fn().mockResolvedValue(textResponse(RSS));
    const items = await createNewsService({ catalog, fetchImpl }).getAnimeNews(21);
    expect(items.map((n) => n.title)).toEqual(["The One Piece Anime Remake's Trailer"]);
  });
});

// Las rutas de noticias son abiertas desde BACK-22 (C-10): sin sesión irían a la red de verdad,
// así que el acceso de visitantes se prueba en visitor.test.js y news.routes.test.js (servicio simulado).
describe('rutas de noticias', () => {
  it('siguen montadas en /api/news y /api/anime/:malId/news (400 con parámetros inválidos, sin salir a la red)', async () => {
    expect((await request(app).get('/api/news?page=0')).status).toBe(400);
    expect((await request(app).get('/api/anime/abc/news')).status).toBe(400);
  });
});
