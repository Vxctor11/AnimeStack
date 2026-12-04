// QA-21: etiqueta del estado de emisión (contrato C-6, PLAN-R6 §1; FRONT-15).
// Texto y color (el color nunca es la única señal); con null, ausente o desconocido no se pinta nada.
import { describe, it, expect, afterEach } from 'vitest'
import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import AiringBadge from '../src/components/AiringBadge.jsx'
import AnimeGrid from '../src/components/AnimeGrid.jsx'
import { LanguageProvider } from '../src/context/LanguageContext.jsx'
import { LANGUAGE_STORAGE_KEY } from '../src/i18n/language.js'
import es from '../src/i18n/es.js'
import en from '../src/i18n/en.js'

const TEXT = {
  es: { airing: 'En emisión', finished: 'Finalizado', upcoming: 'Próximamente' },
  en: { airing: 'Airing', finished: 'Finished', upcoming: 'Upcoming' },
}

function renderIn(lang, ui) {
  localStorage.setItem(LANGUAGE_STORAGE_KEY, lang)
  return render(<LanguageProvider>{ui}</LanguageProvider>)
}

afterEach(() => localStorage.clear())

describe('AiringBadge', () => {
  for (const lang of ['es', 'en']) {
    it.each(['airing', 'finished', 'upcoming'])(`${lang}: %s → texto y clase propios`, (status) => {
      const { container } = renderIn(lang, <AiringBadge status={status} />)
      const badge = container.querySelector('.airing-badge')
      expect(badge).not.toBeNull()
      expect(badge.textContent).toBe(TEXT[lang][status])
      expect([...badge.classList].sort()).toEqual(['airing-badge', `airing-${status}`].sort())
      // Un solo elemento, sin nada más alrededor.
      expect(container.children).toHaveLength(1)
    })
  }

  it.each([null, undefined, '', 'Currently Airing', 'currently_airing', 'AIRING', 'hiatus', 'toString', 'constructor', '__proto__', 0, true])(
    'status %j → no pinta nada',
    (status) => {
      const { container } = renderIn('en', <AiringBadge status={status} />)
      expect(container.innerHTML).toBe('')
    },
  )

  it('sin proveedor de idioma sale en español (el valor por defecto del contexto)', () => {
    const { container } = render(<AiringBadge status="upcoming" />)
    expect(container.textContent).toBe('Próximamente')
  })

  it('los tres textos están en los dos diccionarios y son distintos entre sí', () => {
    for (const dict of [es, en]) {
      const values = ['airing.current', 'airing.finished', 'airing.upcoming'].map((k) => dict[k])
      expect(values.every((v) => typeof v === 'string' && v.trim())).toBe(true)
      expect(new Set(values).size).toBe(3)
    }
  })

  it('la ficha ya no usa detail.status (se quitó de «Información»)', () => {
    expect(Object.hasOwn(es, 'detail.status')).toBe(false)
    expect(Object.hasOwn(en, 'detail.status')).toBe(false)
  })
})

describe('AnimeGrid: la etiqueta va en cada tarjeta con estado', () => {
  const items = [
    { malId: 1, title: 'Cowboy Bebop', titleEnglish: 'Cowboy Bebop', airingStatus: 'finished' },
    { malId: 21, title: 'One Piece', titleEnglish: 'One Piece', airingStatus: 'airing' },
    { malId: 5114, title: 'Fullmetal Alchemist: Brotherhood', titleEnglish: 'The Alchemist of Steel: Brotherhood', airingStatus: 'upcoming' },
    { malId: 99, title: 'Sin estado', titleEnglish: null, airingStatus: null },
    { malId: 98, title: 'Respuesta vieja', titleEnglish: null }, // sin la clave (caché anterior a C-6)
  ]

  for (const lang of ['es', 'en']) {
    it(`${lang}: texto según el estado, dentro de su tarjeta y después del título`, () => {
      const { container } = renderIn(
        lang,
        <MemoryRouter>
          <AnimeGrid items={items} />
        </MemoryRouter>,
      )
      const byCard = Object.fromEntries(
        [...container.querySelectorAll('a.anime-card')].map((card) => [
          card.getAttribute('href'),
          card.querySelector('.airing-badge')?.textContent ?? null,
        ]),
      )
      expect(byCard).toEqual({
        '/anime/1': TEXT[lang].finished,
        '/anime/21': TEXT[lang].airing,
        '/anime/5114': TEXT[lang].upcoming,
        '/anime/99': null,
        '/anime/98': null,
      })
      // No reemplaza ni tapa el título: va después de él en el orden del documento.
      const card = container.querySelector('a.anime-card[href="/anime/21"]')
      const title = card.querySelector('.anime-card-title')
      const badge = card.querySelector('.airing-badge')
      expect(title.compareDocumentPosition(badge) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      // El nombre accesible del enlace incluye el estado: no depende solo del color.
      expect(card.textContent).toContain(TEXT[lang].airing)
    })
  }
})
