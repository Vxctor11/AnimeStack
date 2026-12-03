import { useRef, useState } from 'react'
import { api } from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'
import { USERNAME_RE } from '../lib/validation.js'
import AvatarCropper from './AvatarCropper.jsx'
import FormField from './FormField.jsx'
import UserAvatar from './UserAvatar.jsx'

const MAX_SOURCE_BYTES = 15 * 1024 * 1024

// Carga el archivo elegido como imagen para la vista previa.
async function loadImage(file) {
  const img = new Image()
  img.src = URL.createObjectURL(file)
  try {
    await img.decode()
    return img
  } catch {
    URL.revokeObjectURL(img.src)
    throw new Error('No se pudo leer esa imagen. Prueba con un JPG o PNG.')
  }
}

function AvatarEditor() {
  const { user, updateUser } = useAuth()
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
    if (!file.type.startsWith('image/')) return setError('Elige un archivo de imagen.')
    if (file.size > MAX_SOURCE_BYTES) return setError('La imagen es demasiado grande (máx. 15 MB).')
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
      <h3>Foto de perfil</h3>
      <div className="avatar-editor">
        <UserAvatar username={user.username} src={user.avatarUrl} size={88} />
        <div className="avatar-editor-actions">
          <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={handleFile} />
          <button type="button" className="btn btn-primary btn-small" onClick={() => inputRef.current.click()} disabled={busy}>
            {busy ? 'Guardando…' : user.avatarUrl ? 'Cambiar foto' : 'Subir foto'}
          </button>
          {user.avatarUrl && (
            <button type="button" className="btn-link" onClick={removeAvatar} disabled={busy}>
              Quitar foto
            </button>
          )}
          <p className="field-hint">Antes de guardar podrás moverla, agrandarla o encogerla.</p>
        </div>
      </div>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      {editing && <AvatarCropper key={editing.src} image={editing} onCancel={closeCropper} onConfirm={upload} />}
    </div>
  )
}

function UsernameForm({ onRenamed }) {
  const { user, updateUser } = useAuth()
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
    if (!USERNAME_RE.test(username)) next.username = 'Usa de 3 a 30 caracteres: letras, números o guion bajo'
    if (!form.password) next.password = 'Escribe tu contraseña para confirmar'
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
      <h3>Nombre de usuario</h3>
      {formError && (
        <p className="form-error" role="alert">
          {formError}
        </p>
      )}
      <FormField
        id="new-username"
        label="Nuevo nombre de usuario"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={30}
        value={form.username}
        onChange={update}
        error={errors.username}
        hint="Tus amigos te verán con este nombre. El enlace a tu perfil cambiará."
      />
      <FormField
        id="current-password"
        label="Contraseña actual"
        type="password"
        autoComplete="current-password"
        value={form.password}
        onChange={update}
        error={errors.password}
      />
      <button type="submit" className="btn btn-primary" disabled={busy || unchanged}>
        {busy ? 'Guardando…' : 'Cambiar nombre'}
      </button>
    </form>
  )
}

// Solo aparece en mi propio perfil.
export default function ProfileSettings({ onRenamed }) {
  const [open, setOpen] = useState(false)
  return (
    <section className="profile-settings">
      <button type="button" className="btn btn-secondary" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {open ? 'Cerrar edición' : 'Editar perfil'}
      </button>
      {open && (
        <div className="settings-panel">
          <AvatarEditor />
          <UsernameForm onRenamed={onRenamed} />
        </div>
      )}
    </section>
  )
}
