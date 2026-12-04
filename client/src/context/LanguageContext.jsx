import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { LANGUAGE_STORAGE_KEY, getLanguage, saveLanguage } from '../i18n/language.js'
import { translate } from '../i18n/translate.js'

function contextValue(lang, setLang) {
  return { lang, setLang, t: (key, vars) => translate(lang, key, vars) }
}

// main.jsx siempre monta el proveedor; el valor por defecto (español) solo sirve para
// dibujar un componente suelto, como hacen las pruebas.
// oxlint-disable-next-line react/only-export-components
export const LanguageContext = createContext(contextValue('es', () => {}))

export function LanguageProvider({ children }) {
  const [lang, setState] = useState(getLanguage)

  useEffect(() => {
    document.documentElement.lang = lang
    document.title = translate(lang, 'app.title')
  }, [lang])

  // Si se cambia en otra pestaña, esta se pone igual: las peticiones ya saldrían en ese idioma.
  useEffect(() => {
    const sync = (e) => {
      if (e.key === LANGUAGE_STORAGE_KEY || e.key === null) setState(getLanguage())
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])

  const value = useMemo(
    () =>
      contextValue(lang, (next) => {
        saveLanguage(next)
        setState(next)
      }),
    [lang],
  )

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}

// oxlint-disable-next-line react/only-export-components
export const useI18n = () => useContext(LanguageContext)
// oxlint-disable-next-line react/only-export-components
export const useT = () => useContext(LanguageContext).t
