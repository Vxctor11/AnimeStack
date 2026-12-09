// La pestaña activa se desliza a la vista dentro de la fila (sin mover la página) y los bordes con
// más pestañas se marcan para el desvanecido. jsdom no mide ni desliza: se simulan las medidas.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import Tabs from '../src/components/Tabs.jsx'

// Fila de 300 px con 4 pestañas de 120 px (480 px de contenido).
const WIDTH = 300
const TAB = 120
const TABS = ['uno', 'dos', 'tres', 'cuatro'].map((id) => ({ id, label: id, to: `/?vista=${id}` }))
let scroll

beforeEach(() => {
  scroll = 0
  const isNav = (el) => el.classList?.contains('tabs')
  vi.spyOn(HTMLElement.prototype, 'scrollLeft', 'get').mockImplementation(function get() {
    return isNav(this) ? scroll : 0
  })
  vi.spyOn(HTMLElement.prototype, 'scrollLeft', 'set').mockImplementation(function set(value) {
    if (isNav(this)) scroll = Math.max(0, Math.min(value, TABS.length * TAB - WIDTH))
  })
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function get() {
    return isNav(this) ? WIDTH : 0
  })
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function get() {
    return isNav(this) ? TABS.length * TAB : 0
  })
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function rect() {
    if (isNav(this)) return { left: 0, right: WIDTH }
    const i = [...this.parentElement.children].indexOf(this)
    return { left: i * TAB - scroll, right: (i + 1) * TAB - scroll }
  })
})
afterEach(() => vi.restoreAllMocks())

const ui = (current) => (
  <MemoryRouter>
    <Tabs tabs={TABS} current={current} label="Secciones" />
  </MemoryRouter>
)
const nav = () => screen.getByRole('navigation', { name: 'Secciones' })

describe('Tabs: la activa a la vista', () => {
  it('al cargar con la última activa, la fila se desliza hasta el final (sin mover la página)', async () => {
    const pageScroll = vi.fn()
    vi.stubGlobal('scrollTo', pageScroll)
    Element.prototype.scrollIntoView = vi.fn()
    await act(async () => render(ui('cuatro')))
    expect(scroll).toBe(180)
    expect(pageScroll).not.toHaveBeenCalled()
    expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled()
    delete Element.prototype.scrollIntoView
    vi.unstubAllGlobals()
  })

  it('con la primera activa no se desliza', async () => {
    await act(async () => render(ui('uno')))
    expect(scroll).toBe(0)
  })

  it('al cambiar de pestaña la nueva activa queda a la vista, fuera de los bordes desvanecidos', async () => {
    let rerender
    await act(async () => {
      ;({ rerender } = render(ui('uno')))
    })
    await act(async () => rerender(ui('tres')))
    // «tres» ocupa 240–360 en la fila de 300: se desplaza lo que falta más el margen del desvanecido.
    expect(scroll).toBe(100)
    await act(async () => rerender(ui('uno')))
    expect(scroll).toBe(0)
  })

  it('marca los bordes que tienen más pestañas y se actualiza al deslizar', async () => {
    await act(async () => render(ui('uno')))
    expect(nav().hasAttribute('data-more-start')).toBe(false)
    expect(nav().hasAttribute('data-more-end')).toBe(true)

    await act(async () => {
      scroll = 90
      nav().dispatchEvent(new Event('scroll'))
    })
    expect(nav().hasAttribute('data-more-start')).toBe(true)
    expect(nav().hasAttribute('data-more-end')).toBe(true)

    await act(async () => {
      scroll = 180
      nav().dispatchEvent(new Event('scroll'))
    })
    expect(nav().hasAttribute('data-more-end')).toBe(false)
  })
})
