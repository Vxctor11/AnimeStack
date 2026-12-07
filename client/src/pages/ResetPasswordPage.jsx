import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { api } from '../api/client.js'
import FormField from '../components/FormField.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useT } from '../context/LanguageContext.jsx'

// El token llega en el fragmento (#token=...): no viaja al servidor de la web ni en el Referer.
const TOKEN_RE = /^[A-Za-z0-9_-]{16,256}$/

function readToken() {
  const token = new URLSearchParams(window.location.hash.slice(1)).get('token')
  return token && TOKEN_RE.test(token) ? token : null
}

// Mismas reglas que el registro; devuelve claves que se traducen al pintar.
function validateForm({ password, confirm }) {
  const errors = {}
  if (password.length < 8) errors.password = 'auth.passwordShort'
  if (confirm !== password) errors.confirm = 'auth.confirmMismatch'
  return errors
}

// Elige la contraseña nueva con el enlace del correo. No inicia sesión: al terminar se va al login.
export default function ResetPasswordPage() {
  const t = useT()
  const { checkSession } = useAuth()
  // Se lee una sola vez: después se quita de la URL y solo queda en memoria.
  const [token, setToken] = useState(readToken)
  const [form, setForm] = useState({ password: '', confirm: '' })
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [done, setDone] = useState(false)
  const titleRef = useRef(null)

  // El token no debe quedar en la barra de direcciones ni en el historial. Si se pega otro enlace
  // en esta misma pestaña solo cambia el fragmento (no se recarga la página): también se lee.
  useEffect(() => {
    function takeTokenFromUrl() {
      if (!window.location.hash) return
      const fresh = readToken()
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search)
      if (fresh) {
        setToken(fresh)
        setDone(false)
        setErrors({})
        setFormError(null)
        setSubmitting(false)
      }
    }
    takeTokenFromUrl()
    window.addEventListener('hashchange', takeTokenFromUrl)
    return () => window.removeEventListener('hashchange', takeTokenFromUrl)
  }, [])

  const invalid = !done && !token
  // Al cambiar de pantalla (éxito o enlace no válido) el foco pasa al título para que el lector lo anuncie.
  useEffect(() => {
    if (done || invalid) titleRef.current?.focus()
  }, [done, invalid])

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
      await api('/auth/reset-password', { method: 'POST', body: { token, password: form.password } })
      setToken(null)
      setDone(true)
      // El servidor revoca las sesiones de esa cuenta: se vuelve a comprobar la de este navegador
      // para que «Iniciar sesión» muestre el formulario y no un usuario que ya no vale (R11-Q1).
      checkSession()
    } catch (err) {
      if (Object.keys(err.fields).length) {
        // Contraseña rechazada por el servidor: se queda en el formulario.
        setErrors(err.fields)
        setSubmitting(false)
      } else if (err.status === 400) {
        // Enlace no válido, caducado o ya usado.
        setToken(null)
      } else {
        // 429, fallo de red o del servidor: se puede reintentar con el mismo enlace.
        setFormError(err.message)
        setSubmitting(false)
      }
    }
  }

  if (done) {
    return (
      <section className="auth-card">
        <h1 ref={titleRef} tabIndex={-1}>
          {t('auth.resetDoneTitle')}
        </h1>
        <p className="auth-notice" role="status">
          {t('auth.resetDone')}
        </p>
        <Link to="/login" className="btn btn-primary btn-block">
          {t('auth.loginTitle')}
        </Link>
      </section>
    )
  }

  if (invalid) {
    return (
      <section className="auth-card">
        <h1 ref={titleRef} tabIndex={-1}>
          {t('auth.resetInvalidTitle')}
        </h1>
        <p className="form-error" role="alert">
          {t('auth.resetInvalid')}
        </p>
        <Link to="/recuperar" className="btn btn-primary btn-block">
          {t('auth.resetRequestAnother')}
        </Link>
      </section>
    )
  }

  return (
    <section className="auth-card">
      <h1>{t('auth.resetTitle')}</h1>
      <form onSubmit={handleSubmit} noValidate>
        {formError && (
          <p className="form-error" role="alert">
            {formError}
          </p>
        )}
        <FormField
          id="password"
          label={t('auth.newPassword')}
          type="password"
          autoComplete="new-password"
          value={form.password}
          onChange={update}
          error={fieldError('password')}
          hint={t('auth.passwordHint')}
        />
        <FormField
          id="confirm"
          label={t('auth.confirmNew')}
          type="password"
          autoComplete="new-password"
          value={form.confirm}
          onChange={update}
          error={fieldError('confirm')}
        />
        <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
          {t(submitting ? 'auth.resetSaving' : 'auth.resetSubmit')}
        </button>
      </form>
    </section>
  )
}
