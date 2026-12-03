import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useAuth } from '../context/AuthContext.jsx'
import FormField from '../components/FormField.jsx'
import { USERNAME_RE } from '../lib/validation.js'

// Validación rápida en el navegador; la definitiva la hace el backend.
function validateForm({ username, email, password, confirm }) {
  const errors = {}
  if (!USERNAME_RE.test(username.trim())) {
    errors.username = 'Usa de 3 a 30 caracteres: letras, números o guion bajo'
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) errors.email = 'El email no es válido'
  if (password.length < 8) errors.password = 'La contraseña debe tener al menos 8 caracteres'
  if (confirm !== password) errors.confirm = 'Las contraseñas no coinciden'
  return errors
}

export default function RegisterPage() {
  const { register } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ username: '', email: '', password: '', confirm: '' })
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  const update = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }))

  async function handleSubmit(e) {
    e.preventDefault()
    const nextErrors = validateForm(form)
    setErrors(nextErrors)
    setFormError(null)
    if (Object.keys(nextErrors).length) return

    setSubmitting(true)
    try {
      await register(form.username.trim(), form.email.trim(), form.password)
      navigate('/', { replace: true })
    } catch (err) {
      setErrors(err.fields ?? {})
      setFormError(err.message)
      setSubmitting(false)
    }
  }

  return (
    <section className="auth-card">
      <h1>Crear cuenta</h1>
      <form onSubmit={handleSubmit} noValidate>
        {formError && (
          <p className="form-error" role="alert">
            {formError}
          </p>
        )}
        <FormField
          id="username"
          label="Nombre de usuario"
          autoComplete="username"
          value={form.username}
          onChange={update}
          error={errors.username}
          hint="Así te encontrarán tus amigos. Letras, números o guion bajo."
        />
        <FormField
          id="email"
          label="Email"
          type="email"
          autoComplete="email"
          value={form.email}
          onChange={update}
          error={errors.email}
        />
        <FormField
          id="password"
          label="Contraseña"
          type="password"
          autoComplete="new-password"
          value={form.password}
          onChange={update}
          error={errors.password}
          hint="Mínimo 8 caracteres."
        />
        <FormField
          id="confirm"
          label="Repite la contraseña"
          type="password"
          autoComplete="new-password"
          value={form.confirm}
          onChange={update}
          error={errors.confirm}
        />
        <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
          {submitting ? 'Creando cuenta…' : 'Crear cuenta'}
        </button>
      </form>
      <p className="auth-switch">
        ¿Ya tienes cuenta? <Link to="/login">Inicia sesión</Link>
      </p>
    </section>
  )
}
