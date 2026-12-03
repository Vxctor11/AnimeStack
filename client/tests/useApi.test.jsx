import { describe, it, expect } from 'vitest'
import { renderHook, waitFor, act } from '@testing-library/react'
import { useApi } from '../src/hooks/useApi.js'
import { response, stubFetch, deferred } from './helpers.js'

describe('useApi', () => {
  it('con path null no pide nada y no está cargando', () => {
    const fetchMock = stubFetch(() => response({}))
    const { result } = renderHook(() => useApi(null))
    expect(fetchMock).not.toHaveBeenCalled()
    expect(result.current).toMatchObject({ data: null, error: null, loading: false })
  })

  it('carga el GET con /api delante y expone los datos', async () => {
    const fetchMock = stubFetch(() => response({ items: [1] }))
    const { result } = renderHook(() => useApi('/me/list'))
    expect(result.current.loading).toBe(true)
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.data).toEqual({ items: [1] })
    expect(fetchMock.mock.calls[0][0]).toBe('/api/me/list')
    expect(fetchMock.mock.calls[0][1].credentials).toBe('include')
  })

  it('un error HTTP llega como error con el mensaje del backend', async () => {
    stubFetch(() => response({ error: 'Necesitas iniciar sesión' }, { status: 500 }))
    const { result } = renderHook(() => useApi('/me/list'))
    await waitFor(() => expect(result.current.error).not.toBeNull())
    expect(result.current.error.message).toBe('Necesitas iniciar sesión')
    expect(result.current.error.status).toBe(500)
    expect(result.current.data).toBeNull()
  })

  it('al cambiar de path cancela la petición anterior y no mezcla respuestas', async () => {
    const slow = deferred()
    const fetchMock = stubFetch((url) => (url.endsWith('watching') ? slow.promise : response({ tab: 'watched' })))
    const { result, rerender } = renderHook(({ path }) => useApi(path), { initialProps: { path: '/me/list?status=watching' } })
    rerender({ path: '/me/list?status=watched' })
    await waitFor(() => expect(result.current.data).toEqual({ tab: 'watched' }))
    expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(true)
    slow.resolve(response({ tab: 'watching' }))
    await new Promise((r) => setTimeout(r, 0))
    expect(result.current.data).toEqual({ tab: 'watched' })
  })

  it('setData actualiza los datos actuales', async () => {
    stubFetch(() => response({ counts: { watched: 1 } }))
    const { result } = renderHook(() => useApi('/me/list'))
    await waitFor(() => expect(result.current.data).not.toBeNull())
    act(() => result.current.setData((d) => ({ ...d, counts: { watched: 2 } })))
    expect(result.current.data.counts.watched).toBe(2)
  })

  it('setData con una clave obsoleta (otra pestaña) se ignora', async () => {
    stubFetch((url) => response({ tab: url }))
    const { result, rerender } = renderHook(({ path }) => useApi(path), { initialProps: { path: '/a' } })
    await waitFor(() => expect(result.current.data).toEqual({ tab: '/api/a' }))
    const staleSetData = result.current.setData
    rerender({ path: '/b' })
    await waitFor(() => expect(result.current.data).toEqual({ tab: '/api/b' }))
    act(() => staleSetData(() => ({ tab: 'corrupto' })))
    expect(result.current.data).toEqual({ tab: '/api/b' })
  })

  it('setData sin datos (data === null tras un error) no lanza ni inventa datos', async () => {
    stubFetch(() => response({ error: 'x' }, { status: 502 }))
    const { result } = renderHook(() => useApi('/me/list'))
    await waitFor(() => expect(result.current.error).not.toBeNull())
    expect(() => act(() => result.current.setData((d) => ({ ...d, counts: d.counts })))).not.toThrow()
    expect(result.current.data).toBeNull()
  })

  it('reload vuelve a pedir', async () => {
    const fetchMock = stubFetch(() => response({ ok: true }))
    const { result } = renderHook(() => useApi('/me/list'))
    await waitFor(() => expect(result.current.loading).toBe(false))
    act(() => result.current.reload())
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(result.current.loading).toBe(false))
  })
})
