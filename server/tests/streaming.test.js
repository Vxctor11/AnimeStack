// QA-35: «Dónde verlo» en la ficha (contrato C-17; BACK-29). Filtros de los enlaces de streaming
// (solo STREAMING, sin desactivados, solo https, sin repetidos sin distinguir mayúsculas, máximo 10,
// color hex o null, sitio de 1 a 60 caracteres), consulta de AniList con externalLinks, Jikan con y sin
// streaming, y RapidAPI con []. Sin red: fetch simulado.
import { describe, it, expect, vi } from 'vitest';
import { createAniListProvider, toAnimeDetail as anilistDetail } from '../src/services/catalog/anilist.js';
import { toAnimeDetail as jikanDetail } from '../src/services/catalog/jikan.js';
import { toAnimeDetail as rapidDetail } from '../src/services/catalog/rapidapi.js';
import { safeUrl, streamingFromExternalLinks, streamingLinks } from '../src/services/catalog/http.js';
import { animeFixture } from './helpers/fixtures.js';

const link = (site, url, extra = {}) => ({ site, url, type: 'STREAMING', isDisabled: false, color: null, ...extra });

describe('filtro de externalLinks de AniList (C-17)', () => {
  it('se queda solo con STREAMING y los que no están desactivados', () => {
    const out = streamingFromExternalLinks([
      link('Crunchyroll', 'https://cr.example/a'),
      link('Wiki', 'https://wiki.example/a', { type: 'INFO' }),
      link('Netflix', 'https://nf.example/a', { isDisabled: true }),
      link('Hulu', 'https://hulu.example/a', { isDisabled: false }),
    ]);
    expect(out.map((s) => s.site)).toEqual(['Crunchyroll', 'Hulu']);
  });

  it('descarta http:, javascript: y lo que no es una URL', () => {
    const out = streamingFromExternalLinks([
      link('Viejo', 'http://old.example/a'),
      link('Script', 'javascript:alert(1)'),
      link('Roto', 'no es una url'),
      link('Bueno', 'https://ok.example/a'),
    ]);
    expect(out).toEqual([{ site: 'Bueno', url: 'https://ok.example/a', color: null }]);
  });

  it('sin repetidos ni distinguiendo mayúsculas: se queda el primero', () => {
    const out = streamingFromExternalLinks([
      link('Netflix', 'https://nf.example/first', { color: '#E50914' }),
      link('netflix', 'https://nf.example/second', { color: '#000000' }),
      link('NETFLIX', 'https://nf.example/third'),
    ]);
    expect(out).toEqual([{ site: 'Netflix', url: 'https://nf.example/first', color: '#E50914' }]);
  });

  it('máximo 10, en el orden que da AniList', () => {
    const many = Array.from({ length: 12 }, (_, i) => link(`Site ${i + 1}`, `https://s${i + 1}.example/`));
    const out = streamingFromExternalLinks(many);
    expect(out).toHaveLength(10);
    expect(out.map((s) => s.site)).toEqual(Array.from({ length: 10 }, (_, i) => `Site ${i + 1}`));
  });

  it('un duplicado no cuenta contra el máximo: 10 distintos después de repetidos', () => {
    const list = [link('A', 'https://a.example/'), link('a', 'https://a.example/2'), ...Array.from({ length: 10 }, (_, i) => link(`B${i}`, `https://b${i}.example/`))];
    expect(streamingFromExternalLinks(list)).toHaveLength(10);
  });

  it.each([
    ['#F47521', '#F47521'],
    ['#e50914', '#e50914'],
    ['#AbCdEf', '#AbCdEf'],
    ['red', null],
    ['#FFF', null],
    ['#GGGGGG', null],
    ['F47521', null],
    ['#F47521FF', null],
    [null, null],
  ])('color %j → %j', (color, expected) => {
    const [item] = streamingFromExternalLinks([link('Sitio', 'https://s.example/', { color })]);
    expect(item.color).toBe(expected);
  });

  it('el sitio va recortado a 60 caracteres y sin espacios sobrantes; vacío o solo espacios se descarta', () => {
    const long = 'x'.repeat(80);
    const [item] = streamingFromExternalLinks([link(`  ${long}  `, 'https://s.example/')]);
    expect(item.site).toHaveLength(60);
    expect(streamingFromExternalLinks([link('   ', 'https://s.example/'), link('', 'https://t.example/')])).toEqual([]);
  });

  it('la URL pasa por safeUrl: https://n.com queda como https://n.com/', () => {
    expect(safeUrl('https://n.com')).toBe('https://n.com/');
    const [item] = streamingFromExternalLinks([link('N', 'https://n.com')]);
    expect(item.url).toBe('https://n.com/');
  });

  it('sin lista o con algo que no es lista → []', () => {
    expect(streamingFromExternalLinks(undefined)).toEqual([]);
    expect(streamingFromExternalLinks(null)).toEqual([]);
    expect(streamingLinks('no es lista')).toEqual([]);
  });
});

