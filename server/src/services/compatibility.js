// Comparación de gustos entre dos usuarios. Funciones puras: reciben las listas
// (entradas de user_anime ya normalizadas) y devuelven el resultado.
//
// Compatibilidad (0–100), suma ponderada de tres componentes:
//   - Puntuaciones (50 %): animes que los dos puntuaron; 1 − |a − b| / 9 de media.
//     Solo cuenta si hay al menos MIN_CO_RATED animes puntuados por ambos.
//   - Solapamiento (25 %): índice de Jaccard de lo que cada uno vio o está viendo.
//   - Géneros (25 %): similitud coseno entre los géneros de lo visto por cada uno.
// Si falta algún componente, su peso se reparte entre los demás. Si no hay ninguno,
// la compatibilidad es null ("aún no hay datos suficientes").

const WEIGHTS = { scores: 0.5, overlap: 0.25, genres: 0.25 };
const MIN_CO_RATED = 2;
const RECOMMEND_MIN_SCORE = 7;
const MAX_RECOMMENDATIONS = 20;
const TOP_GENRES = 5;

const SEEN = new Set(['watched', 'watching']);
const isSeen = (entry) => SEEN.has(entry.status);

function byId(list) {
  return new Map(list.map((entry) => [entry.malId, entry]));
}

function genreCounts(list) {
  const counts = new Map();
  for (const entry of list) {
    if (!isSeen(entry)) continue;
    for (const genre of entry.genres ?? []) counts.set(genre, (counts.get(genre) ?? 0) + 1);
  }
  return counts;
}

export function scoreAgreement(listA, listB) {
  const b = byId(listB);
  const diffs = [];
  for (const entry of listA) {
    const other = b.get(entry.malId);
    if (entry.score != null && other?.score != null) diffs.push(1 - Math.abs(entry.score - other.score) / 9);
  }
  if (diffs.length < MIN_CO_RATED) return null;
  return diffs.reduce((sum, d) => sum + d, 0) / diffs.length;
}

export function overlap(listA, listB) {
  const a = new Set(listA.filter(isSeen).map((e) => e.malId));
  const b = new Set(listB.filter(isSeen).map((e) => e.malId));
  const union = new Set([...a, ...b]);
  if (union.size === 0) return null;
  let both = 0;
  for (const id of a) if (b.has(id)) both += 1;
  return both / union.size;
}

export function genreSimilarity(listA, listB) {
  const a = genreCounts(listA);
  const b = genreCounts(listB);
  if (a.size === 0 || b.size === 0) return null;
  let dot = 0;
  for (const [genre, count] of a) dot += count * (b.get(genre) ?? 0);
  const norm = (m) => Math.sqrt([...m.values()].reduce((sum, c) => sum + c * c, 0));
  return dot / (norm(a) * norm(b));
}

export function compatibility(listA, listB) {
  const parts = {
    scores: scoreAgreement(listA, listB),
    overlap: overlap(listA, listB),
    genres: genreSimilarity(listA, listB),
  };
  let weighted = 0;
  let totalWeight = 0;
  for (const [key, value] of Object.entries(parts)) {
    if (value == null) continue;
    weighted += value * WEIGHTS[key];
    totalWeight += WEIGHTS[key];
  }
  const toPercent = (v) => (v == null ? null : Math.round(v * 100));
  return {
    percent: totalWeight === 0 ? null : Math.round((weighted / totalWeight) * 100),
    parts: { scores: toPercent(parts.scores), overlap: toPercent(parts.overlap), genres: toPercent(parts.genres) },
  };
}

// Los 5 géneros más vistos (vistos o en curso). Empates: mejor puntuación media, luego nombre.
export function favoriteGenres(list) {
  const stats = new Map();
  for (const entry of list) {
    if (!isSeen(entry)) continue;
    for (const genre of entry.genres ?? []) {
      const s = stats.get(genre) ?? { genre, count: 0, scoreSum: 0, scored: 0 };
      s.count += 1;
      if (entry.score != null) {
        s.scoreSum += entry.score;
        s.scored += 1;
      }
      stats.set(genre, s);
    }
  }
  const avg = (s) => (s.scored ? s.scoreSum / s.scored : 0);
  return [...stats.values()]
    .sort((x, y) => y.count - x.count || avg(y) - avg(x) || x.genre.localeCompare(y.genre))
    .slice(0, TOP_GENRES)
    .map((s) => ({ genre: s.genre, count: s.count }));
}

// El nombre que ve el usuario: por él se ordena.
const shownTitle = (entry) => entry.titleEnglish || entry.title;
const byTitle = (x, y) => shownTitle(x).localeCompare(shownTitle(y));

// Animes que están en las dos listas (cualquier estado), con el estado y la nota de cada uno.
export function commonAnime(myList, friendList) {
  const friend = byId(friendList);
  return myList
    .filter((entry) => friend.has(entry.malId))
    .map((entry) => {
      const other = friend.get(entry.malId);
      return {
        malId: entry.malId,
        title: entry.title,
        titleEnglish: entry.titleEnglish ?? null,
        imageUrl: entry.imageUrl,
        mine: { status: entry.status, score: entry.score },
        friend: { status: other.status, score: other.score },
      };
    })
    .sort(byTitle);
}

// Lo que el amigo vio y le gustó (Visto con nota ≥ 7) y yo no he visto
// (ni Visto, ni Viendo, ni Abandonado). Si ya está en mi "Quiero ver", se marca.
export function recommendations(myList, friendList) {
  const mine = byId(myList);
  return friendList
    .filter((entry) => entry.status === 'watched' && entry.score != null && entry.score >= RECOMMEND_MIN_SCORE)
    .filter((entry) => {
      const own = mine.get(entry.malId);
      return !own || own.status === 'plan_to_watch';
    })
    .sort((x, y) => y.score - x.score || byTitle(x, y))
    .slice(0, MAX_RECOMMENDATIONS)
    .map((entry) => ({
      malId: entry.malId,
      title: entry.title,
      titleEnglish: entry.titleEnglish ?? null,
      imageUrl: entry.imageUrl,
      genres: entry.genres ?? [],
      friendScore: entry.score,
      inMyPlanToWatch: mine.get(entry.malId)?.status === 'plan_to_watch',
    }));
}

export function compareLists(myList, friendList) {
  return {
    compatibility: compatibility(myList, friendList),
    common: commonAnime(myList, friendList),
    favoriteGenres: { mine: favoriteGenres(myList), friend: favoriteGenres(friendList) },
    recommendations: recommendations(myList, friendList),
  };
}
