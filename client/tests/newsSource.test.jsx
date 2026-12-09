// La página de noticias muestra la fuente real del feed (MyAnimeList o Anime News Network);
// mientras carga o si falla, un texto neutro (news.kicker). Las tarjetas siguen mostrando item.source.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import NewsPage from '../src/pages/NewsPage.jsx'
import { LanguageProvider } from '../src/context/LanguageContext.jsx'
import { LANGUAGE_STORAGE_KEY } from '../src/i18n/language.js'
import es from '../src/i18n/es.js'
import en from '../src/i18n/en.js'
import { response, stubFetch } from './helpers.js'

const item = (source, kind) => ({
  id: `${source}-1`,
  title: 'Una noticia',
  url: 'https://example.com/n',
  excerpt: 'Resumen',
  date: '2026-12-08T10:00:00Z',
  category: null,
  kind,
  source,
})
const feed = (items) => ({ items, pagination: { page: 1, lastPage: 1, hasNextPage: false } })

function setup(handler, lang = 'es') {
  localStorage.setItem(LANGUAGE_STORAGE_KEY, lang)
  stubFetch(handler)
  return render(
    <LanguageProvider>
      <MemoryRouter>
        <NewsPage />
      </MemoryRouter>
    </LanguageProvider>,
  )
}
const kicker = () => document.querySelector('.news-hero-kicker')

beforeEach(() => localStorage.clear())
afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('kicker de la página de noticias', () => {
  it('con noticias de MyAnimeList muestra «MyAnimeList»', async () => {
    setup(() => response(feed([item('MyAnimeList', 'news')])))
    await screen.findByText('Una noticia')
    expect(kicker().textContent).toBe('MyAnimeList')
  })

  it('con noticias de ANN muestra «Anime News Network»', async () => {
    setup(() => response(feed([item('Anime News Network', 'review')])))
    await screen.findByText('Una noticia')
    expect(kicker().textContent).toBe('Anime News Network')
  })

  it('usa la fuente del primer item', async () => {
    setup(() => response(feed([item('MyAnimeList', 'news'), item('Anime News Network', 'news')])))
    await screen.findAllByText('Una noticia')
    expect(kicker().textContent).toBe('MyAnimeList')
  })

  it.each([
    ['es', es['news.kicker']],
    ['en', en['news.kicker']],
  ])('mientras carga muestra el texto neutro (%s)', (lang, text) => {
    setup(() => new Promise(() => {}), lang)
    expect(kicker().textContent).toBe(text)
  })

  it('si falla, muestra el texto neutro y no una fuente fija', async () => {
    setup(() => response({ error: 'caído' }, { status: 502 }))
    await screen.findByRole('alert')
    expect(kicker().textContent).toBe(es['news.kicker'])
    expect(document.body.textContent).not.toMatch(/Anime News Network/)
  })

  it('sin noticias, también el texto neutro', async () => {
    setup(() => response(feed([])))
    await screen.findByText(es['news.empty'])
    expect(kicker().textContent).toBe(es['news.kicker'])
  })

  it('las tarjetas siguen mostrando la fuente de cada item', async () => {
    setup(() => response(feed([item('MyAnimeList', 'news')])))
    await screen.findByText('Una noticia')
    expect(document.querySelector('.news-card-footer, .news-card')?.textContent).toContain('MyAnimeList')
  })
})
