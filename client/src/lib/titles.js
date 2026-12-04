// Nombre en inglés como principal; el japonés (romaji, `title`) va debajo.

export const displayTitle = (anime) => anime.titleEnglish || anime.title

// Subtítulo: solo cuando hay nombre en inglés y es distinto del japonés.
export const originalTitle = (anime) => (anime.titleEnglish && anime.titleEnglish !== anime.title ? anime.title : null)

// Orden alfabético por el nombre que se ve.
export const compareByTitle = (a, b) => displayTitle(a).localeCompare(displayTitle(b))
