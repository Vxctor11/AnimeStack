import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api, SESSION_EXPIRED_EVENT } from '../api/client.js'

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

  // Si cualquier petición recibe 401, la sesión caducó: ProtectedRoute manda al login.
  useEffect(() => {
    const onExpired = () => setUser(null)
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired)
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired)
  }, [])

  // Para el botón "Reintentar" si falló la comprobación inicial.
  const checkSession = useCallback(() => {
    setStatus('loading')
    return fetchSession()
  }, [fetchSession])

  const login = useCallback(async (login, password) => {
    const data = await api('/auth/login', { method: 'POST', body: { login, password } })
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

  // Tras cambiar el nombre o el avatar, el backend devuelve el usuario actualizado.
  const updateUser = useCallback((next) => setUser(next), [])

  const value = useMemo(
    () => ({ user, status, sessionError, checkSession, login, register, logout, updateUser }),
    [user, status, sessionError, checkSession, login, register, logout, updateUser],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// oxlint-disable-next-line react/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth debe usarse dentro de <AuthProvider>')
  return ctx
}
