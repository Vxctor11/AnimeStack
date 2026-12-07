// A dónde volver tras iniciar sesión o crear la cuenta (state.from del router).
// Solo se aceptan rutas internas: empiezan por «/», no por «//» ni «/\» (el navegador
// las tomaría por otro sitio) y no apuntan a las pantallas de acceso (haría un bucle).
const AUTH_PATH_RE = /^\/(login|registro|recuperar|restablecer)(?:[/?#]|$)/
const CONTROL_CHARS_RE = /[\u0000-\u001f\u007f]/ // oxlint-disable-line no-control-regex

export function safeFrom(from) {
  if (typeof from !== 'string' || from.length > 2000) return null
  if (!from.startsWith('/') || from[1] === '/' || from.charCodeAt(1) === 92) return null // 92 = barra invertida
  if (CONTROL_CHARS_RE.test(from) || AUTH_PATH_RE.test(from)) return null
  return from
}

// Páginas que se ven sin cuenta: al cerrar sesión ahí, el usuario se queda como visitante.
const OPEN_PATH_RE = /^\/(?:noticias|anime\/\d+|compartida\/[^/]+|recuperar|restablecer)?\/?$/

export const isOpenPath = (pathname) => OPEN_PATH_RE.test(pathname)
