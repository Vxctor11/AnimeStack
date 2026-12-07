import { Navigate, Outlet, useLocation } from 'react-router'
import { useAuth } from '../context/AuthContext.jsx'
import { useT } from '../context/LanguageContext.jsx'
import { safeFrom } from '../lib/redirect.js'
import { ErrorMessage, Loader } from './Feedback.jsx'

function SessionGate({ children }) {
  const { status, sessionError, checkSession } = useAuth()
  const t = useT()
  if (status === 'loading') return <Loader text={t('session.checking')} />
  if (sessionError) return <ErrorMessage message={sessionError} onRetry={checkSession} />
  return children
}

// Solo usuarios con sesión; si no, al login (y luego de vuelta a donde iban).
export function ProtectedRoute() {
  const { user } = useAuth()
  const location = useLocation()
  return (
    <SessionGate>
      {user ? <Outlet /> : <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />}
    </SessionGate>
  )
}

// Páginas que se ven sin cuenta (explorar, ficha, noticias): esperan a saber si hay sesión,
// para no pintar un instante como visitante a quien sí la tiene, pero nunca redirigen.
export function OpenRoute() {
  return (
    <SessionGate>
      <Outlet />
    </SessionGate>
  )
}

// Login y registro: si ya hay sesión, a donde iba (state.from, solo interno) o a la portada.
// Así, al iniciar sesión o registrarse no compite con la navegación de la propia página.
export function PublicOnlyRoute() {
  const { user } = useAuth()
  const location = useLocation()
  return <SessionGate>{user ? <Navigate to={safeFrom(location.state?.from) ?? '/'} replace /> : <Outlet />}</SessionGate>
}
