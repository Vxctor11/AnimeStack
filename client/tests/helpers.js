import { vi } from 'vitest'

// Respuesta mínima con la forma de fetch.
export function response(body, { status = 200, headers = {} } = {}) {
  const h = new Headers(headers)
  const text = typeof body === 'string' ? body : JSON.stringify(body)
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: h,
    json: async () => JSON.parse(text),
    blob: async () => new Blob([text], { type: h.get('Content-Type') ?? 'application/octet-stream' }),
  }
}

// fetch simulado que respeta AbortSignal (como el de verdad).
export function stubFetch(impl) {
  const fetchMock = vi.fn((url, init = {}) => {
    if (init.signal?.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'))
    return new Promise((resolve, reject) => {
      init.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
      Promise.resolve(impl(url, init)).then(resolve, reject)
    })
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

export const deferred = () => {
  let resolve
  let reject
  const promise = new Promise((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}
