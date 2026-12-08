// QA-35: «Dónde verlo» en la ficha (contrato C-17; FRONT-29). Píldoras como enlaces con target y rel,
// nombre accesible «Ver en X (se abre en otra pestaña)», punto con color (gris si falta o no es válido),
// estado vacío sin la nota, campo ausente tratado como vacío, y descarte de http:. Idioma fijado en es.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import WhereToWatch from '../src/components/WhereToWatch.jsx'
import App from '../src/App.jsx'
import { AuthProvider } from '../src/context/AuthContext.jsx'
import { LanguageProvider } from '../src/context/LanguageContext.jsx'
import { LANGUAGE_STORAGE_KEY } from '../src/i18n/language.js'
import es from '../src/i18n/es.js'
import en from '../src/i18n/en.js'
import { response, stubFetch } from './helpers.js'

const CR = { site: 'Crunchyroll', url: 'https://www.crunchyroll.com/series/x', color: '#F47521' }
const NF = { site: 'Netflix', url: 'https://www.netflix.com/title/80001', color: '#E50914' }

function renderWhere(streaming, lang = 'es') {
  localStorage.setItem(LANGUAGE_STORAGE_KEY, lang)
  const dict = lang === 'es' ? es : en
  const utils = render(
    <LanguageProvider>
      <WhereToWatch streaming={streaming} />
    </LanguageProvider>,
  )
  return { ...utils, dict }
}

const pills = () => screen.queryAllByRole('link')
const pillByName = (name) => screen.getByRole('link', { name })

beforeEach(() => {
  localStorage.clear()
})
afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('WhereToWatch: píldoras de plataforma', () => {
  it('título «Dónde verlo» y texto «Lo puedes ver en:» antes de las píldoras', () => {
    renderWhere([CR, NF])
    expect(screen.getByRole('heading', { name: es['detail.whereToWatch'] })).toBeTruthy()
    expect(screen.getByText(es['detail.watchOn'])).toBeTruthy()
  })

  it('cada plataforma es un enlace con href https, target=_blank y rel="noopener noreferrer"', () => {
    renderWhere([CR, NF])
    expect(pills()).toHaveLength(2)
    const cr = pillByName(es['detail.watchOnSite'].replace('{site}', 'Crunchyroll'))
    expect(cr.getAttribute('href')).toBe(CR.url)
    expect(cr.getAttribute('target')).toBe('_blank')
    expect(cr.getAttribute('rel')).toBe('noopener noreferrer')
    expect(cr.getAttribute('href').startsWith('https://')).toBe(true)
  })

  it('el nombre accesible es «Ver en X (se abre en otra pestaña)»', () => {
    renderWhere([NF])
    expect(pillByName('Ver en Netflix (se abre en otra pestaña)').getAttribute('href')).toBe(NF.url)
  })

  it('en inglés: «Watch on X (opens in a new tab)» y «You can watch it on:»', () => {
    renderWhere([CR], 'en')
    expect(screen.getByText(en['detail.watchOn'])).toBeTruthy()
    expect(pillByName('Watch on Crunchyroll (opens in a new tab)')).toBeTruthy()
  })

  it('muestra el nombre del sitio y el ↗ escondido para lectores de pantalla', () => {
    renderWhere([CR])
    const pill = pillByName(es['detail.watchOnSite'].replace('{site}', 'Crunchyroll'))
    expect(within(pill).getByText('Crunchyroll')).toBeTruthy()
    const arrow = pill.querySelector('.stream-arrow')
    expect(arrow.getAttribute('aria-hidden')).toBe('true')
    expect(arrow.textContent).toBe('↗')
  })

  it('la nota «La disponibilidad puede variar según tu país.» aparece debajo cuando hay plataformas', () => {
    renderWhere([CR])
    expect(screen.getByText(es['detail.availabilityNote'])).toBeTruthy()
  })
})

describe('WhereToWatch: el punto de color', () => {
  it('con un color hex válido, el punto lleva ese color y está escondido para lectores', () => {
    const { container } = renderWhere([CR, NF])
    const dots = container.querySelectorAll('.stream-dot')
    expect(dots[0].style.backgroundColor).toBe('rgb(244, 117, 33)')
    expect(dots[1].style.backgroundColor).toBe('rgb(229, 9, 20)')
    expect(dots[0].getAttribute('aria-hidden')).toBe('true')
  })

  it('color null: el punto no pone estilo (queda el gris por defecto)', () => {
    const { container } = renderWhere([{ site: 'Sitio Desconocido', url: 'https://desconocido.example/', color: null }])
    expect(container.querySelector('.stream-dot').getAttribute('style')).toBeNull()
  })

  it.each([
    ['red'],
    ['#FFF'],
    ['#GGGGGG'],
    ['F47521'],
    ['javascript:alert(1)'],
  ])('color inválido %j: el punto no usa el valor y queda gris', (color) => {
    const { container } = renderWhere([{ site: 'Sitio Desconocido', url: 'https://desconocido.example/', color }])
    const dot = container.querySelector('.stream-dot')
    expect(dot.getAttribute('style')).toBeNull()
    expect(dot.style.backgroundColor).toBe('')
  })

  it('el color nunca va al texto del enlace, solo al punto', () => {
    renderWhere([CR])
    expect(pillByName(es['detail.watchOnSite'].replace('{site}', 'Crunchyroll')).style.color).toBe('')
  })
})

