// Mensajes para el usuario en español o inglés. Los dos diccionarios tienen las mismas claves.
import { en } from './en.js';
import { es } from './es.js';

export const DICTIONARIES = { es, en };

// Mensaje con datos: msg('friends.already', { username }).
export const msg = (key, params) => ({ key, params });

// `message` es una clave o msg(). Un texto que no es una clave se devuelve tal cual.
export function translate(lang, message) {
  const { key, params } = typeof message === 'string' ? { key: message } : message;
  const dictionary = DICTIONARIES[lang] ?? es;
  if (!Object.hasOwn(dictionary, key)) return key;
  return dictionary[key].replace(/\{(\w+)\}/g, (_, name) => params?.[name]);
}
