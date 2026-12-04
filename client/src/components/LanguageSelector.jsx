import { useI18n } from '../context/LanguageContext.jsx'
import { LANGUAGES } from '../i18n/language.js'

// Cada idioma se nombra en sí mismo, así lo reconoce quien no entiende el que está activo.
const NAMES = { es: 'Español', en: 'English' }

export default function LanguageSelector() {
  const { lang, setLang, t } = useI18n()
  return (
    <div className="language-selector" role="group" aria-label={t('language.label')}>
      {LANGUAGES.map((code) => (
        <button
          key={code}
          type="button"
          lang={code}
          aria-label={NAMES[code]}
          title={NAMES[code]}
          aria-pressed={lang === code}
          onClick={() => setLang(code)}
        >
          {code.toUpperCase()}
        </button>
      ))}
    </div>
  )
}
