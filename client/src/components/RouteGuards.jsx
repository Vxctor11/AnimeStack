import { Navigate, Outlet, useLocation } from 'react-router'
import { useAuth } from '../context/AuthContext.jsx'
import { useT } from '../context/LanguageContext.jsx'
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

// Login y registro: si ya hay sesión, a la portada.
export function PublicOnlyRoute() {
  const { user } = useAuth()
  return <SessionGate>{user ? <Navigate to="/" replace /> : <Outlet />}</SessionGate>
}
