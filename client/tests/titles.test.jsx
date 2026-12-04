// QA-19: «inglés principal» (contrato C-4, FRONT-12). El inglés es el título; el japonés (romaji)
// va debajo en gris, solo si hay inglés y es distinto.
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { compareByTitle, displayTitle, originalTitle } from '../src/lib/titles.js'
import OriginalTitle from '../src/components/OriginalTitle.jsx'
import AnimeGrid from '../src/components/AnimeGrid.jsx'

const FMA = { malId: 5114, title: 'Fullmetal Alchemist: Brotherhood', titleEnglish: 'The Alchemist of Steel: Brotherhood' }
const BEBOP = { malId: 1, title: 'Cowboy Bebop', titleEnglish: 'Cowboy Bebop' }
const GINTAMA = { malId: 918, title: 'Gintama', titleEnglish: null }

describe('displayTitle (C-4)', () => {
  it.each([
    ['con inglés distinto → el inglés', FMA, 'The Alchemist of Steel: Brotherhood'],
    ['con inglés igual → ese mismo', BEBOP, 'Cowboy Bebop'],
    ['sin inglés (null) → el original', GINTAMA, 'Gintama'],
    ["con inglés '' → el original", { title: 'Gintama', titleEnglish: '' }, 'Gintama'],
    ['sin la clave titleEnglish → el original', { title: 'Gintama' }, 'Gintama'],
  ])('%s', (_, anime, expected) => {
    expect(displayTitle(anime)).toBe(expected)
  })
})

describe('originalTitle: el subtítulo, solo con inglés distinto', () => {
  it.each([
    ['inglés distinto → el japonés', FMA, 'Fullmetal Alchemist: Brotherhood'],
    ['inglés igual → nada', BEBOP, null],
    ['sin inglés → nada', GINTAMA, null],
    ["inglés '' → nada", { title: 'Gintama', titleEnglish: '' }, null],
  ])('%s', (_, anime, expected) => {
    expect(originalTitle(anime)).toBe(expected)
  })
})

describe('compareByTitle: ordena por el nombre que se ve', () => {
  it('usa el inglés cuando lo hay, y el original si no', () => {
    const items = [
      { malId: 1, title: 'Zeta', titleEnglish: 'Alpha' },
      { malId: 2, title: 'Beta', titleEnglish: 'Zulu' },
      { malId: 3, title: 'Mango', titleEnglish: null },
    ]
    expect(items.toSorted(compareByTitle).map((x) => x.malId)).toEqual([1, 3, 2])
  })
})

describe('OriginalTitle', () => {
  it('con inglés distinto pinta el japonés en span.original-title, con title= para verlo entero', () => {
    const { container } = render(<OriginalTitle anime={FMA} />)
    const span = container.querySelector('span.original-title')
    expect(span).not.toBeNull()
    expect(span.textContent).toBe('Fullmetal Alchemist: Brotherhood')
    expect(span.getAttribute('title')).toBe('Fullmetal Alchemist: Brotherhood')
  })

  it.each([
    ['inglés igual', BEBOP],
    ['sin inglés', GINTAMA],
  ])('%s → no pinta nada', (_, anime) => {
    const { container } = render(<OriginalTitle anime={anime} />)
    expect(container.innerHTML).toBe('')
  })
})

describe('AnimeGrid: tarjetas con inglés principal y japonés debajo', () => {
  it('el principal es el inglés; el subtítulo sale solo en la tarjeta con inglés distinto', () => {
    const { container } = render(
      <MemoryRouter>
        <AnimeGrid items={[FMA, BEBOP, GINTAMA]} />
      </MemoryRouter>,
    )
    const titles = [...container.querySelectorAll('.anime-card-title')].map((p) => p.textContent)
    expect(titles).toEqual(['The Alchemist of Steel: Brotherhood', 'Cowboy Bebop', 'Gintama'])

    const subtitles = container.querySelectorAll('.original-title')
    expect([...subtitles].map((s) => s.textContent)).toEqual(['Fullmetal Alchemist: Brotherhood'])
    // El subtítulo va justo después del título principal, dentro de la misma tarjeta.
    expect(subtitles[0].previousElementSibling.textContent).toBe('The Alchemist of Steel: Brotherhood')
    expect(screen.getAllByRole('link')[0].getAttribute('href')).toBe('/anime/5114')
  })
})
