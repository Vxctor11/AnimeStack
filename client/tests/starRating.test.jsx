// QA-23: puntuar con 5 estrellas con medias (contrato C-7, PLAN-R8 §1; FRONT-17).
// score entero 1–10 o null; cada media estrella = 1 punto (★★★½☆ = 7). 10 radios nativos con
// nombre «3,5 estrellas» / «3.5 stars» dentro de un fieldset «Puntuación» / «Rating».
// Se prueba por roles y etiquetas accesibles, no por clases internas.
import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, within, waitFor, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import EntryEditor from '../src/components/EntryEditor.jsx'
import { LanguageProvider } from '../src/context/LanguageContext.jsx'
import { LANGUAGE_STORAGE_KEY } from '../src/i18n/language.js'
import * as status from '../src/lib/status.js'
import { deferred, response, stubFetch } from './helpers.js'

const BASE = { malId: 1, title: 'Cowboy Bebop', titleEnglish: 'Cowboy Bebop', status: 'watched', episodesWatched: 26, episodesTotal: 26 }

// Como en las páginas reales: el editor recibe la entrada y la reemplaza con lo que devuelve la API.
function Harness({ initial }) {
  const [entry, setEntry] = useState(initial)
  return entry && <EntryEditor entry={entry} onChange={setEntry} />
}

function renderEditor({ score = 7, lang = 'es', entry = {} } = {}) {
  localStorage.setItem(LANGUAGE_STORAGE_KEY, lang)
  return render(
    <LanguageProvider>
      <Harness initial={{ ...BASE, score, ...entry }} />
    </LanguageProvider>,
  )
}

// Backend simulado: el PATCH devuelve la entrada con la nota pedida.
function backend() {
  return stubFetch((url, init) => {
    const body = init.body ? JSON.parse(init.body) : {}
    return response({ entry: { ...BASE, score: body.score } })
  })
}

const patches = (fetchMock) =>
  fetchMock.mock.calls.filter(([, init]) => init.method === 'PATCH').map(([, init]) => JSON.parse(init.body))

// Nombre accesible de la estrella que vale `score` puntos (score/2 estrellas).
const starName = (score, lang) => {
  const n = new Intl.NumberFormat(lang).format(score / 2)
  return lang === 'es' ? new RegExp(`^${n} estrellas?$`) : new RegExp(`^${n} stars?$`)
}
const TEXT = { es: { group: 'Puntuación', clear: 'Quitar nota', none: 'Sin puntuar' }, en: { group: 'Rating', clear: 'Clear rating', none: 'Not rated' } }

const group = (lang = 'es') => screen.getByRole('group', { name: TEXT[lang].group })
const radios = (lang = 'es') => within(group(lang)).getAllByRole('radio')
const checkedValue = (lang = 'es') => {
  const checked = radios(lang).filter((r) => r.checked)
  return checked.length ? checked.map((r) => r.value) : null
}
const halfOf = (radio) => radio.labels?.[0] ?? radio
// Deshabilitado por el radio o por su fieldset (la propiedad .disabled no ve el del fieldset).
const isDisabled = (el) => el.matches(':disabled')

afterEach(() => localStorage.clear())

describe('estructura accesible (C-7)', () => {
  for (const lang of ['es', 'en']) {
    it(`${lang}: fieldset «${TEXT[lang].group}» con 10 radios nombrados de media en media estrella`, () => {
      renderEditor({ lang })
      const fieldset = group(lang)
      expect(fieldset.tagName).toBe('FIELDSET')
      const list = radios(lang)
      expect(list).toHaveLength(10)
      for (let score = 1; score <= 10; score++) {
        const radio = within(fieldset).getByRole('radio', { name: starName(score, lang) })
        expect(Number(radio.value), `score ${score}`).toBe(score)
      }
      // Todos del mismo grupo nativo (las flechas se mueven entre ellos).
      expect(new Set(list.map((r) => r.name)).size).toBe(1)
      expect(list.every((r) => r.type === 'radio')).toBe(true)
    })
  }

  it('el desplegable 1–10 ya no existe y SCORES se borró de lib/status.js', () => {
    renderEditor()
    expect(screen.queryByRole('combobox', { name: 'Puntuación' })).toBeNull()
    expect(document.querySelector('select option[value="10"]')).toBeNull()
    expect(status).not.toHaveProperty('SCORES')
  })

  it('con «Quiero ver» no hay control de puntuación (como antes)', () => {
    renderEditor({ score: null, entry: { status: 'plan_to_watch', episodesWatched: 0 } })
    expect(screen.queryByRole('group', { name: 'Puntuación' })).toBeNull()
    expect(screen.queryAllByRole('radio')).toHaveLength(0)
  })

  it.each(['watching', 'dropped'])('con «%s» sí aparece', (s) => {
    renderEditor({ entry: { status: s, episodesWatched: 3 } })
    expect(radios()).toHaveLength(10)
  })
})

