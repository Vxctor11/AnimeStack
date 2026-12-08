// «Te puede gustar» (C-15): recomendaciones personales a partir de la lista del usuario, con las
// «recomendaciones de usuarios» que el catálogo guarda por anime (proveedor.recommendations).
//
//  1. Semillas: lo que el usuario puntuó con 7 o más (de mayor a menor nota y de más reciente a más
//     antigua), hasta 10. Con menos de 3, se completan con watched/watching sin nota.
//  2. Candidatos: las recomendaciones de todas las semillas, sin nada que ya esté en la lista.
//  3. Puntos = Σ semillas (peso × min(votos, 100) / 100) + 0.15 × géneros del candidato entre los 5
//     favoritos del usuario. Empates: más semillas en común, luego nota del catálogo, luego malId.
import { createHash } from 'node:crypto';
import { createCache } from './cache.js';

export const MAX_SEEDS = 10;
export const MAX_ITEMS = 12;
export const MIN_SEEDS = 3;
export const MIN_SEED_SCORE = 7;
export const UNSCORED_WEIGHT = 0.6;
export const GENRE_BONUS = 0.15;
const TOP_GENRES = 5;
const SEEN = new Set(['watched', 'watching']);
const RESULT_TTL = 6 * 60 * 60 * 1000; // 6 h por usuario

// `entries` llega ordenado como listEntries: lo más reciente primero. El orden estable de sort
// conserva ese desempate.
export function pickSeeds(entries) {
  const scored = entries
    .filter((e) => e.score != null && e.score >= MIN_SEED_SCORE)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_SEEDS);
  const seeds = scored.map((e) => ({ entry: e, weight: e.score / 10 }));
  if (seeds.length < MIN_SEEDS) {
    const unscored = entries.filter((e) => e.score == null && SEEN.has(e.status)).slice(0, MAX_SEEDS - seeds.length);
    for (const e of unscored) seeds.push({ entry: e, weight: UNSCORED_WEIGHT });
  }
  return seeds;
}

// Los 5 géneros que más pesan en la lista, ponderados por la nota (sin nota cuenta 5).
export function favoriteGenres(entries) {
  const totals = new Map();
  for (const e of entries) {
    for (const genre of e.genres ?? []) totals.set(genre, (totals.get(genre) ?? 0) + (e.score ?? 5));
  }
  return new Set(
    [...totals]
      .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
      .slice(0, TOP_GENRES)
      .map(([genre]) => genre),
  );
}

// Función pura: `recsBySeed` es Map<malId, [{ rating, anime }]> del proveedor.
export function buildRecommendations(entries, recsBySeed) {
  const seeds = pickSeeds(entries);
  if (seeds.length === 0) return { items: [], seeds: 0, reason: 'needsList' };

  const owned = new Set(entries.map((e) => e.malId));
  const favorites = favoriteGenres(entries);
  const candidates = new Map(); // malId -> { anime, points, contributions: [{ seed, points }] }

  for (const { entry, weight } of seeds) {
    const seen = new Set();
    for (const { rating, anime } of recsBySeed.get(entry.malId) ?? []) {
      if (owned.has(anime.malId) || seen.has(anime.malId)) continue;
      seen.add(anime.malId);
      const points = weight * (Math.min(rating, 100) / 100);
      const candidate = candidates.get(anime.malId) ?? { anime, points: 0, contributions: [] };
      candidate.points += points;
      candidate.contributions.push({ seed: entry, points });
      candidates.set(anime.malId, candidate);
    }
  }

  const items = [...candidates.values()]
    .map((c) => ({
      ...c,
      total: c.points + GENRE_BONUS * (c.anime.genres ?? []).filter((g) => favorites.has(g)).length,
    }))
    .sort(
      (a, b) =>
        b.total - a.total ||
        b.contributions.length - a.contributions.length ||
        (b.anime.score ?? 0) - (a.anime.score ?? 0) ||
        a.anime.malId - b.anime.malId,
    )
    .slice(0, MAX_ITEMS)
    .map((c) => ({
      ...c.anime,
      because: [...c.contributions]
        .sort((a, b) => b.points - a.points || a.seed.malId - b.seed.malId)
        .slice(0, 2)
        .map(({ seed }) => ({ malId: seed.malId, title: seed.title, titleEnglish: seed.titleEnglish ?? null })),
    }));

  return { items, seeds: seeds.length };
}

// Huella de la lista: los malId con su estado y su nota. Cambia si cambia cualquiera.
export function listFingerprint(entries) {
  const parts = entries.map((e) => `${e.malId}:${e.status}:${e.score ?? ''}`).sort();
  return createHash('sha1').update(parts.join('|')).digest('hex');
}

const resultCache = createCache({ maxEntries: 1000 });

// Resultado con caché de 6 h por usuario (la clave lleva la huella de la lista). `provider` debe
// tener recommendations(); los errores del proveedor se propagan.
export function getRecommendations(userId, entries, provider) {
  return resultCache.getOrLoad(`${userId}:${listFingerprint(entries)}`, RESULT_TTL, async () => {
    const seeds = pickSeeds(entries);
    // Sin semillas no se pregunta nada al catálogo.
    const recsBySeed = seeds.length ? await provider.recommendations(seeds.map((s) => s.entry.malId)) : new Map();
    const result = buildRecommendations(entries, recsBySeed);
    // El contrato de needsList es solo { items, seeds, reason }.
    return result.reason ? result : { ...result, generatedAt: new Date().toISOString() };
  });
}

// Para las pruebas: vacía la caché de resultados (y la de semillas del proveedor, si la tiene).
export function clearRecommendationCaches(provider) {
  resultCache.clear();
  provider?.clearCache?.();
}