describe('AniList: la consulta de la ficha y su campo streaming', () => {
  const media = (overrides = {}) => ({
    idMal: 1,
    title: { romaji: 'Cowboy Bebop', english: 'Cowboy Bebop' },
    coverImage: { large: null },
    format: 'TV',
    episodes: 26,
    averageScore: 86,
    seasonYear: 1998,
    startDate: { year: 1998 },
    status: 'FINISHED',
    genres: ['Action'],
    isAdult: false,
    ...overrides,
  });

  function setup(mediaValue) {
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      status: 200,
      headers: { get: () => null },
      json: async () => ({ data: { Media: mediaValue } }),
    }));
    let t = Date.UTC(2026, 11, 8);
    const provider = createAniListProvider({ fetchImpl, now: () => t, sleep: async (ms) => { t += ms; } });
    return { provider, fetchImpl };
  }

  it('la consulta de la ficha pide externalLinks { site url type isDisabled color }', async () => {
    const { provider, fetchImpl } = setup(media());
    await provider.detail(1);
    const body = JSON.parse(fetchImpl.mock.calls[0][1].body);
    expect(body.query).toMatch(/externalLinks\s*\{\s*site\s+url\s+type\s+isDisabled\s+color\s*\}/);
  });

  it('la ficha trae los enlaces de streaming filtrados', async () => {
    const { provider } = setup(
      media({
        externalLinks: [
          link('Crunchyroll', 'https://www.crunchyroll.com/x', { color: '#F47521' }),
          link('Wiki', 'https://wiki.example/', { type: 'INFO' }),
          link('Viejo', 'http://old.example/'),
        ],
      }),
    );
    const detail = await provider.detail(1);
    expect(detail.streaming).toEqual([{ site: 'Crunchyroll', url: 'https://www.crunchyroll.com/x', color: '#F47521' }]);
  });

  it('sin externalLinks en la respuesta → streaming []', () => {
    expect(anilistDetail(media()).streaming).toEqual([]);
  });
});

describe('Jikan: streaming de /full (C-17)', () => {
  it('con streaming [{ name, url }] se mapea con color null', () => {
    const detail = jikanDetail(
      animeFixture({ streaming: [{ name: 'Crunchyroll', url: 'https://www.crunchyroll.com/x' }, { name: 'Netflix', url: 'https://www.netflix.com/y' }] }),
    );
    expect(detail.streaming).toEqual([
      { site: 'Crunchyroll', url: 'https://www.crunchyroll.com/x', color: null },
      { site: 'Netflix', url: 'https://www.netflix.com/y', color: null },
    ]);
  });

  it('sin streaming → []', () => {
    expect(jikanDetail(animeFixture({ streaming: undefined })).streaming).toEqual([]);
    expect(jikanDetail(animeFixture({ streaming: [] })).streaming).toEqual([]);
  });

  it('las mismas reglas: http: y sin url se descartan; repetidos se quedan con el primero', () => {
    const detail = jikanDetail(
      animeFixture({
        streaming: [
          { name: 'Viejo', url: 'http://old.example/' },
          { name: 'Sin url' },
          { name: 'Crunchyroll', url: 'https://cr.example/1' },
          { name: 'crunchyroll', url: 'https://cr.example/2' },
        ],
      }),
    );
    expect(detail.streaming).toEqual([{ site: 'Crunchyroll', url: 'https://cr.example/1', color: null }]);
  });
});

describe('RapidAPI: streaming siempre []', () => {
  it('myanimelist5 no da plataformas: la ficha trae []', () => {
    expect(rapidDetail({ id: 1, title: 'Cowboy Bebop', episodes: 26, status: 'finished', genres: [] }).streaming).toEqual([]);
  });
});
