import { describe, it, expect, vi } from 'vitest'
import { renderHook, waitFor, act } from '@testing-library/react'
import { useDebouncedQuery } from '../src/hooks/useDebouncedQuery.js'

const DELAY = 40
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function setup(fetcher, props = {}) {
  return renderHook(({ query, ...rest }) => useDebouncedQuery({ query, minChars: 3, delayMs: DELAY, fetcher, ...rest }), {
    initialProps: { query: '', ...props },
  })
}

describe('useDebouncedQuery', () => {
  it('por debajo del mínimo de letras no pide nada', async () => {
    const fetcher = vi.fn(async () => [])
    const { result, rerender } = setup(fetcher)
    rerender({ query: 'na' })
    await sleep(DELAY * 2)
    expect(fetcher).not.toHaveBeenCalled()
    expect(result.current.current).toBeNull()
  })

  it('espera el debounce y solo pide la última consulta', async () => {
    const fetcher = vi.fn(async (q) => [q])
    const { result, rerender } = setup(fetcher)
    rerender({ query: 'nar' })
    rerender({ query: 'naru' })
    rerender({ query: 'narut' })
    expect(fetcher).not.toHaveBeenCalled()
    await waitFor(() => expect(result.current.current?.status).toBe('done'))
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(fetcher.mock.calls[0][0]).toBe('narut')
    expect(result.current.current).toMatchObject({ q: 'narut', data: ['narut'] })
  })

  it('al cambiar la consulta aborta la petición en curso', async () => {
    const signals = []
    const fetcher = vi.fn((q, signal) => {
      signals.push(signal)
      return new Promise(() => {})
    })
    const { rerender } = setup(fetcher)
    rerender({ query: 'bebop' })
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1))
    rerender({ query: 'bebo' })
    expect(signals[0].aborted).toBe(true)
  })

  it('un error deja status error con el mensaje; retry vuelve a pedir', async () => {
    const fetcher = vi.fn().mockRejectedValueOnce(new Error('Sin conexión')).mockResolvedValueOnce(['ok'])
    const { result, rerender } = setup(fetcher)
    rerender({ query: 'bebop' })
    await waitFor(() => expect(result.current.current?.status).toBe('error'))
    expect(result.current.current.message).toBe('Sin conexión')
    act(() => result.current.retry())
    await waitFor(() => expect(result.current.current?.status).toBe('done'))
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it('con caché, una consulta ya guardada no vuelve a pedirse', async () => {
    const cache = new Map([['bebop', ['guardado']]])
    const fetcher = vi.fn(async () => ['red'])
    const { result, rerender } = setup(fetcher, { cache })
    rerender({ query: 'bebop', cache })
    await waitFor(() => expect(result.current.current?.data).toEqual(['guardado']))
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('enabled=false no pide aunque haya letras suficientes', async () => {
    const fetcher = vi.fn(async () => [])
    const { rerender } = setup(fetcher, { enabled: false })
    rerender({ query: 'bebop', enabled: false })
    await sleep(DELAY * 2)
    expect(fetcher).not.toHaveBeenCalled()
  })
})
