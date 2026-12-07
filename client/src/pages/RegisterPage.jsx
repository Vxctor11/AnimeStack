import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { useAuth } from '../context/AuthContext.jsx'
import { useT } from '../context/LanguageContext.jsx'
import FormField from '../components/FormField.jsx'
import { safeFrom } from '../lib/redirect.js'
import { EMAIL_RE, USERNAME_RE } from '../lib/validation.js'

// Validación rápida en el navegador; la definitiva la hace el backend.
// Devuelve claves: se traducen al pintar.
function validateForm({ username, email, password, confirm }) {
  const errors = {}
  if (!USERNAME_RE.test(username.trim())) errors.username = 'auth.usernameInvalid'
  if (!EMAIL_RE.test(email.trim())) errors.email = 'auth.emailInvalid'
  if (password.length < 8) errors.password = 'auth.passwordShort'
  if (confirm !== password) errors.confirm = 'auth.confirmMismatch'
  return errors
}

export default function RegisterPage() {
  const { register } = useAuth()
  const t = useT()
  const navigate = useNavigate()
  // A dónde volver tras crear la cuenta (solo rutas internas; si no, la portada).
  const from = safeFrom(useLocation().state?.from)
  const [form, setForm] = useState({ username: '', email: '', password: '', confirm: '' })
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  const update = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }))
  // Los errores de campo del servidor ya llegan traducidos y t() no los toca.
  const fieldError = (name) => errors[name] && t(errors[name])

  async function handleSubmit(e) {
    e.preventDefault()
    const nextErrors = validateForm(form)
    setErrors(nextErrors)
    setFormError(null)
    if (Object.keys(nextErrors).length) return

    setSubmitting(true)
    try {
      await register(form.username.trim(), form.email.trim(), form.password)
      navigate(from ?? '/', { replace: true })
    } catch (err) {
      setErrors(err.fields ?? {})
      setFormError(err.message)
      setSubmitting(false)
    }
  }

  return (
    <section className="auth-card">
      <h1>{t('auth.registerTitle')}</h1>
      {from && <p className="auth-notice">{t('auth.fromNotice')}</p>}
      <form onSubmit={handleSubmit} noValidate>
        {formError && (
          <p className="form-error" role="alert">
            {formError}
          </p>
        )}
        <FormField
          id="username"
          label={t('auth.username')}
          autoComplete="username"
          value={form.username}
          onChange={update}
          error={fieldError('username')}
          hint={t('auth.usernameHint')}
        />
        <FormField
          id="email"
          label={t('auth.email')}
          type="email"
          autoComplete="email"
          value={form.email}
          onChange={update}
          error={fieldError('email')}
        />
        <FormField
          id="password"
          label={t('auth.password')}
          type="password"
          autoComplete="new-password"
          value={form.password}
          onChange={update}
          error={fieldError('password')}
          hint={t('auth.passwordHint')}
        />
        <FormField
          id="confirm"
          label={t('auth.confirm')}
          type="password"
          autoComplete="new-password"
          value={form.confirm}
          onChange={update}
          error={fieldError('confirm')}
        />
        <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
          {t(submitting ? 'auth.registering' : 'auth.registerSubmit')}
        </button>
      </form>
      <p className="auth-switch">
        {t('auth.haveAccount')} <Link to="/login" state={from ? { from } : null}>{t('auth.signIn')}</Link>
      </p>
    </section>
  )
}
