// Estados comunes de la interfaz: carga, error y vacío.
import { useT } from '../context/LanguageContext.jsx'

export function Loader({ text }) {
  const t = useT()
  return (
    <div className="feedback" role="status" aria-live="polite">
      <span className="spinner" aria-hidden="true" />
      <span>{text ?? t('common.loading')}</span>
    </div>
  )
}

export function ErrorMessage({ message, onRetry }) {
  const t = useT()
  return (
    <div className="feedback feedback-error" role="alert">
      <p>{message}</p>
      {onRetry && (
        <button type="button" className="btn btn-secondary" onClick={onRetry}>
          {t('common.retry')}
        </button>
      )}
    </div>
  )
}

export function EmptyState({ title, children }) {
  return (
    <div className="feedback feedback-empty">
      <p className="feedback-title">{title}</p>
      {children}
    </div>
  )
}
