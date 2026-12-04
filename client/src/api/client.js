// Wrapper de fetch para hablar con el backend (/api, mismo origen).
import { getLanguage } from '../i18n/language.js'
import { translate } from '../i18n/translate.js'

export const SESSION_EXPIRED_EVENT = 'animestack:session-expired'

// Mensajes propios del front (los del servidor ya llegan traducidos).
const message = (key, vars) => translate(getLanguage(), key, vars)

class ApiError extends Error {
  constructor(status, message, fields) {
    super(message)
    this.status = status
    this.fields = fields ?? {}
  }
}

async function readJson(res) {
  try {
    return await res.json()
  } catch {
    // Respuesta sin JSON (p. ej. el proxy no encuentra el backend)
    return null
  }
}

// fetch contra /api que convierte los fallos de red y de estado en ApiError.
async function request(path, init) {
  // El backend traduce sus mensajes según el idioma activo (C-5).
  const headers = { ...init?.headers, 'Accept-Language': getLanguage() }
  let res
  try {
    res = await fetch(`/api${path}`, { ...init, headers, credentials: 'include' })
  } catch (err) {
    if (err.name === 'AbortError') throw err
    throw new ApiError(0, message('error.network'))
  }

  if (!res.ok) {
    const data = await readJson(res)
    // La sesión caducó en medio de la navegación: AuthContext lo escucha y manda al login.
    if (res.status === 401 && !path.startsWith('/auth/')) {
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT))
    }
    throw new ApiError(res.status, data?.error ?? message('error.server', { status: res.status }), data?.fields)
  }
  return res
}

// body: se manda como JSON. file: un Blob que se manda tal cual (p. ej. el avatar).
export async function api(path, { method = 'GET', body, file, signal } = {}) {
  let headers
  let payload
  if (file) {
    headers = { 'Content-Type': file.type }
    payload = file
  } else if (body !== undefined) {
    headers = { 'Content-Type': 'application/json' }
    payload = JSON.stringify(body)
  }
  const res = await request(path, { method, signal, headers, body: payload })
  return res.status === 204 ? null : readJson(res)
}
