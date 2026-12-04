// Reglas de negocio de las listas. Función pura: recibe el estado actual y los cambios
// pedidos, y devuelve el estado final o lanza un HttpError con un mensaje para el usuario
// (claves de i18n: el texto está en i18n/es.js y en.js).
//
//  - "Quiero ver" (plan_to_watch): 0 episodios y sin puntuación.
//  - "Visto" (watched): episodios = total si se conoce.
//  - Los episodios solo se editan en "Viendo" o "Abandonado".
//  - Nunca más episodios que el total (si se conoce), ni negativos.
//  - Puntuación de 1 a 10, o null para quitarla.
import { HttpError } from '../errors.js';
import { msg } from '../i18n/index.js';
import { MAX_EPISODES } from '../validators/common.js';

const EPISODE_STATUSES = new Set(['watching', 'dropped']);

/**
 * @param {object|null} current   { status, episodesWatched, score } o null si no está en la lista
 * @param {object} changes        { status?, episodesWatched?, delta?, score? }
 * @param {number|null} episodesTotal
 * @returns {{ status, episodesWatched, score }}
 */
export function resolveEntry(current, changes, episodesTotal) {
  const status = changes.status ?? current?.status;
  if (!status) throw new HttpError(400, 'list.chooseStatus', { status: 'list.chooseStatusField' });

  const touchesEpisodes = changes.episodesWatched !== undefined || changes.delta !== undefined;
  const hasScore = changes.score !== undefined && changes.score !== null;

  if (status === 'plan_to_watch') {
    if (touchesEpisodes && (changes.delta || changes.episodesWatched)) {
      throw new HttpError(400, 'list.episodesNeedWatching');
    }
    if (hasScore) throw new HttpError(400, 'list.scoreNotStarted', { score: 'list.scoreNotAvailable' });
    return { status, episodesWatched: 0, score: null };
  }

  if (touchesEpisodes && !EPISODE_STATUSES.has(status)) {
    throw new HttpError(400, 'list.episodesNeedWatching');
  }

  let episodesWatched = changes.episodesWatched ?? current?.episodesWatched ?? 0;
  if (changes.delta !== undefined) episodesWatched += changes.delta;

  if (status === 'watched' && episodesTotal != null) {
    episodesWatched = episodesTotal;
  }

  if (episodesWatched < 0) {
    throw new HttpError(400, 'list.negativeEpisodes', { episodesWatched: 'list.min0' });
  }
  if (episodesTotal != null && episodesWatched > episodesTotal) {
    throw new HttpError(
      400,
      episodesTotal === 1 ? 'list.oneEpisode' : msg('list.totalEpisodes', { total: episodesTotal }),
      { episodesWatched: msg('list.max', { max: episodesTotal }) },
    );
  }
  if (episodesWatched > MAX_EPISODES) {
    throw new HttpError(400, 'list.tooManyEpisodes', { episodesWatched: msg('list.max', { max: MAX_EPISODES }) });
  }

  const score = changes.score !== undefined ? changes.score : (current?.score ?? null);
  return { status, episodesWatched, score };
}
