// Idioma activo (contrato C-5): lo elegido en el selector y, si nunca se tocó, el del dispositivo.
export const LANGUAGES = ['es', 'en']
export const LANGUAGE_STORAGE_KEY = 'animestack_lang'

// Solo se usa si el navegador no deja guardar la elección: así dura hasta recargar.
let unsaved = null

function storedLanguage() {
  try {
    const value = localStorage.getItem(LANGUAGE_STORAGE_KEY)
    return LANGUAGES.includes(value) ? value : null
  } catch {
    return null
  }
}

// Un dispositivo en español (de cualquier país) → es; cualquier otro idioma → en.
function deviceLanguage() {
  const preferred = navigator.languages?.[0] ?? navigator.language ?? ''
  return preferred.toLowerCase().startsWith('es') ? 'es' : 'en'
}

export const getLanguage = () => unsaved ?? storedLanguage() ?? deviceLanguage()

export function saveLanguage(lang) {
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, lang)
    unsaved = null
  } catch {
    unsaved = lang
  }
}
