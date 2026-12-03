import { useCallback, useEffect, useRef, useState } from 'react'

// Búsqueda mientras se escribe: espera delayMs sin cambios, cancela la petición anterior
// y expone el resultado de la consulta actual.
//
// fetcher(query, signal) debe ser estable (definido fuera del componente).
// cache (Map, opcional): lo que ya está guardado se muestra sin esperar ni volver a pedir.
// refreshKey: al cambiar, vuelve a pedir la consulta actual sin ocultar lo que ya se ve.
//
// current es null o { q, status: 'loading' | 'done' | 'error', data, message }.
export function useDebouncedQuery({ query, minChars, delayMs, fetcher, cache, enabled = true, refreshKey = 0 }) {
  const [result, setResult] = useState(null)
  const [retryCount, setRetryCount] = useState(0)
  // Última consulta respondida bien: repetirla no necesita espera ni indicador de carga.
  const settledRef = useRef(null)
  const ready = query.length >= minChars

  useEffect(() => {
    if (!enabled || !ready) return
    if (cache?.has(query)) {
      const timer = setTimeout(() => setResult({ q: query, status: 'done', data: cache.get(query) }), 0)
      return () => clearTimeout(timer)
    }
    const settled = settledRef.current === query
    const controller = new AbortController()
    const timer = setTimeout(
      () => {
        if (!settled) setResult({ q: query, status: 'loading', data: null })
        fetcher(query, controller.signal)
          .then((data) => {
            settledRef.current = query
            cache?.set(query, data)
            setResult({ q: query, status: 'done', data })
          })
          .catch((err) => {
            if (err.name === 'AbortError') return
            settledRef.current = null
            setResult({ q: query, status: 'error', data: null, message: err.message })
          })
      },
      settled ? 0 : delayMs,
    )
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [query, enabled, ready, delayMs, fetcher, cache, refreshKey, retryCount])

  const retry = useCallback(() => {
    setResult({ q: query, status: 'loading', data: null })
    setRetryCount((n) => n + 1)
  }, [query])

  // Para reflejar un cambio al instante, sin esperar a volver a pedir.
  const setData = useCallback(
    (update) => setResult((r) => (r?.status === 'done' ? { ...r, data: update(r.data) } : r)),
    [],
  )

  return { current: result?.q === query ? result : null, retry, setData }
}
