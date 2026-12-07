import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { useAuth } from '../context/AuthContext.jsx'
import { useT } from '../context/LanguageContext.jsx'
import FormField from '../components/FormField.jsx'

export default function LoginPage() {
  const { login } = useAuth()
  const t = useT()
  const navigate = useNavigate()
  const location = useLocation()
  const [form, setForm] = useState({ login: '', password: '' })
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  const update = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }))

  async function handleSubmit(e) {
    e.preventDefault()
    // Claves: se traducen al pintar. Las del servidor ya llegan traducidas y t() no las toca.
    const nextErrors = {}
    if (!form.login.trim()) nextErrors.login = 'auth.loginRequired'
    if (!form.password) nextErrors.password = 'auth.passwordRequired'
    setErrors(nextErrors)
    setFormError(null)
    if (Object.keys(nextErrors).length) return

    setSubmitting(true)
    try {
      await login(form.login, form.password)
      navigate(location.state?.from ?? '/', { replace: true })
    } catch (err) {
      setErrors(err.fields ?? {})
      setFormError(err.message)
      setSubmitting(false)
    }
  }

  return (
    <section className="auth-card">
      <h1>{t('auth.loginTitle')}</h1>
      <form onSubmit={handleSubmit} noValidate>
        {formError && (
          <p className="form-error" role="alert">
            {formError}
          </p>
        )}
        <FormField
          id="login"
          label={t('auth.loginField')}
          type="text"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          value={form.login}
          onChange={update}
          error={errors.login && t(errors.login)}
        />
        <FormField
          id="password"
          label={t('auth.password')}
          type="password"
          autoComplete="current-password"
          value={form.password}
          onChange={update}
          error={errors.password && t(errors.password)}
        />
        <p className="auth-forgot">
          <Link to="/recuperar">{t('auth.forgotLink')}</Link>
        </p>
        <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
          {t(submitting ? 'auth.loggingIn' : 'auth.loginSubmit')}
        </button>
      </form>
      <p className="auth-switch">
        {t('auth.noAccount')} <Link to="/registro">{t('auth.createOne')}</Link>
      </p>
    </section>
  )
}
