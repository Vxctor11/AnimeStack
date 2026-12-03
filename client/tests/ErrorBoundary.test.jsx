import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ErrorBoundary from '../src/components/ErrorBoundary.jsx'

function Boom() {
  throw new Error('fallo al dibujar')
}

describe('ErrorBoundary', () => {
  it('sin errores muestra a sus hijos', () => {
    render(
      <ErrorBoundary>
        <p>contenido</p>
      </ErrorBoundary>,
    )
    expect(screen.getByText('contenido')).toBeTruthy()
  })

  it('un error de render muestra el aviso con «Recargar» en vez de pantalla en blanco', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>,
    )
    expect(screen.getByRole('alert').textContent).toContain('Algo salió mal al mostrar la página.')
    expect(screen.getByRole('button', { name: 'Recargar' })).toBeTruthy()
  })

  it('«Recargar» recarga la página', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const reload = vi.fn()
    vi.stubGlobal('location', { ...window.location, reload })
    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Recargar' }))
    expect(reload).toHaveBeenCalledTimes(1)
  })
})
