// QA-20: idioma del front (contrato C-5, PLAN-R5 §1; FRONT-13).
// localStorage['animestack_lang'] (es|en) > navigator.languages[0] (es… → es) > en.
// Toda petición de api/client.js, descargas incluidas, manda Accept-Language con el idioma activo.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { response, stubFetch } from './helpers.js'
import { LANGUAGE_STORAGE_KEY } from '../src/i18n/language.js'
import { LanguageProvider } from '../src/context/LanguageContext.jsx'
import LanguageSelector from '../src/components/LanguageSelector.jsx'
import { api, downloadFile } from '../src/api/client.js'
import { translate } from '../src/i18n/translate.js'
import es from '../src/i18n/es.js'
import en from '../src/i18n/en.js'

// Idiomas del dispositivo: navigator.languages (lista) y navigator.language (uno).
function device(languages, language = languages?.[0]) {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(languages)
  vi.spyOn(navigator, 'language', 'get').mockReturnValue(language)
}

// language.js guarda estado de módulo (la elección sin guardar): cada caso con un módulo nuevo.
async function freshLanguage() {
  vi.resetModules()
  return import('../src/i18n/language.js')
}

beforeEach(() => localStorage.clear())
afterEach(() => localStorage.clear())

describe('detección (C-5): localStorage > navigator.languages > en', () => {
  it.each([
    ['es-ES', ['es-ES', 'en'], 'es'],
    ['es-MX', ['es-MX'], 'es'],
    ['ES (mayúsculas)', ['ES'], 'es'],
    ['es solo', ['es'], 'es'],
    ['en-US con es después', ['en-US', 'es'], 'en'],
    ['pt-BR', ['pt-BR'], 'en'],
    ['fr', ['fr-FR'], 'en'],
  ])('dispositivo %s → %s', async (_, languages, expected) => {
    device(languages)
    expect((await freshLanguage()).getLanguage()).toBe(expected)
  })

  it('sin navigator.languages usa navigator.language', async () => {
    device(undefined, 'es-AR')
    expect((await freshLanguage()).getLanguage()).toBe('es')
    device(undefined, 'de')
    expect((await freshLanguage()).getLanguage()).toBe('en')
  })

  it('sin ningún dato del dispositivo → en', async () => {
    device([], undefined)
    expect((await freshLanguage()).getLanguage()).toBe('en')
    device(undefined, undefined)
    expect((await freshLanguage()).getLanguage()).toBe('en')
  })

  it('lo guardado gana al dispositivo, en los dos sentidos', async () => {
    device(['es-ES'])
    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'en')
    expect((await freshLanguage()).getLanguage()).toBe('en')
    device(['en-US'])
    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'es')
    expect((await freshLanguage()).getLanguage()).toBe('es')
  })

  it.each(['fr', 'ES', 'es-MX', '', 'null'])('un valor guardado no válido (%j) se ignora y manda el dispositivo', async (value) => {
    device(['en-US'])
    localStorage.setItem(LANGUAGE_STORAGE_KEY, value)
    expect((await freshLanguage()).getLanguage()).toBe('en')
  })

  it('si localStorage falla al leer, manda el dispositivo; si falla al guardar, la elección dura en memoria', async () => {
    device(['es-ES'])
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('bloqueado')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('bloqueado')
    })
    const mod = await freshLanguage()
    expect(mod.getLanguage()).toBe('es')
    expect(() => mod.saveLanguage('en')).not.toThrow()
    expect(mod.getLanguage()).toBe('en')
  })
})

