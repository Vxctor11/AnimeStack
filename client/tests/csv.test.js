// QA-12: separador del CSV según la configuración regional (FRONT-10, contrato C-1 v2).
import { describe, it, expect, vi } from 'vitest'
import { csvSeparator } from '../src/lib/csv.js'

describe('csvSeparator (FRONT-10)', () => {
  it.each([
    ['es-ES', 'semicolon'],
    ['es-AR', 'semicolon'],
    ['de-DE', 'semicolon'],
    ['en-US', 'comma'],
    ['es-MX', 'comma'],
    ['en-GB', 'comma'],
  ])('%s → %s', (locale, sep) => {
    expect(csvSeparator(locale)).toBe(sep)
  })

  it.each([['no es un locale!'], ['es_ES_'], ['']])('locale inválido (%j) → comma, sin lanzar', (locale) => {
    expect(() => csvSeparator(locale)).not.toThrow()
    expect(csvSeparator(locale)).toBe('comma')
  })

  it('si Intl.NumberFormat falla → comma', () => {
    vi.spyOn(Intl, 'NumberFormat').mockImplementation(() => {
      throw new Error('sin Intl')
    })
    expect(csvSeparator('es-ES')).toBe('comma')
  })

  it('sin argumento usa navigator.language', () => {
    const language = vi.spyOn(navigator, 'language', 'get')
    language.mockReturnValue('es-ES')
    expect(csvSeparator()).toBe('semicolon')
    language.mockReturnValue('en-US')
    expect(csvSeparator()).toBe('comma')
  })
})
