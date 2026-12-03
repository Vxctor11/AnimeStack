import { describe, it, expect } from 'vitest';
import { resolveEntry } from '../src/services/listRules.js';

const watching = (episodesWatched, score = null) => ({ status: 'watching', episodesWatched, score });

describe('resolveEntry: agregar a la lista', () => {
  it('agrega a "Viendo" con 0 episodios por defecto', () => {
    expect(resolveEntry(null, { status: 'watching' }, 12)).toEqual({ status: 'watching', episodesWatched: 0, score: null });
  });

  it('agrega a "Visto" con todos los episodios', () => {
    expect(resolveEntry(null, { status: 'watched', score: 9 }, 24)).toEqual({ status: 'watched', episodesWatched: 24, score: 9 });
  });

  it('exige un estado si el anime no está en la lista', () => {
    expect(() => resolveEntry(null, { score: 5 }, 12)).toThrow(/estado/);
  });
});

describe('resolveEntry: contador de episodios', () => {
  it('+1 suma un episodio en "Viendo"', () => {
    expect(resolveEntry(watching(3), { delta: 1 }, 12).episodesWatched).toBe(4);
  });

  it('no deja pasar del total', () => {
    expect(() => resolveEntry(watching(12), { delta: 1 }, 12)).toThrow(/12 episodios/);
    expect(() => resolveEntry(watching(0), { episodesWatched: 13 }, 12)).toThrow(/12 episodios/);
  });

  it('sin total conocido (en emisión) no hay tope, salvo el máximo general', () => {
    expect(resolveEntry(watching(40), { delta: 1 }, null).episodesWatched).toBe(41);
    expect(() => resolveEntry(watching(5000), { delta: 1 }, null)).toThrow(/Demasiados/);
  });

  it('no permite episodios negativos', () => {
    expect(() => resolveEntry(watching(0), { delta: -1 }, 12)).toThrow(/negativos/);
  });

  it('permite editar episodios en "Abandonado"', () => {
    expect(resolveEntry({ status: 'dropped', episodesWatched: 4, score: 3 }, { episodesWatched: 5 }, 12).episodesWatched).toBe(5);
  });

  it('no permite contar episodios en "Visto" ni en "Quiero ver"', () => {
    expect(() => resolveEntry({ status: 'watched', episodesWatched: 12, score: null }, { delta: 1 }, null)).toThrow(/Viendo/);
    expect(() => resolveEntry({ status: 'plan_to_watch', episodesWatched: 0, score: null }, { delta: 1 }, 12)).toThrow(/Viendo/);
  });
});

describe('resolveEntry: cambios de estado', () => {
  it('"Viendo" → "Visto" completa los episodios y conserva la puntuación', () => {
    expect(resolveEntry(watching(7, 8), { status: 'watched' }, 12)).toEqual({ status: 'watched', episodesWatched: 12, score: 8 });
  });

  it('"Viendo" → "Visto" sin total conocido conserva los episodios', () => {
    expect(resolveEntry(watching(7), { status: 'watched' }, null).episodesWatched).toBe(7);
  });

  it('→ "Quiero ver" reinicia episodios y quita la puntuación', () => {
    expect(resolveEntry(watching(7, 8), { status: 'plan_to_watch' }, 12)).toEqual({ status: 'plan_to_watch', episodesWatched: 0, score: null });
  });

  it('"Viendo" → "Abandonado" conserva dónde lo dejó', () => {
    expect(resolveEntry(watching(5, 4), { status: 'dropped' }, 12)).toEqual({ status: 'dropped', episodesWatched: 5, score: 4 });
  });

  it('"Visto" → "Viendo" (volver a verlo) mantiene los episodios', () => {
    expect(resolveEntry({ status: 'watched', episodesWatched: 12, score: 9 }, { status: 'watching' }, 12).episodesWatched).toBe(12);
  });
});

describe('resolveEntry: puntuación', () => {
  it('se puede poner y quitar', () => {
    expect(resolveEntry(watching(1), { score: 10 }, 12).score).toBe(10);
    expect(resolveEntry(watching(1, 10), { score: null }, 12).score).toBeNull();
  });

  it('no se puede puntuar en "Quiero ver"', () => {
    expect(() => resolveEntry(null, { status: 'plan_to_watch', score: 7 }, 12)).toThrow(/puntuar/);
  });
});
