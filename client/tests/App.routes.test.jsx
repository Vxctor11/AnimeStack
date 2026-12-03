// Enrutado de App con las páginas reales (en FRONT-07 se cargan con React.lazy + Suspense):
// cada ruta acaba mostrando su página, y los guardias de sesión siguen funcionando.
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import App from '../src/App.jsx'
import { AuthProvider } from '../src/context/AuthContext.jsx'
import { response, stubFetch } from './helpers.js'

function renderAt(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  )
}

// jsdom no implementa ResizeObserver ni matchMedia, que usa la barra de navegación.
beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  if (!window.matchMedia) {
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  }
})

const anonymous = () => stubFetch(() => response({ error: 'Necesitas iniciar sesión' }, { status: 401 }))

describe('App: rutas', () => {
  it('/login sin sesión muestra el formulario de inicio de sesión', async () => {
    anonymous()
    renderAt('/login')
    expect(await screen.findByRole('heading', { name: 'Iniciar sesión' })).toBeTruthy()
  })

  it('/registro sin sesión muestra el formulario de registro', async () => {
    anonymous()
    renderAt('/registro')
    expect(await screen.findByRole('heading', { name: 'Crear cuenta' })).toBeTruthy()
  })

  it('una ruta protegida sin sesión redirige al login', async () => {
    anonymous()
    renderAt('/mi-lista')
    expect(await screen.findByRole('heading', { name: 'Iniciar sesión' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Mi lista' })).toBeNull()
  })

  it('una ruta inexistente muestra la página 404 sin romper la app', async () => {
    anonymous()
    renderAt('/no-existe-esta-ruta')
    expect(await screen.findByText('Esta página no existe')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Volver al inicio' }).getAttribute('href')).toBe('/')
  })

  it('/compartida/:token se ve sin sesión (404 amigable si el enlace no existe)', async () => {
    stubFetch((url) =>
      url.startsWith('/api/public/') ? response({ error: 'Este enlace no existe' }, { status: 404 }) : response({ error: 'x' }, { status: 401 }),
    )
    renderAt(`/compartida/${'A'.repeat(43)}`)
    expect(await screen.findByText('Este enlace no existe o fue revocado')).toBeTruthy()
  })
})
