// QA-33: búsqueda por géneros en el proveedor anilist (contrato C-16; BACK-28) con fetch simulado.
// Variables $q, $genres y $sort (null para lo que falta), orden POPULARITY_DESC sin texto y
// SEARCH_MATCH con texto, la consulta fija (el texto del usuario nunca dentro) y la clave de caché
// que comparte Drama,Action con Action,Drama. No sale nada a la red.
import { describe, it, expect, vi } from 'vitest';
import { createAniListProvider } from '../src/services/catalog/anilist.js';

const jsonResponse = (body, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: () => null },
  json: async () => body,
});

const media = (idMal) => ({
  idMal,
  title: { romaji: `T${idMal}`, english: `T${idMal}` },
  coverImage: { large: null },
  format: 'TV',
  episodes: 12,
  averageScore: 70,
  seasonYear: 2020,
  startDate: { year: 2020 },
  status: 'FINISHED',
  genres: ['Action'],
  isAdult: false,
});
const pageOf = (list) => ({ data: { Page: { pageInfo: { hasNextPage: false }, media: list } } });

// Reloj simulado: sleep avanza el tiempo, así la cola de 30/min no espera de verdad ni se queda colgada.
function setup() {
  let t = Date.UTC(2026, 11, 8);
  const fetchImpl = vi.fn(async () => jsonResponse(pageOf([media(1)])));
  const provider = createAniListProvider({
    fetchImpl,
    now: () => t,
    sleep: async (ms) => {
      t += ms;
    },
  });
  const sent = () => fetchImpl.mock.calls.map(([, init]) => JSON.parse(init.body));
  return { provider, fetchImpl, sent };
}

describe('variables de la búsqueda (C-16)', () => {
  it('solo géneros (sin texto): q va null, genres la lista ordenada y el orden es POPULARITY_DESC', async () => {
    const { provider, sent } = setup();
    await provider.search('', 2, ['Drama', 'Action']);
    expect(sent()[0].variables).toEqual({ page: 2, q: null, genres: ['Action', 'Drama'], sort: ['POPULARITY_DESC'] });
  });

  it('solo texto (sin géneros): genres va null y el orden es SEARCH_MATCH', async () => {
    const { provider, sent } = setup();
    await provider.search('bebop', 1);
    expect(sent()[0].variables).toEqual({ page: 1, q: 'bebop', genres: null, sort: ['SEARCH_MATCH'] });
  });

  it('texto y géneros: los dos, con SEARCH_MATCH', async () => {
    const { provider, sent } = setup();
    await provider.search('  bebop ', 1, ['Sci-Fi']);
    expect(sent()[0].variables).toEqual({ page: 1, q: 'bebop', genres: ['Sci-Fi'], sort: ['SEARCH_MATCH'] });
  });

  it('un array vacío de géneros cuenta como sin géneros (genres null)', async () => {
    const { provider, sent } = setup();
    await provider.search('bebop', 1, []);
    expect(sent()[0].variables.genres).toBeNull();
  });

  it('la consulta usa genre_in: $genres y sort: $sort, y no cambia con los géneros', async () => {
    const { provider, sent } = setup();
    await provider.search('', 1, ['Drama']);
    await provider.search('bebop', 1);
    const [a, b] = sent();
    expect(a.query).toBe(b.query);
    expect(a.query).toMatch(/genre_in:\s*\$genres/);
    expect(a.query).toMatch(/sort:\s*\$sort/);
    expect(a.query).toMatch(/\$genres:\s*\[String\]/);
    expect(a.query).toMatch(/\$sort:\s*\[MediaSort\]/);
  });

  it('el nombre de un género nunca aparece literal dentro de la consulta', async () => {
    const { provider, sent } = setup();
    await provider.search('', 1, ['Slice of Life', 'Mahou Shoujo']);
    const [body] = sent();
    expect(body.query).not.toContain('Slice of Life');
    expect(body.query).not.toContain('Mahou Shoujo');
    expect(body.variables.genres).toEqual(['Mahou Shoujo', 'Slice of Life']);
  });

  it('la respuesta se normaliza igual que la búsqueda de siempre (items y paginación)', async () => {
    const { provider } = setup();
    const out = await provider.search('', 1, ['Action']);
    expect(out.items.map((a) => a.malId)).toEqual([1]);
    expect(out.pagination).toMatchObject({ page: 1, hasNextPage: false });
  });
});

describe('caché de la búsqueda por géneros', () => {
  it('Drama,Action y Action,Drama comparten entrada: una sola petición', async () => {
    const { provider, fetchImpl } = setup();
    await provider.search('', 1, ['Drama', 'Action']);
    await provider.search('', 1, ['Action', 'Drama']);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('otro conjunto de géneros, otra página o otro texto sí piden de nuevo', async () => {
    const { provider, fetchImpl } = setup();
    await provider.search('', 1, ['Action']);
    await provider.search('', 1, ['Action', 'Drama']);
    await provider.search('', 2, ['Action']);
    await provider.search('bebop', 1, ['Action']);
    expect(fetchImpl).toHaveBeenCalledTimes(4);
  });

  it('el texto va en minúsculas en la clave: «Bebop» y «bebop» comparten entrada', async () => {
    const { provider, fetchImpl } = setup();
    await provider.search('Bebop', 1, ['Action']);
    await provider.search('bebop', 1, ['Action']);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});
