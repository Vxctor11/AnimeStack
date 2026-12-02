import { useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router'
import { useAuth } from '../context/AuthContext.jsx'

export default function NavBar() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  async function handleLogout() {
    setBusy(true)
    setError(null)
    try {
      await logout()
      navigate('/login')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <Link to="/" className="brand">
          AnimeStack
        </Link>
        {user ? (
          <nav className="nav-links" aria-label="Principal">
            <NavLink to="/" end>
              Inicio
            </NavLink>
            <span className="nav-user" title={user.email}>
              @{user.username}
            </span>
            <button type="button" className="btn btn-secondary btn-small" onClick={handleLogout} disabled={busy}>
              {busy ? 'Saliendo…' : 'Cerrar sesión'}
            </button>
          </nav>
        ) : (
          <nav className="nav-links" aria-label="Cuenta">
            <NavLink to="/login">Iniciar sesión</NavLink>
            <NavLink to="/registro">Crear cuenta</NavLink>
          </nav>
        )}
      </div>
      {error && (
        <p className="navbar-error" role="alert">
          No se pudo cerrar la sesión: {error}
        </p>
      )}
    </header>
  )
}
