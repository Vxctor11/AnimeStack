import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api } from '../api/client.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  // 'loading' mientras se comprueba la sesión al abrir la app
  const [status, setStatus] = useState('loading')
  const [sessionError, setSessionError] = useState(null)

  // Pide /auth/me; el estado se actualiza solo cuando llega la respuesta.
  const fetchSession = useCallback(
    () =>
      api('/auth/me')
        .then((data) => {
          setUser(data.user)
          setSessionError(null)
        })
        .catch((err) => {
          setUser(null)
          setSessionError(err.status === 401 ? null : err.message)
        })
        .finally(() => setStatus('ready')),
    [],
  )

  useEffect(() => {
    fetchSession()
  }, [fetchSession])

  // Para el botón "Reintentar" si falló la comprobación inicial.
  const checkSession = useCallback(() => {
    setStatus('loading')
    return fetchSession()
  }, [fetchSession])

  const login = useCallback(async (email, password) => {
    const data = await api('/auth/login', { method: 'POST', body: { email, password } })
    setUser(data.user)
  }, [])

  const register = useCallback(async (username, email, password) => {
    const data = await api('/auth/register', { method: 'POST', body: { username, email, password } })
    setUser(data.user)
  }, [])

  const logout = useCallback(async () => {
    await api('/auth/logout', { method: 'POST' })
    setUser(null)
  }, [])

  const value = useMemo(
    () => ({ user, status, sessionError, checkSession, login, register, logout }),
    [user, status, sessionError, checkSession, login, register, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// oxlint-disable-next-line react/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth debe usarse dentro de <AuthProvider>')
  return ctx
}