describe('valor → estrellas y texto', () => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])('es: score %i → marca su radio y dice «x / 5»', (score) => {
    renderEditor({ score })
    expect(checkedValue()).toEqual([String(score)])
    const shown = new Intl.NumberFormat('es').format(score / 2)
    expect(document.body.textContent).toContain(`${shown} / 5`)
  })

  it('en: 7 → «3.5 / 5»; 1 → «0.5 / 5»', () => {
    const { unmount } = renderEditor({ score: 7, lang: 'en' })
    expect(document.body.textContent).toContain('3.5 / 5')
    unmount()
    renderEditor({ score: 1, lang: 'en' })
    expect(document.body.textContent).toContain('0.5 / 5')
  })

  for (const lang of ['es', 'en']) {
    it(`${lang}: null → ningún radio marcado, «${TEXT[lang].none}» y sin «${TEXT[lang].clear}»`, () => {
      renderEditor({ score: null, lang })
      expect(checkedValue(lang)).toBeNull()
      expect(document.body.textContent).toContain(TEXT[lang].none)
      expect(screen.queryByRole('button', { name: TEXT[lang].clear })).toBeNull()
    })
  }
})

describe('ratón / toque: cada mitad', () => {
  it.each([
    [4, 'izquierda', 7],
    [4, 'derecha', 8],
    [1, 'izquierda', 1],
    [1, 'derecha', 2],
    [5, 'izquierda', 9],
    [5, 'derecha', 10],
  ])('estrella %i, mitad %s → PATCH { score: %i } y queda marcada', async (star, half, score) => {
    const fetchMock = backend()
    const user = userEvent.setup()
    renderEditor({ score: 3 })
    // Cada mitad es la etiqueta de su radio: izquierda = 2n − 1, derecha = 2n.
    const radio = within(group()).getByRole('radio', { name: starName(2 * star - (half === 'izquierda' ? 1 : 0), 'es') })
    expect(Number(radio.value)).toBe(score)
    await user.click(halfOf(radio))
    await waitFor(() => expect(patches(fetchMock)).toEqual([{ score }]))
    await waitFor(() => expect(checkedValue()).toEqual([String(score)]))
    expect(fetchMock.mock.calls.at(-1)[0]).toBe('/api/me/list/1')
  })

  it('tocar el valor ya elegido no lo borra ni manda nada', async () => {
    const fetchMock = backend()
    const user = userEvent.setup()
    renderEditor({ score: 7 })
    const radio = within(group()).getByRole('radio', { name: starName(7, 'es') })
    await user.click(halfOf(radio))
    await user.click(radio)
    expect(patches(fetchMock)).toEqual([])
    expect(checkedValue()).toEqual(['7'])
  })

  it('pasar el ratón no guarda nada', async () => {
    const fetchMock = backend()
    const user = userEvent.setup()
    renderEditor({ score: 7 })
    const radio = within(group()).getByRole('radio', { name: starName(10, 'es') })
    await user.hover(halfOf(radio))
    await user.unhover(halfOf(radio))
    expect(patches(fetchMock)).toEqual([])
    expect(checkedValue()).toEqual(['7'])
  })
})

