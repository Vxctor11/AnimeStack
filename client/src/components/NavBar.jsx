import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router'
import { useAuth } from '../context/AuthContext.jsx'
import ThemeToggle from './ThemeToggle.jsx'
import UserAvatar from './UserAvatar.jsx'

export default function NavBar() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const headerRef = useRef(null)
  const [scrolled, setScrolled] = useState(false)

  // Publica el alto real de la barra (--navbar-height) para que lo fijo debajo
  // (la columna de noticias) se coloque justo bajo ella, aunque cambie de tamaño.
  useEffect(() => {
    const header = headerRef.current
    if (!header) return
    const root = document.documentElement
    const update = () => root.style.setProperty('--navbar-height', `${header.offsetHeight}px`)
    update()
    const observer = new ResizeObserver(update)
    observer.observe(header)
    return () => observer.disconnect()
  }, [])

  // Sombra y fondo translúcido solo cuando la página ya bajó.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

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
    <header ref={headerRef} className={scrolled ? 'navbar navbar-scrolled' : 'navbar'}>
      <div className="navbar-inner">
        <Link to="/" className="brand" aria-label="AnimeStack, ir al inicio">
          <img src="/logo-emblem.png" alt="" width="40" height="40" className="brand-logo" />
          <span className="brand-name" aria-hidden="true">
            Anime<span className="brand-accent">Stack</span>
          </span>
        </Link>
        {user ? (
          <nav className="nav-links" aria-label="Principal">
            <NavLink to="/" end>
              Explorar
            </NavLink>
            <NavLink to="/mi-lista">Mi lista</NavLink>
            <NavLink to="/noticias">Noticias</NavLink>
            <NavLink to="/amigos">Amigos</NavLink>
            <ThemeToggle />
            <NavLink to={`/u/${encodeURIComponent(user.username)}`} className="nav-user" title="Mi perfil">
              <UserAvatar username={user.username} src={user.avatarUrl} size={28} />
              <span>@{user.username}</span>
            </NavLink>
            <button type="button" className="btn btn-secondary btn-small" onClick={handleLogout} disabled={busy}>
              {busy ? 'Saliendo…' : 'Cerrar sesión'}
            </button>
          </nav>
        ) : (
          <nav className="nav-links" aria-label="Cuenta">
            <NavLink to="/login">Iniciar sesión</NavLink>
            <NavLink to="/registro">Crear cuenta</NavLink>
            <ThemeToggle />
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
