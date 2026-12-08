import { useRef, useState } from 'react'
import { api } from '../api/client.js'
import { savePreferences } from '../api/preferences.js'
import { useAuth } from '../context/AuthContext.jsx'
import { useT } from '../context/LanguageContext.jsx'
import { USERNAME_RE } from '../lib/validation.js'
import AvatarCropper from './AvatarCropper.jsx'
import FormField from './FormField.jsx'
import UserAvatar from './UserAvatar.jsx'

const MAX_SOURCE_BYTES = 15 * 1024 * 1024

// Los errores que detecta el front se guardan como clave y se traducen al pintar;
// los mensajes del servidor ya vienen traducidos y t() los devuelve tal cual.

// Carga el archivo elegido como imagen para la vista previa.
async function loadImage(file) {
  const img = new Image()
  img.src = URL.createObjectURL(file)
  try {
    await img.decode()
    return img
  } catch {
    URL.revokeObjectURL(img.src)
    throw new Error('settings.badImage')
  }
}

function AvatarEditor() {
  const { user, updateUser } = useAuth()
  const t = useT()
  const inputRef = useRef(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [editing, setEditing] = useState(null) // imagen en la vista previa

  function closeCropper() {
    URL.revokeObjectURL(editing.src)
    setEditing(null)
  }

  async function upload(blob) {
    const data = await api('/me/avatar', { method: 'PUT', file: blob })
    updateUser(data.user)
    closeCropper()
  }

  async function handleFile(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setError(null)
    if (!file.type.startsWith('image/')) return setError('settings.notImage')
    if (file.size > MAX_SOURCE_BYTES) return setError('settings.imageTooBig')
    try {
      setEditing(await loadImage(file))
    } catch (err) {
      setError(err.message)
    }
  }

  async function removeAvatar() {
    setBusy(true)
    setError(null)
    try {
      updateUser((await api('/me/avatar', { method: 'DELETE' })).user)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="settings-block">
      <h3>{t('settings.photo')}</h3>
      <div className="avatar-editor">
        <UserAvatar username={user.username} src={user.avatarUrl} size={88} />
        <div className="avatar-editor-actions">
          <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={handleFile} />
          <button type="button" className="btn btn-primary btn-small" onClick={() => inputRef.current.click()} disabled={busy}>
            {t(busy ? 'common.saving' : user.avatarUrl ? 'settings.changePhoto' : 'settings.uploadPhoto')}
          </button>
          {user.avatarUrl && (
            <button type="button" className="btn-link" onClick={removeAvatar} disabled={busy}>
              {t('settings.removePhoto')}
            </button>
          )}
          <p className="field-hint">{t('settings.photoHint')}</p>
        </div>
      </div>
      {error && (
        <p className="field-error" role="alert">
          {t(error)}
        </p>
      )}
      {editing && <AvatarCropper key={editing.src} image={editing} onCancel={closeCropper} onConfirm={upload} />}
    </div>
  )
}

function UsernameForm({ onRenamed }) {
  const { user, updateUser } = useAuth()
  const t = useT()
  const [form, setForm] = useState({ username: user.username, password: '' })
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState(null)
  const [busy, setBusy] = useState(false)

  const FIELD = { 'new-username': 'username', 'current-password': 'password' }
  const update = (e) => setForm((f) => ({ ...f, [FIELD[e.target.name]]: e.target.value }))
  const unchanged = form.username.trim() === user.username

  async function handleSubmit(e) {
    e.preventDefault()
    const username = form.username.trim()
    const next = {}
    if (!USERNAME_RE.test(username)) next.username = 'auth.usernameInvalid'
    if (!form.password) next.password = 'settings.confirmPassword'
    setErrors(next)
    setFormError(null)
    if (Object.keys(next).length) return

    setBusy(true)
    try {
      const data = await api('/me/account/username', { method: 'PATCH', body: { username, password: form.password } })
      updateUser(data.user)
      setForm({ username: data.user.username, password: '' })
      onRenamed(data.user.username)
    } catch (err) {
      setErrors(err.fields ?? {})
      setFormError(err.fields && Object.keys(err.fields).length ? null : err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="settings-block" onSubmit={handleSubmit} noValidate>
      <h3>{t('settings.username')}</h3>
      {formError && (
        <p className="form-error" role="alert">
          {formError}
        </p>
      )}
      <FormField
        id="new-username"
        label={t('settings.newUsername')}
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={30}
        value={form.username}
        onChange={update}
        error={errors.username && t(errors.username)}
        hint={t('settings.renameHint')}
      />
      <FormField
        id="current-password"
        label={t('settings.currentPassword')}
        type="password"
        autoComplete="current-password"
        value={form.password}
        onChange={update}
        error={errors.password && t(errors.password)}
      />
      <button type="submit" className="btn btn-primary" disabled={busy || unchanged}>
        {t(busy ? 'common.saving' : 'settings.rename')}
      </button>
    </form>
  )
}

// Avisos por correo de amistad (C-12). Guarda al cambiar; si falla, vuelve al valor anterior.
function NotificationsToggle() {
  const { user, updateUser } = useAuth()
  const t = useT()
  // Valor elegido mientras se guarda; null = el del usuario.
  const [pending, setPending] = useState(null)
  const [state, setState] = useState('idle') // idle | saving | saved | error
  const checked = pending ?? user.emailNotifications !== false

  async function handleChange(e) {
    if (pending !== null) return
    const next = e.target.checked
    setPending(next)
    setState('saving')
    try {
      const data = await savePreferences({ emailNotifications: next })
      updateUser(data.user)
      setState('saved')
    } catch {
      setState('error')
    } finally {
      setPending(null)
    }
  }

  return (
    <div className="settings-block">
      <h3>{t('settings.notifications')}</h3>
      <label className="check-field" htmlFor="email-notifications">
        <input
          id="email-notifications"
          type="checkbox"
          checked={checked}
          aria-busy={state === 'saving'}
          onChange={handleChange}
        />
        <span>{t('settings.emailNotifications')}</span>
      </label>
      <p className="field-hint settings-status" role="status">
        {state === 'saving' ? t('common.saving') : state === 'saved' ? t('settings.saved') : ''}
      </p>
      {state === 'error' && (
        <p className="field-error" role="alert">
          {t('settings.notificationsError')}
        </p>
      )}
    </div>
  )
}

// Solo aparece en mi propio perfil.
export default function ProfileSettings({ onRenamed }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  return (
    <section className="profile-settings">
      <button type="button" className="btn btn-secondary" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {t(open ? 'settings.close' : 'settings.edit')}
      </button>
      {open && (
        <div className="settings-panel">
          <AvatarEditor />
          <UsernameForm onRenamed={onRenamed} />
          <NotificationsToggle />
        </div>
      )}
    </section>
  )
}
