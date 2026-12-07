// Reglas que se comprueban en el navegador; la validación definitiva la hace el backend.
const USERNAME_CHAR = '[a-zA-Z0-9_]'

// Email: forma básica; la validación definitiva la hace el backend.
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// Nombre de usuario completo.
export const USERNAME_RE = new RegExp(`^${USERNAME_CHAR}{3,30}$`)
// Texto que aún puede ser parte de un nombre (búsqueda de usuarios).
export const USERNAME_PARTIAL_RE = new RegExp(`^${USERNAME_CHAR}*$`)
