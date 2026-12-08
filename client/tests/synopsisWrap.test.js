// @vitest-environment node
// QA-27 (C-11, FRONT-23): las sinopsis de AniList pueden traer enlaces largos sin espacios. La regla
// .synopsis debe dejarlos partir y conservar los saltos de línea. En jsdom el CSS importado llega
// vacío, así que se lee el archivo en node.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

const css = readFileSync(new URL('../src/styles/catalog.css', import.meta.url), 'utf8')

describe('.synopsis (C-11)', () => {
  it('overflow-wrap: anywhere y white-space: pre-line en la misma regla', () => {
    const rules = css
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('}')
      .map((chunk) => chunk.split('{'))
      .filter(([sel]) => sel.split(',').some((s) => s.trim() === '.synopsis'))
    expect(rules.length, 'no hay regla .synopsis').toBeGreaterThan(0)
    const body = rules.map(([, b]) => b).join(';')
    expect(body).toMatch(/overflow-wrap:\s*anywhere/)
    expect(body).toMatch(/white-space:\s*pre-line/)
  })
})
