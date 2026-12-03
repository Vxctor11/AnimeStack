// QA-12: boundary de página (FRONT-11). Si una página falla al dibujar o su chunk no se descarga,
// el aviso sale dentro de <main>, la NavBar sigue visible y al cambiar de ruta se vuelve a intentar.
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { MemoryRouter } from 'react-router'
import App from '../src/App.jsx'
import ErrorBoundary from '../src/components/ErrorBoundary.jsx'
import { AuthProvider } from '../src/context/AuthContext.jsx'
import { response, stubFetch } from './helpers.js'

// Una página que falla al dibujar…
vi.mock('../src/pages/NotFoundPage.jsx', () => ({
  default: function BrokenPage() {
    throw new Error('fallo al dibujar la página')
  },
}))
// …y otra cuyo chunk no se puede importar (como tras un deploy nuevo o sin red).
vi.mock('../src/pages/SharedListPage.jsx', () => {
  throw new Error('Failed to fetch dynamically imported module')
})

const PAGE_ERROR = 'No se pudo mostrar la página. Revisa tu conexión y vuelve a intentarlo.'

function renderAt(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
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
  stubFetch(() => response({ error: 'Necesitas iniciar sesión' }, { status: 401 }))
})

async function expectPageErrorWithNavBar() {
  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toContain(PAGE_ERROR)
  const main = screen.getByRole('main')
  expect(main.contains(alert)).toBe(true)
  // La NavBar sigue ahí, fuera de <main>, con sus enlaces.
  const nav = screen.getByRole('navigation', { name: 'Cuenta' })
  expect(main.contains(nav)).toBe(false)
  expect(within(nav).getByRole('link', { name: 'Iniciar sesión' })).toBeTruthy()
  expect(screen.getByRole('link', { name: 'AnimeStack, ir al inicio' })).toBeTruthy()
  // No es el aviso a página completa del boundary de main.jsx.
  expect(screen.queryByText('Algo salió mal al mostrar la página.')).toBeNull()
  expect(screen.getAllByRole('main')).toHaveLength(1)
}

describe('App: boundary de página (FRONT-11)', () => {
  it('una página que falla al dibujar muestra el aviso dentro de <main> sin tapar la NavBar', async () => {
    renderAt('/no-existe-esta-ruta')
    await expectPageErrorWithNavBar()
  })

  it('un chunk que no se descarga muestra el mismo aviso sin tapar la NavBar', async () => {
    renderAt(`/compartida/${'A'.repeat(43)}`)
    await expectPageErrorWithNavBar()
  })

  it('«Reintentar» recarga la página', async () => {
    const reload = vi.fn()
    vi.stubGlobal('location', { ...window.location, reload })
    renderAt('/no-existe-esta-ruta')
    await userEvent.click(await screen.findByRole('button', { name: 'Reintentar' }))
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('al navegar desde la NavBar a otra ruta, el error se limpia y la página nueva se ve', async () => {
    renderAt('/no-existe-esta-ruta')
    await screen.findByRole('alert')
    await userEvent.click(screen.getByRole('link', { name: 'Iniciar sesión' }))
    expect(await screen.findByRole('heading', { name: 'Iniciar sesión' })).toBeTruthy()
    expect(screen.queryByText(PAGE_ERROR)).toBeNull()
  })
})

describe('ErrorBoundary: fallback y resetKey (FRONT-11)', () => {
  function Flaky({ fail }) {
    if (fail) throw new Error('falla')
    return <p>contenido</p>
  }

  function Harness() {
    const [key, setKey] = useState('a')
    const [fail, setFail] = useState(true)
    return (
      <>
        <button type="button" onClick={() => setKey('b')}>
          cambiar ruta
        </button>
        <button type="button" onClick={() => setFail(false)}>
          arreglar
        </button>
        <ErrorBoundary resetKey={key} fallback={<p role="alert">aviso local</p>}>
          <Flaky fail={fail} />
        </ErrorBoundary>
      </>
    )
  }

  it('usa el fallback en vez del aviso a página completa', () => {
    render(<Harness />)
    expect(screen.getByRole('alert').textContent).toBe('aviso local')
    expect(screen.queryByText('Algo salió mal al mostrar la página.')).toBeNull()
  })

  it('sigue en error mientras resetKey no cambie, y se recupera cuando cambia', async () => {
    render(<Harness />)
    await userEvent.click(screen.getByRole('button', { name: 'arreglar' }))
    expect(screen.getByRole('alert').textContent).toBe('aviso local')
    await userEvent.click(screen.getByRole('button', { name: 'cambiar ruta' }))
    expect(screen.getByText('contenido')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('si la ruta nueva también falla, el aviso se mantiene', async () => {
    render(<Harness />)
    await userEvent.click(screen.getByRole('button', { name: 'cambiar ruta' }))
    expect(screen.getByRole('alert').textContent).toBe('aviso local')
  })
})