describe('WhereToWatch: sin plataformas', () => {
  it('lista vacía: «No conocemos plataformas…» y sin la nota ni enlaces', () => {
    renderWhere([])
    expect(screen.getByText(es['detail.noStreaming'])).toBeTruthy()
    expect(screen.queryByText(es['detail.availabilityNote'])).toBeNull()
    expect(pills()).toHaveLength(0)
  })

  it('campo ausente (undefined) se trata como vacío', () => {
    renderWhere(undefined)
    expect(screen.getByText(es['detail.noStreaming'])).toBeTruthy()
    expect(screen.queryByText(es['detail.availabilityNote'])).toBeNull()
  })

  it('null también se trata como vacío', () => {
    renderWhere(null)
    expect(screen.getByText(es['detail.noStreaming'])).toBeTruthy()
  })

  it('en inglés el estado vacío dice «We don\'t know where to stream this one yet.»', () => {
    renderWhere([], 'en')
    expect(screen.getByText(en['detail.noStreaming'])).toBeTruthy()
  })
})

describe('WhereToWatch: el front descarta lo que no es https', () => {
  it('un enlace http: no se pinta; los https sí', () => {
    renderWhere([{ site: 'Viejo', url: 'http://old.example/', color: null }, CR])
    expect(pills()).toHaveLength(1)
    expect(screen.queryByRole('link', { name: /Viejo/ })).toBeNull()
  })

  it('si solo llega http:, es como estar vacío', () => {
    renderWhere([{ site: 'Viejo', url: 'http://old.example/', color: null }])
    expect(screen.getByText(es['detail.noStreaming'])).toBeTruthy()
    expect(pills()).toHaveLength(0)
  })

  it('un elemento sin site o sin url se descarta sin romper', () => {
    renderWhere([null, { url: 'https://x.example/' }, { site: 'Sin url' }, CR])
    expect(pills()).toHaveLength(1)
  })
})

describe('ficha: «Dónde verlo» con la ruta real (visitante)', () => {
  it('/anime/1 muestra el bloque con Crunchyroll y Netflix sin pedir nada a /api/me/', async () => {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'es')
    const ANIME = {
      malId: 1,
      title: 'Cowboy Bebop',
      titleEnglish: 'Cowboy Bebop',
      imageUrl: null,
      type: 'TV',
      episodes: 26,
      score: 8.75,
      scoredBy: 1000,
      rank: 46,
      year: 1998,
      season: 'spring',
      durationMinutes: 24,
      airing: false,
      airingStatus: 'finished',
      status: 'Finished Airing',
      synopsis: 'Cazarrecompensas.',
      genres: ['Action'],
      trailerYoutubeId: null,
      streaming: [CR, NF],
    }
    window.history.replaceState(null, '', '/anime/1')
    const fetchMock = stubFetch((url) => {
      const path = url.replace(/^\/api/, '')
      if (path === '/auth/me') return response({ error: 'Necesitas iniciar sesión' }, { status: 401 })
      if (path === '/anime/1') return response({ anime: ANIME })
      if (path === '/anime/1/news') return response({ items: [] })
      return response({ items: [], pagination: { page: 1, lastPage: 1, hasNextPage: false } })
    })
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    )
    render(
      <LanguageProvider>
        <MemoryRouter initialEntries={['/anime/1']}>
          <AuthProvider>
            <App />
          </AuthProvider>
        </MemoryRouter>
      </LanguageProvider>,
    )
    expect(await screen.findByRole('heading', { name: es['detail.whereToWatch'] })).toBeTruthy()
    const cr = await screen.findByRole('link', { name: es['detail.watchOnSite'].replace('{site}', 'Crunchyroll') })
    expect(cr.getAttribute('href')).toBe(CR.url)
    expect(cr.getAttribute('target')).toBe('_blank')
    expect(fetchMock.mock.calls.map(([u]) => u).filter((u) => u.startsWith('/api/me/'))).toEqual([])
  })
})

describe('WhereToWatch: colores de marca propios', () => {
  it('Amazon Prime Video usa el azul de Prime Video aunque AniList mande el naranja de Amazon', () => {
    const { container } = renderWhere([{ site: 'Amazon Prime Video', url: 'https://www.primevideo.com/detail/x', color: '#FF9900' }])
    const dot = container.querySelector('.stream-dot')
    expect(dot.style.backgroundColor).toBe('rgb(0, 168, 225)')
  })

  it('los colores de marca no dependen de mayúsculas y pisan el de AniList', () => {
    const { container } = renderWhere([{ site: 'HBO MAX', url: 'https://www.max.com/x', color: '#000000' }])
    expect(container.querySelector('.stream-dot').style.backgroundColor).toBe('rgb(153, 30, 235)')
  })

  it('un sitio sin color de marca sigue con el color de AniList', () => {
    const { container } = renderWhere([{ site: 'iQ', url: 'https://www.iq.com/x', color: '#00CC36' }])
    expect(container.querySelector('.stream-dot').style.backgroundColor).toBe('rgb(0, 204, 54)')
  })
})
