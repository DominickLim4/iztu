import { describe, expect, it } from 'vitest'
import { folderOf, noteExcerpt } from './card-text'

describe('the start of a note, for its card', () => {
  it('reads the words, without the frontmatter, the title heading or the marks', () => {
    const text = [
      '---',
      'tags: [grafos]',
      '---',
      '# Árvore',
      '',
      'Uma **árvore** liga [[Busca|buscas]] e [[notas/Fila]]; veja [o guia](https://exemplo.org).',
      '',
      '- [ ] revisar `dfs`',
      '> citação ==marcada==',
      '![figura](a.png) ![[desenho.excalidraw]]',
      '```js',
      'const codigo = 1',
      '```',
      '<span>fim</span>',
    ].join('\n')
    expect(noteExcerpt(text, 'Árvore')).toBe(
      'Uma árvore liga buscas e Fila; veja o guia. revisar dfs citação marcada fim',
    )
  })

  it('keeps a heading that is not the title, and cuts a long text at a word, with an ellipsis', () => {
    expect(noteExcerpt('## Ideia\nTexto.', 'Outra')).toBe('Ideia Texto.')
    const long = `${'palavra '.repeat(60)}fim`
    const cut = noteExcerpt(long, 'x', 50)
    expect(cut.length).toBeLessThanOrEqual(51)
    expect(cut.endsWith('…')).toBe(true)
    expect(cut).not.toMatch(/\s…$/u)
    expect(noteExcerpt('', 'x')).toBe('')
    expect(noteExcerpt('---\na: 1\n---\n', 'x')).toBe('')
  })
})

describe('the excerpt of a hostile note', () => {
  /** The fastest of a few runs (ms): the first may pay for compiling. */
  function fastest(run: () => void): number {
    let best = Infinity
    for (let i = 0; i < 5; i++) {
      const started = performance.now()
      run()
      best = Math.min(best, performance.now() - started)
    }
    return best
  }

  it('reads one line of 64 KB of marks that never close quickly', () => {
    const marks = 'a ==b '.repeat(Math.ceil(65_536 / 6))
    const stars = '*a '.repeat(22_000)
    const links = '![x '.repeat(16_000)
    const brackets = '[['.repeat(32_000)
    for (const line of [marks, stars, links, brackets]) {
      expect(fastest(() => noteExcerpt(line, 'x'))).toBeLessThan(20)
      expect(noteExcerpt(line, 'x').length).toBeLessThanOrEqual(221)
    }
  })

  it('stops reading once it has its words, however long the note', () => {
    const long = Array.from({ length: 20_000 }, (_, i) => `Linha ${String(i)} da nota.`).join('\n')
    expect(fastest(() => noteExcerpt(long, 'x'))).toBeLessThan(20)
    expect(noteExcerpt(long, 'x')).toMatch(/^Linha 0 da nota\. Linha 1 da nota\./u)
  })
})

describe('the folder of a note', () => {
  it('is its path without the file, or the vault’s root', () => {
    expect(folderOf('notes/estruturas/Arvore.md')).toBe('notes/estruturas')
    expect(folderOf('Solta.md')).toBe('')
  })
})
