// Wrapper de fetch para hablar con el backend (/api, mismo origen).
export const SESSION_EXPIRED_EVENT = 'animestack:session-expired'

export class ApiError extends Error {
  constructor(status, message, fields) {
    super(message)
    this.status = status
    this.fields = fields ?? {}
  }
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
  let res
  try {
    res = await fetch(`/api${path}`, { method, signal, credentials: 'include', headers, body: payload })
  } catch (err) {
    if (err.name === 'AbortError') throw err
    throw new ApiError(0, 'No se pudo conectar con el servidor. Revisa tu conexión.')
  }

  if (res.status === 204) return null

  let data = null
  try {
    data = await res.json()
  } catch {
    // Respuesta sin JSON (p. ej. el proxy no encuentra el backend)
  }

  if (!res.ok) {
    // La sesión caducó en medio de la navegación: AuthContext lo escucha y manda al login.
    if (res.status === 401 && !path.startsWith('/auth/')) {
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT))
    }
    throw new ApiError(res.status, data?.error ?? `Error del servidor (${res.status})`, data?.fields)
  }
  return data
}