describe('selector y persistencia', () => {
  const renderSelector = () =>
    render(
      <LanguageProvider>
        <LanguageSelector />
      </LanguageProvider>,
    )

  it('arranca con el idioma del dispositivo, pone <html lang> y marca el botón', () => {
    device(['en-US'])
    renderSelector()
    expect(document.documentElement.lang).toBe('en')
    expect(screen.getByRole('group', { name: 'Language' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'English' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: 'Español' }).getAttribute('aria-pressed')).toBe('false')
    // Nada se guarda mientras no se toque el selector.
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBeNull()
  })

  it('al elegir ES guarda la elección, cambia <html lang> y el texto del grupo; y vuelve a EN', async () => {
    device(['en-US'])
    const user = userEvent.setup()
    renderSelector()
    await user.click(screen.getByRole('button', { name: 'Español' }))
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('es')
    expect(document.documentElement.lang).toBe('es')
    expect(screen.getByRole('group', { name: 'Idioma' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Español' }).getAttribute('aria-pressed')).toBe('true')

    await user.click(screen.getByRole('button', { name: 'English' }))
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('en')
    expect(document.documentElement.lang).toBe('en')
  })

  it('la elección sobrevive a recargar (otro montaje) aunque el dispositivo diga otra cosa', async () => {
    device(['es-ES'])
    const user = userEvent.setup()
    const { unmount } = renderSelector()
    expect(document.documentElement.lang).toBe('es')
    await user.click(screen.getByRole('button', { name: 'English' }))
    unmount()
    renderSelector()
    expect(document.documentElement.lang).toBe('en')
    expect(screen.getByRole('button', { name: 'English' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('cada botón se nombra en su propio idioma (lang=)', () => {
    device(['en-US'])
    renderSelector()
    expect(screen.getByRole('button', { name: 'Español' }).getAttribute('lang')).toBe('es')
    expect(screen.getByRole('button', { name: 'English' }).getAttribute('lang')).toBe('en')
  })

  it('un cambio hecho en otra pestaña (evento storage) se aplica aquí', () => {
    device(['es-ES'])
    renderSelector()
    expect(document.documentElement.lang).toBe('es')
    act(() => {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, 'en')
      window.dispatchEvent(new StorageEvent('storage', { key: LANGUAGE_STORAGE_KEY, newValue: 'en' }))
    })
    expect(document.documentElement.lang).toBe('en')
    expect(screen.getByRole('button', { name: 'English' }).getAttribute('aria-pressed')).toBe('true')
  })
})

describe('Accept-Language en las peticiones', () => {
  const sentLanguage = (fetchMock, call = -1) => new Headers(fetchMock.mock.calls.at(call)[1].headers).get('Accept-Language')

  it('api() manda el idioma del dispositivo y, tras elegir otro, el elegido', async () => {
    device(['en-US'])
    const fetchMock = stubFetch(() => response({ ok: true }))
    await api('/health')
    expect(sentLanguage(fetchMock)).toBe('en')

    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'es')
    await api('/health')
    expect(sentLanguage(fetchMock)).toBe('es')
  })

  it('conserva Content-Type y credentials al añadir la cabecera (JSON y archivo)', async () => {
    device(['es-ES'])
    const fetchMock = stubFetch(() => response({ ok: true }))
    await api('/me/list/1', { method: 'PUT', body: { status: 'watching' } })
    let [url, init] = fetchMock.mock.calls.at(-1)
    expect(url).toBe('/api/me/list/1')
    expect(init.credentials).toBe('include')
    expect(new Headers(init.headers).get('Content-Type')).toBe('application/json')
    expect(new Headers(init.headers).get('Accept-Language')).toBe('es')

    await api('/me/avatar', { method: 'PUT', file: new Blob(['x'], { type: 'image/png' }) })
    ;[, init] = fetchMock.mock.calls.at(-1)
    expect(new Headers(init.headers).get('Content-Type')).toBe('image/png')
    expect(new Headers(init.headers).get('Accept-Language')).toBe('es')
  })

  it('las descargas (downloadFile) también la mandan', async () => {
    device(['en-GB'])
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x')
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const fetchMock = stubFetch(() =>
      response('a,b\r\n', { headers: { 'Content-Type': 'text/csv', 'Content-Disposition': 'attachment; filename="x.csv"' } }),
    )
    await downloadFile('/me/export?format=csv')
    expect(sentLanguage(fetchMock)).toBe('en')
  })

  it('el mensaje de error que llega del backend se muestra tal cual (ya viene traducido)', async () => {
    device(['en-US'])
    stubFetch(() => response({ error: 'You need to log in' }, { status: 401 }))
    await expect(api('/auth/me')).rejects.toMatchObject({ status: 401, message: 'You need to log in' })
  })
})

describe('diccionarios del front', () => {
  const placeholders = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()

  it('es y en tienen las mismas claves y los mismos {marcadores}', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(es).sort())
    for (const key of Object.keys(es)) expect(placeholders(en[key]), key).toEqual(placeholders(es[key]))
  })

  it('ningún texto vacío ni igual a su clave', () => {
    for (const [lang, dict] of Object.entries({ es, en })) {
      for (const [key, value] of Object.entries(dict)) {
        expect(typeof value, `${lang} ${key}`).toBe('string')
        expect(value.trim(), `${lang} ${key}`).not.toBe('')
        expect(value, `${lang} ${key}`).not.toBe(key)
      }
    }
  })

  it('el inglés no tiene restos en español (tildes, ñ, ¿, ¡)', () => {
    for (const [key, value] of Object.entries(en)) expect(value, key).not.toMatch(/[áéíóúñÁÉÍÓÚÑ¿¡]/)
  })

  it('translate: cae al español o a la clave', () => {
    const key = 'language.label'
    expect(translate('en', key)).toBe(en[key])
    expect(translate('fr', key)).toBe(es[key])
    expect(translate('en', 'no.existe')).toBe('no.existe')
  })
})
