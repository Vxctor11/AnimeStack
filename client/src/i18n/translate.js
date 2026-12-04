import en from './en.js'
import es from './es.js'

const DICTIONARIES = { es, en }

// Texto de una clave en el idioma pedido; cada "{nombre}" se sustituye por vars.nombre.
export function translate(lang, key, vars) {
  const text = DICTIONARIES[lang]?.[key] ?? es[key] ?? key
  if (!vars) return text
  return text.replace(/\{(\w+)\}/g, (match, name) => (name in vars ? String(vars[name]) : match))
}
