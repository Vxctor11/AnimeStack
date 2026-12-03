import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { useAuth } from '../context/AuthContext.jsx'
import FormField from '../components/FormField.jsx'

export default function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [form, setForm] = useState({ login: '', password: '' })
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  const update = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }))

  async function handleSubmit(e) {
    e.preventDefault()
    const nextErrors = {}
    if (!form.login.trim()) nextErrors.login = 'Escribe tu email o tu nombre de usuario'
    if (!form.password) nextErrors.password = 'Escribe tu contraseña'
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
      <h1>Iniciar sesión</h1>
      <form onSubmit={handleSubmit} noValidate>
        {formError && (
          <p className="form-error" role="alert">
            {formError}
          </p>
        )}
        <FormField
          id="login"
          label="Email o nombre de usuario"
          type="text"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          value={form.login}
          onChange={update}
          error={errors.login}
        />
        <FormField
          id="password"
          label="Contraseña"
          type="password"
          autoComplete="current-password"
          value={form.password}
          onChange={update}
          error={errors.password}
        />
        <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
          {submitting ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
      <p className="auth-switch">
        ¿No tienes cuenta? <Link to="/registro">Crea una</Link>
      </p>
    </section>
  )
}
