import { Link, useLocation } from 'react-router'
import { useT } from '../context/LanguageContext.jsx'

// Lo que ve un visitante en la ficha en lugar del bloque «Mi lista»: invita a crear cuenta.
// No hace ninguna petición a /api/me/*. Tras entrar, el usuario vuelve a esta misma ficha.
export default function GuestListCard() {
  const t = useT()
  const location = useLocation()
  const state = { from: location.pathname + location.search }
  return (
    <section className="list-controls guest-card" aria-labelledby="guest-card-title">
      <h2 id="guest-card-title">{t('guest.title')}</h2>
      <p className="muted">{t('guest.prompt')}</p>
      <div className="guest-card-actions">
        <Link to="/registro" state={state} className="btn btn-primary">
          {t('nav.register')}
        </Link>
        <Link to="/login" state={state} className="btn btn-secondary">
          {t('nav.login')}
        </Link>
      </div>
    </section>
  )
}
