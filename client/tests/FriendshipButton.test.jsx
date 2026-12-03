import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import FriendshipButton from '../src/components/FriendshipButton.jsx'
import { response, stubFetch } from './helpers.js'

function renderButton(friendship, props = {}) {
  const onChange = vi.fn()
  render(
    <MemoryRouter>
      <FriendshipButton username="beto" friendship={friendship} onChange={onChange} {...props} />
    </MemoryRouter>,
  )
  return onChange
}

describe('FriendshipButton', () => {
  it('none → «Agregar amigo» hace POST y entrega la nueva relación', async () => {
    const fetchMock = stubFetch(() => response({ friendship: { status: 'pending_sent', requestId: 7 } }, { status: 201 }))
    const onChange = renderButton({ status: 'none', requestId: null })
    await userEvent.click(screen.getByRole('button', { name: 'Agregar amigo' }))
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/friends/requests')
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body)).toEqual({ username: 'beto' })
    expect(onChange).toHaveBeenCalledWith({ status: 'pending_sent', requestId: 7 })
  })

  it('pending_sent → «Cancelar» borra la solicitud y vuelve a none', async () => {
    const fetchMock = stubFetch(() => response(null, { status: 204 }))
    const onChange = renderButton({ status: 'pending_sent', requestId: 7 })
    expect(screen.getByText('Solicitud enviada')).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(fetchMock.mock.calls[0][0]).toBe('/api/friends/requests/7')
    expect(fetchMock.mock.calls[0][1].method).toBe('DELETE')
    expect(onChange).toHaveBeenCalledWith({ status: 'none', requestId: null })
  })

  it('pending_received → «Aceptar» pasa a friends; «Rechazar» a none', async () => {
    const fetchMock = stubFetch((url) =>
      url.endsWith('/accept') ? response({ friendship: { status: 'friends', requestId: null } }) : response(null, { status: 204 }),
    )
    const onChange = renderButton({ status: 'pending_received', requestId: 9 })
    await userEvent.click(screen.getByRole('button', { name: 'Aceptar' }))
    expect(fetchMock.mock.calls[0][0]).toBe('/api/friends/requests/9/accept')
    expect(onChange).toHaveBeenLastCalledWith({ status: 'friends', requestId: null })

    await userEvent.click(screen.getByRole('button', { name: 'Rechazar' }))
    expect(fetchMock.mock.calls[1][1].method).toBe('DELETE')
    expect(onChange).toHaveBeenLastCalledWith({ status: 'none', requestId: null })
  })

  it('friends → enlace a comparar; eliminar pide confirmación', async () => {
    const fetchMock = stubFetch(() => response(null, { status: 204 }))
    vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    const onChange = renderButton({ status: 'friends', requestId: null })
    expect(screen.getByRole('link', { name: 'Comparar gustos' }).getAttribute('href')).toBe('/amigos/beto/comparar')

    await userEvent.click(screen.getByRole('button', { name: 'Eliminar amigo' }))
    expect(fetchMock).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Eliminar amigo' }))
    expect(fetchMock.mock.calls[0][0]).toBe('/api/friends/beto')
    expect(onChange).toHaveBeenCalledWith({ status: 'none', requestId: null })
  })

  it('compact con friends no muestra «Eliminar amigo»; self no muestra nada', () => {
    renderButton({ status: 'friends' }, { compact: true })
    expect(screen.queryByRole('button', { name: 'Eliminar amigo' })).toBeNull()
    const { container } = render(
      <MemoryRouter>
        <FriendshipButton username="yo" friendship={{ status: 'self' }} onChange={() => {}} />
      </MemoryRouter>,
    )
    expect(container.innerHTML).toBe('')
  })

  it('un error del backend se muestra y no cambia la relación', async () => {
    stubFetch(() => response({ error: 'Ya le enviaste una solicitud a beto' }, { status: 409 }))
    const onChange = renderButton({ status: 'none', requestId: null })
    await userEvent.click(screen.getByRole('button', { name: 'Agregar amigo' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Ya le enviaste una solicitud a beto')
    expect(onChange).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Agregar amigo' }).disabled).toBe(false)
  })
})
