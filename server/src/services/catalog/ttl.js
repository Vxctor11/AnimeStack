// Tiempo de vida de la caché del catálogo (entre 10 y 30 minutos).
const MINUTE = 60 * 1000;

export const TTL = {
  search: 10 * MINUTE,
  season: 30 * MINUTE,
  top: 30 * MINUTE,
  detail: 30 * MINUTE,
  news: 30 * MINUTE,
};