describe('«Quitar nota»', () => {
  for (const lang of ['es', 'en']) {
    it(`${lang}: «${TEXT[lang].clear}» → PATCH { score: null }, queda «${TEXT[lang].none}» y el botón desaparece`, async () => {
      const fetchMock = backend()
      const user = userEvent.setup()
      renderEditor({ score: 7, lang })
      await user.click(screen.getByRole('button', { name: TEXT[lang].clear }))
      await waitFor(() => expect(patches(fetchMock)).toEqual([{ score: null }]))
      await waitFor(() => expect(screen.queryByRole('button', { name: TEXT[lang].clear })).toBeNull())
      expect(checkedValue(lang)).toBeNull()
      expect(document.body.textContent).toContain(TEXT[lang].none)
    })
  }
})

describe('teclado (grupo de radios nativo)', () => {
  it('flecha derecha sube media estrella y flecha izquierda baja media', async () => {
    const fetchMock = backend()
    const user = userEvent.setup()
    renderEditor({ score: 7 })
    within(group()).getByRole('radio', { name: starName(7, 'es') }).focus()
    await user.keyboard('{ArrowRight}')
    await waitFor(() => expect(patches(fetchMock)).toEqual([{ score: 8 }]))
    await waitFor(() => expect(checkedValue()).toEqual(['8']))
    await waitFor(() => expect(radios().every((r) => !isDisabled(r))).toBe(true))
    within(group()).getByRole('radio', { name: starName(8, 'es') }).focus()
    await user.keyboard('{ArrowLeft}')
    await waitFor(() => expect(patches(fetchMock)).toEqual([{ score: 8 }, { score: 7 }]))
    await waitFor(() => expect(checkedValue()).toEqual(['7']))
  })

  it('sin nota, el grupo se alcanza con Tab (algún radio es enfocable)', async () => {
    backend()
    const user = userEvent.setup()
    renderEditor({ score: null })
    for (let i = 0; i < 10 && !group().contains(document.activeElement); i++) await user.tab()
    expect(group().contains(document.activeElement)).toBe(true)
    expect(document.activeElement.type).toBe('radio')
  })
})

describe('mientras guarda y si falla', () => {
  it('deshabilitado mientras guarda (busy)', async () => {
    const pending = deferred()
    stubFetch(() => pending.promise)
    const user = userEvent.setup()
    renderEditor({ score: 7 })
    await user.click(halfOf(within(group()).getByRole('radio', { name: starName(9, 'es') })))
    await waitFor(() => expect(radios().every((r) => isDisabled(r))).toBe(true))
    expect(isDisabled(screen.getByRole('button', { name: 'Quitar nota' }))).toBe(true)
    // Mientras guarda ya se ve el valor nuevo (FRONT-17, nota 2 del Lead).
    expect(checkedValue()).toEqual(['9'])
    expect(document.body.textContent).toContain('4,5 / 5')
    pending.resolve(response({ entry: { ...BASE, score: 9 } }))
    await waitFor(() => expect(radios().every((r) => !isDisabled(r))).toBe(true))
    expect(checkedValue()).toEqual(['9'])
  })

  it('si el servidor falla, vuelve al valor anterior y muestra el error', async () => {
    stubFetch(() => response({ error: 'Solo puedes puntuar animes que ya empezaste' }, { status: 400 }))
    const user = userEvent.setup()
    renderEditor({ score: 7 })
    await user.click(halfOf(within(group()).getByRole('radio', { name: starName(3, 'es') })))
    expect((await screen.findByRole('alert')).textContent).toContain('Solo puedes puntuar animes que ya empezaste')
    await waitFor(() => expect(checkedValue()).toEqual(['7']))
    expect(document.body.textContent).toContain('3,5 / 5')
  })

  it('si falla «Quitar nota», la nota sigue', async () => {
    stubFetch(() => Promise.reject(new TypeError('Failed to fetch')))
    const user = userEvent.setup()
    renderEditor({ score: 4 })
    await user.click(screen.getByRole('button', { name: 'Quitar nota' }))
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(checkedValue()).toEqual(['4'])
    expect(screen.getByRole('button', { name: 'Quitar nota' })).toBeTruthy()
  })

  it('un clic directo en el radio (sin pasar por la etiqueta) también guarda el entero', async () => {
    const fetchMock = backend()
    renderEditor({ score: 2 })
    fireEvent.click(within(group()).getByRole('radio', { name: starName(6, 'es') }))
    await waitFor(() => expect(patches(fetchMock)).toEqual([{ score: 6 }]))
  })
})
