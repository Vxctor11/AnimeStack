import { useCallback, useEffect, useState } from 'react'
import { api } from '../api/client.js'

// Carga un GET y expone { data, error, loading, reload, setData }.
// Si path es null no pide nada. Cancela la petición anterior al cambiar de path.
export function useApi(path) {
  const [reloadCount, setReloadCount] = useState(0)
  const key = path ? `${path}#${reloadCount}` : null
  const [result, setResult] = useState({ key: null, data: null, error: null })

  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    api(path, { signal: controller.signal })
      .then((data) => setResult({ key, data, error: null }))
      .catch((error) => {
        if (error.name !== 'AbortError') setResult({ key, data: null, error })
      })
    return () => controller.abort()
  }, [path, key])

  const reload = useCallback(() => setReloadCount((n) => n + 1), [])
  // Para actualizar la vista tras un cambio sin volver a pedir todo.
  const setData = useCallback((update) => setResult((r) => ({ ...r, data: update(r.data) })), [])

  const loading = Boolean(path) && result.key !== key
  return {
    data: loading ? null : result.data,
    error: loading ? null : result.error,
    loading,
    reload,
    setData,
  }
}
