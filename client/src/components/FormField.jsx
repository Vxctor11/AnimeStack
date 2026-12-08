import { useState } from 'react'
import { useT } from '../context/LanguageContext.jsx'

// Ojo para ver la contraseña. El nombre accesible es «Mostrar» / «Ocultar», sin la palabra
// «contraseña»: así buscar el campo por su etiqueta sigue dando solo el input.
function EyeIcon({ open }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
      <path
        d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" strokeWidth="1.8" />
      {!open && <path d="M4 20 20 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />}
    </svg>
  )
}

export default function FormField({ id, label, error, hint, type, ...inputProps }) {
  const t = useT()
  const [visible, setVisible] = useState(false)
  const isPassword = type === 'password'
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined

  const input = (
    <input
      id={id}
      name={id}
      type={isPassword && visible ? 'text' : type}
      aria-invalid={Boolean(error)}
      aria-describedby={describedBy}
      {...inputProps}
    />
  )

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {isPassword ? (
        <div className="field-password">
          {input}
          <button
            type="button"
            className="field-password-toggle"
            aria-controls={id}
            aria-label={t(visible ? 'auth.hidePassword' : 'auth.showPassword')}
            title={t(visible ? 'auth.hidePassword' : 'auth.showPassword')}
            onClick={() => setVisible((v) => !v)}
          >
            <EyeIcon open={!visible} />
          </button>
        </div>
      ) : (
        input
      )}
      {error ? (
        <p id={`${id}-error`} className="field-error">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="field-hint">
            {hint}
          </p>
        )
      )}
    </div>
  )
}
