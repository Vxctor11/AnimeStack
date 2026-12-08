import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router'
import { savePreferences } from '../api/preferences.js'
import { useAuth } from '../context/AuthContext.jsx'
import { useT } from '../context/LanguageContext.jsx'
import LanguageSelector from './LanguageSelector.jsx'
import ThemeToggle from './ThemeToggle.jsx'
import UserAvatar from './UserAvatar.jsx'
import { isOpenPath } from '../lib/redirect.js'

export default function NavBar() {
  const { user, logout, updateUser } = useAuth()
  const t = useT()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const headerRef = useRef(null)
  const [scrolled, setScrolled] = useState(false)
  // Menú compacto en pantallas estrechas (en escritorio el CSS lo muestra siempre).
  const [menuOpen, setMenuOpen] = useState(false)
  const toggleRef = useRef(null)
  const location = useLocation()
  const [locationKey, setLocationKey] = useState(location.key)

  // Al navegar se cierra. Se ajusta durante el render para no pintarlo abierto en la página nueva.
  if (locationKey !== location.key) {
    setLocationKey(location.key)
    setMenuOpen(false)
  }

  useEffect(() => {
    if (!menuOpen) return
    const onKeyDown = (e) => {
      if (e.key !== 'Escape') return
      setMenuOpen(false)
      toggleRef.current?.focus()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [menuOpen])

  const menuClass = menuOpen ? 'nav-links nav-menu open' : 'nav-links nav-menu'
  // Idioma y tema, juntos en los dos menús.
  // Con sesión, el idioma también se guarda en la cuenta (para los correos, C-12).
  // Si falla no se avisa ni se deshace: se vuelve a guardar en el próximo login.
  function saveLanguage(lang) {
    if (!user) return
    const id = user.id
    savePreferences({ lang })
      .then((data) => updateUser((prev) => (prev?.id === id ? data.user : prev)))
      .catch(() => {})
  }
  const preferences = (
    <div className="nav-prefs">
      <LanguageSelector onChange={saveLanguage} />
      <ThemeToggle />
    </div>
  )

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
      // En una página abierta (explorar, ficha, noticias…) se queda como visitante; en una privada, al login.
      if (!isOpenPath(location.pathname)) navigate('/login')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <header ref={headerRef} className={scrolled ? 'navbar navbar-scrolled' : 'navbar'}>
      <div className="navbar-inner">
        <Link to="/" className="brand" aria-label={t('nav.home')}>
          <img src="/logo-emblem.png" alt="" width="40" height="40" className="brand-logo" />
          <span className="brand-name" aria-hidden="true">
            Anime<span className="brand-accent">Stack</span>
          </span>
        </Link>
        <button
          ref={toggleRef}
          type="button"
          className="btn btn-secondary nav-toggle"
          aria-expanded={menuOpen}
          aria-controls="nav-menu"
          onClick={() => setMenuOpen((open) => !open)}
        >
          {t('nav.menu')}
        </button>
        {user ? (
          <nav id="nav-menu" className={menuClass} aria-label={t('nav.main')}>
            <NavLink to="/" end>
              {t('nav.explore')}
            </NavLink>
            <NavLink to="/mi-lista">{t('nav.myList')}</NavLink>
            <NavLink to="/noticias">{t('nav.news')}</NavLink>
            <NavLink to="/amigos">{t('nav.friends')}</NavLink>
            {preferences}
            <NavLink to={`/u/${encodeURIComponent(user.username)}`} className="nav-user" title={t('nav.profile')}>
              <UserAvatar username={user.username} src={user.avatarUrl} size={28} />
              <span>@{user.username}</span>
            </NavLink>
            <button type="button" className="btn btn-secondary btn-small" onClick={handleLogout} disabled={busy}>
              {t(busy ? 'nav.loggingOut' : 'nav.logout')}
            </button>
          </nav>
        ) : (
          <nav id="nav-menu" className={menuClass} aria-label={t('nav.account')}>
            <NavLink to="/" end>
              {t('nav.explore')}
            </NavLink>
            <NavLink to="/noticias">{t('nav.news')}</NavLink>
            {preferences}
            <NavLink to="/login" className="nav-cta">
              {t('nav.login')}
            </NavLink>
            <NavLink to="/registro" className="nav-cta nav-cta-primary">
              {t('nav.register')}
            </NavLink>
          </nav>
        )}
      </div>
      {error && (
        <p className="navbar-error" role="alert">
          {t('nav.logoutError', { error })}
        </p>
      )}
    </header>
  )
}
