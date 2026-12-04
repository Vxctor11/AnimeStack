import { useState } from 'react'
import { useT } from '../context/LanguageContext.jsx'
import { THEME_STORAGE_KEY } from '../lib/theme.js'

// El tema inicial lo pone el script de index.html antes de pintar (sin destello).
function currentTheme() {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
}

export default function ThemeToggle() {
  const t = useT()
  const [theme, setTheme] = useState(currentTheme)
  const isDark = theme === 'dark'

  function toggle() {
    const next = isDark ? 'light' : 'dark'
    document.documentElement.dataset.theme = next
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next)
    } catch {
      // Navegación privada sin almacenamiento: el tema dura hasta recargar.
    }
    setTheme(next)
  }

  return (
    <button
      type="button"
      className="theme-toggle"
      onClick={toggle}
      aria-label={t(isDark ? 'theme.toLight' : 'theme.toDark')}
      title={t(isDark ? 'theme.light' : 'theme.dark')}
    >
      <span aria-hidden="true">{isDark ? '☀️' : '🌙'}</span>
    </button>
  )
}
