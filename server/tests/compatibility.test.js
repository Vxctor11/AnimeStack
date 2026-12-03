import { describe, it, expect } from 'vitest';
import {
  commonAnime,
  compareLists,
  compatibility,
  favoriteGenres,
  genreSimilarity,
  overlap,
  recommendations,
  scoreAgreement,
} from '../src/services/compatibility.js';

const entry = (malId, status, score = null, genres = ['Action'], title = `Anime ${malId}`) => ({
  malId,
  title,
  imageUrl: null,
  status,
  score,
  genres,
});

describe('puntuaciones', () => {
  it('mismas notas = 1; notas opuestas (1 vs 10) = 0', () => {
    expect(scoreAgreement([entry(1, 'watched', 8), entry(2, 'watched', 5)], [entry(1, 'watched', 8), entry(2, 'watched', 5)])).toBe(1);
    expect(scoreAgreement([entry(1, 'watched', 1), entry(2, 'watched', 10)], [entry(1, 'watched', 10), entry(2, 'watched', 1)])).toBe(0);
  });

  it('con menos de 2 animes puntuados por ambos no cuenta', () => {
    expect(scoreAgreement([entry(1, 'watched', 8)], [entry(1, 'watched', 8)])).toBeNull();
    expect(scoreAgreement([entry(1, 'watched', 8), entry(2, 'watched')], [entry(1, 'watched', 8), entry(2, 'watched', 6)])).toBeNull();
  });
});

describe('solapamiento', () => {
  it('Jaccard de lo visto o en curso; "Quiero ver" y "Abandonado" no cuentan', () => {
    const a = [entry(1, 'watched'), entry(2, 'watching'), entry(3, 'plan_to_watch')];
    const b = [entry(1, 'watched'), entry(4, 'watched'), entry(2, 'dropped')];
    // vistos A = {1,2}, vistos B = {1,4} → 1 en común / 3 en total
    expect(overlap(a, b)).toBeCloseTo(1 / 3);
  });

  it('sin nada visto por ninguno, no cuenta', () => {
    expect(overlap([entry(1, 'plan_to_watch')], [])).toBeNull();
  });
});

describe('géneros', () => {
  it('mismos géneros = 1; géneros sin nada en común = 0', () => {
    expect(genreSimilarity([entry(1, 'watched', null, ['Action', 'Drama'])], [entry(2, 'watched', null, ['Action', 'Drama'])])).toBeCloseTo(1);
    expect(genreSimilarity([entry(1, 'watched', null, ['Romance'])], [entry(2, 'watched', null, ['Horror'])])).toBe(0);
  });
});

describe('compatibilidad total', () => {
  it('dos listas idénticas dan 100 %', () => {
    const list = [entry(1, 'watched', 9, ['Action']), entry(2, 'watched', 7, ['Drama']), entry(3, 'watching', null, ['Comedy'])];
    expect(compatibility(list, list)).toEqual({ percent: 100, parts: { scores: 100, overlap: 100, genres: 100 } });
  });

  it('pondera 50 % notas, 25 % solapamiento, 25 % géneros', () => {
    const a = [entry(1, 'watched', 10, ['Action']), entry(2, 'watched', 10, ['Action'])];
    const b = [entry(1, 'watched', 1, ['Action']), entry(2, 'watched', 1, ['Action'])];
    // notas 0 %, solapamiento 100 %, géneros 100 % → 0·0.5 + 1·0.25 + 1·0.25 = 50 %
    expect(compatibility(a, b).percent).toBe(50);
  });

  it('sin notas en común, el peso se reparte entre solapamiento y géneros', () => {
    const a = [entry(1, 'watched', null, ['Action']), entry(2, 'watched', null, ['Action'])];
    const b = [entry(1, 'watched', null, ['Action']), entry(3, 'watched', null, ['Romance'])];
    const result = compatibility(a, b);
    expect(result.parts.scores).toBeNull();
    // solapamiento 1/3, géneros cos([2,0],[1,1]) = 0.7071 → media = 0.52 → 52 %
    expect(result.percent).toBe(52);
  });

  it('sin datos suficientes devuelve null', () => {
    expect(compatibility([], []).percent).toBeNull();
    expect(compatibility([entry(1, 'plan_to_watch')], [entry(2, 'plan_to_watch')]).percent).toBeNull();
  });

  it('es simétrica', () => {
    const a = [entry(1, 'watched', 9, ['Action', 'Drama']), entry(2, 'watched', 4, ['Comedy']), entry(5, 'watching', null, ['Drama'])];
    const b = [entry(1, 'watched', 7, ['Action']), entry(2, 'watched', 6, ['Comedy']), entry(9, 'watched', 8, ['Sports'])];
    expect(compatibility(a, b)).toEqual(compatibility(b, a));
  });
});

describe('géneros favoritos', () => {
  it('top 5 por cantidad de animes vistos; empates por nota media', () => {
    const list = [
      entry(1, 'watched', 9, ['Action', 'Drama']),
      entry(2, 'watching', null, ['Action', 'Comedy']),
      entry(3, 'watched', 5, ['Romance']),
      entry(4, 'watched', 10, ['Mystery']),
      entry(5, 'plan_to_watch', null, ['Horror', 'Horror']),
    ];
    const top = favoriteGenres(list);
    expect(top[0]).toEqual({ genre: 'Action', count: 2 });
    expect(top.map((g) => g.genre)).not.toContain('Horror');
    // Empate a 1: Mystery (10) > Drama (9) > Romance (5) > Comedy (sin nota)
    expect(top.slice(1).map((g) => g.genre)).toEqual(['Mystery', 'Drama', 'Romance', 'Comedy']);
  });
});

describe('animes en común y recomendaciones', () => {
  const mine = [entry(1, 'watched', 8, ['Action'], 'Bleach'), entry(2, 'plan_to_watch', null, ['Drama'], 'Clannad'), entry(3, 'dropped', 2)];
  const friend = [
    entry(1, 'watching', null, ['Action'], 'Bleach'),
    entry(2, 'watched', 9, ['Drama'], 'Clannad'),
    entry(3, 'watched', 10),
    entry(4, 'watched', 8, ['Comedy'], 'Gintama'),
    entry(5, 'watched', 6),
    entry(6, 'watching', null),
  ];

  it('en común = animes en las dos listas, con el estado de cada uno', () => {
    expect(commonAnime(mine, friend).map((c) => [c.malId, c.mine.status, c.friend.status])).toEqual([
      [3, 'dropped', 'watched'],
      [1, 'watched', 'watching'],
      [2, 'plan_to_watch', 'watched'],
    ]);
  });

  it('recomienda lo que el amigo vio con nota ≥ 7 y yo no he visto', () => {
    const recs = recommendations(mine, friend);
    // 3: lo abandoné → fuera. 5: nota 6 → fuera. 6: aún viendo → fuera.
    expect(recs.map((r) => [r.malId, r.friendScore, r.inMyPlanToWatch])).toEqual([
      [2, 9, true],
      [4, 8, false],
    ]);
  });

  it('compareLists junta todo', () => {
    const result = compareLists(mine, friend);
    expect(Object.keys(result)).toEqual(['compatibility', 'common', 'favoriteGenres', 'recommendations']);
    expect(result.favoriteGenres.mine[0].genre).toBe('Action');
  });
});
