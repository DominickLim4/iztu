import { describe, expect, it } from 'vitest'
import { fileTarget, textLinks, webAddress } from './targets'

// Where a board's link and file objects lead. The file is untrusted (another device, Obsidian):
// a link opens only a web address, and a file only a file of the vault, never the app's own
// folder nor anything outside the vault.

describe('a link object', () => {
  it('opens http and https addresses only', () => {
    expect(webAddress('https://example.com/grafos')).toBe('https://example.com/grafos')
    expect(webAddress('  http://example.com  ')).toBe('http://example.com/')
    for (const refused of [
      'javascript:alert(1)',
      'JavaScript:alert(1)',
      'data:text/html,<p>x</p>',
      'file:///etc/passwd',
      'ftp://example.com',
      'notes/Grafos.md',
      '//example.com',
      '',
      'https://',
    ]) {
      expect(webAddress(refused), refused).toBeNull()
    }
  })
})

describe('a file object', () => {
  it('opens a file of the vault, its path normalized', () => {
    expect(fileTarget('notes/Grafos.md')).toBe('notes/Grafos.md')
    expect(fileTarget('/notes/Grafos.md')).toBe('notes/Grafos.md')
    // Composed and decomposed accents name the same file.
    expect(fileTarget('notes/Revisa\u0303o.md')).toBe('notes/Revisão.md')
  })

  it('opens nothing outside the vault, in the app’s folder or hidden', () => {
    for (const refused of [
      '../fora.md',
      'notes/../../fora.md',
      'notes/./Grafos.md',
      '.studydom/index.json',
      'notes/.studydom/x.md',
      '.obsidian/workspace.json',
      'C:\\Windows\\win.ini',
      'notes\\Grafos.md',
      '',
      '/',
    ]) {
      expect(fileTarget(refused), refused).toBeNull()
    }
  })
})

describe('the links of a text object', () => {
  it('finds notes by [[name]] and web addresses, each once, in order', () => {
    expect(
      textLinks(
        'Ver [[Grafos]] e [[Filas#Prioridade|a fila]]; fonte: [o livro](https://example.com/livro), ' +
          'também https://example.com/extra. De novo [[Grafos]] e ![[figura.png]].',
      ),
    ).toEqual([
      { kind: 'note', target: 'Grafos', label: 'Grafos' },
      { kind: 'note', target: 'Filas', label: 'a fila' },
      { kind: 'web', href: 'https://example.com/livro', label: 'o livro' },
      { kind: 'web', href: 'https://example.com/extra', label: 'https://example.com/extra' },
    ])
  })

  it('leaves out what does not open: other schemes and empty names', () => {
    expect(textLinks('[x](javascript:alert(1)) [[ ]] [y](notes/a.md) ftp://example.com')).toEqual(
      [],
    )
  })
})
