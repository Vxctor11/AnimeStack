import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { api } from '../api/client.js'
import FormField from '../components/FormField.jsx'
import { useT } from '../context/LanguageContext.jsx'
import { EMAIL_RE } from '../lib/validation.js'

// Pide el enlace para restablecer la contraseña. La respuesta es siempre la misma
// exista o no la cuenta: aquí tampoco se revela qué correos están registrados.
export default function ForgotPasswordPage() {
  const t = useT()
  const [email, setEmail] = useState('')
  const [error, setError] = useState(null)
  const [formError, setFormError] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [sent, setSent] = useState(false)
  const titleRef = useRef(null)

  // Al enviar, el formulario desaparece: el foco pasa al título para que el lector de pantalla lea el resultado.
  useEffect(() => {
    if (sent) titleRef.current?.focus()
  }, [sent])

  async function handleSubmit(e) {
    e.preventDefault()
    setFormError(null)
    if (!EMAIL_RE.test(email.trim())) {
      setError('auth.emailInvalid')
      return
    }
    setError(null)

    setSubmitting(true)
    try {
      await api('/auth/forgot-password', { method: 'POST', body: { email: email.trim() } })
      setSent(true)
    } catch (err) {
      // 429, fallo de red o del servidor: el mensaje ya viene traducido.
      setFormError(err.message)
      setSubmitting(false)
    }
  }

  return (
    <section className="auth-card">
      <h1 ref={titleRef} tabIndex={-1}>
        {t('auth.forgotTitle')}
      </h1>
      {sent ? (
        <>
          <p className="auth-notice" role="status">
            {t('auth.forgotSent')}
          </p>
          <p className="auth-switch">
            <Link to="/login">{t('auth.backToLogin')}</Link>
          </p>
        </>
      ) : (
        <>
          <p className="auth-intro">{t('auth.forgotIntro')}</p>
          <form onSubmit={handleSubmit} noValidate>
            {formError && (
              <p className="form-error" role="alert">
                {formError}
              </p>
            )}
            <FormField
              id="email"
              label={t('auth.email')}
              type="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={error && t(error)}
            />
            <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
              {t(submitting ? 'auth.forgotSending' : 'auth.forgotSubmit')}
            </button>
          </form>
          <p className="auth-switch">
            <Link to="/login">{t('auth.backToLogin')}</Link>
          </p>
        </>
      )}
    </section>
  )
}
