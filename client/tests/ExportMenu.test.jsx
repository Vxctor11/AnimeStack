import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ExportMenu from '../src/components/ExportMenu.jsx'
import { response, stubFetch } from './helpers.js'

const WATCHED = { value: 'watched', label: 'Visto', slug: 'visto' }

let clicked
beforeEach(() => {
  clicked = []
  // jsdom no implementa createObjectURL: se define y se restaura en afterEach (restoreAllMocks).
  URL.createObjectURL ??= () => ''
  URL.revokeObjectURL ??= () => {}
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x')
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () {
    clicked.push({ href: this.getAttribute('href'), download: this.download })
  })
})

const csvResponse = () =>
  response('﻿mal_id,title\r\n', {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="animestack-ana-2026-12-03.csv"' },
  })

describe('ExportMenu (contrato C-1)', () => {
  it('por defecto exporta la pestaña actual: ?format=csv&status=<estado>', async () => {
    const fetchMock = stubFetch(() => csvResponse())
    render(<ExportMenu status={WATCHED} />)
    await userEvent.click(screen.getByRole('button', { name: 'Exportar CSV' }))
    const url = new URL(fetchMock.mock.calls[0][0], 'http://x')
    expect(url.pathname).toBe('/api/me/export')
    expect(Object.fromEntries(url.searchParams)).toEqual({ format: 'csv', status: 'watched' })
  })

  it('«Toda la lista» exporta sin status', async () => {
    const fetchMock = stubFetch(() => response({ items: [] }, { headers: { 'Content-Disposition': 'attachment; filename="a.json"' } }))
    render(<ExportMenu status={WATCHED} />)
    await userEvent.selectOptions(screen.getByLabelText('Exportar'), 'all')
    await userEvent.click(screen.getByRole('button', { name: 'Exportar JSON' }))
    const url = new URL(fetchMock.mock.calls[0][0], 'http://x')
    expect(Object.fromEntries(url.searchParams)).toEqual({ format: 'json' })
  })

  it('descarga con el nombre que manda Content-Disposition', async () => {
    stubFetch(() => csvResponse())
    render(<ExportMenu status={WATCHED} />)
    await userEvent.click(screen.getByRole('button', { name: 'Exportar CSV' }))
    expect(clicked).toEqual([{ href: 'blob:x', download: 'animestack-ana-2026-12-03.csv' }])
  })

  describe('separador según la configuración regional (C-1 v2, FRONT-10)', () => {
    const exportAs = async (language, button, { all = false } = {}) => {
      vi.spyOn(navigator, 'language', 'get').mockReturnValue(language)
      const fetchMock = stubFetch(() => csvResponse())
      render(<ExportMenu status={WATCHED} />)
      if (all) await userEvent.selectOptions(screen.getByLabelText('Exportar'), 'all')
      await userEvent.click(screen.getByRole('button', { name: button }))
      return Object.fromEntries(new URL(fetchMock.mock.calls[0][0], 'http://x').searchParams)
    }

    it('es-ES: el CSV pide sep=semicolon', async () => {
      expect(await exportAs('es-ES', 'Exportar CSV')).toEqual({ format: 'csv', status: 'watched', sep: 'semicolon' })
    })

    it('es-ES y toda la lista: sep=semicolon sin status', async () => {
      expect(await exportAs('es-ES', 'Exportar CSV', { all: true })).toEqual({ format: 'csv', sep: 'semicolon' })
    })

    it.each([['en-US'], ['es-MX']])('%s: el CSV no manda sep (vale comma por defecto)', async (language) => {
      expect(await exportAs(language, 'Exportar CSV')).toEqual({ format: 'csv', status: 'watched' })
    })

    it('es-ES: el JSON no manda sep', async () => {
      expect(await exportAs('es-ES', 'Exportar JSON')).toEqual({ format: 'json', status: 'watched' })
    })
  })

  it('un error del backend se muestra y los botones vuelven a habilitarse', async () => {
    stubFetch(() => response({ error: 'Revisa los datos enviados' }, { status: 400 }))
    render(<ExportMenu status={WATCHED} />)
    await userEvent.click(screen.getByRole('button', { name: 'Exportar CSV' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Revisa los datos enviados')
    expect(screen.getByRole('button', { name: 'Exportar JSON' }).disabled).toBe(false)
    expect(clicked).toEqual([])
  })
})
