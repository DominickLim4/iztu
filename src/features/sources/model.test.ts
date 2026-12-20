import { describe, expect, it } from 'vitest'
import type { GuideFile } from '@/vault/sources'
import { parseSourceGuide } from '@/vault/sources-format'
import { filterGuide, findLinks, guideFilters, linkKind, passesFilters } from './model'

function guide(text: string, path = 'fontes/G.md'): GuideFile {
  const parsed = parseSourceGuide(text, 'G')
  if (parsed === null) throw new Error('not a guide')
  return { path, stat: { size: text.length, mtime: 1 }, guide: parsed }
}

const shelf = [
  guide(
    '---\ntype: sources\ntitle: Treino\n---\n## Praticar\n- [LeetCode](https://leetcode.com/) — Problemas de entrevista [en] [prática]\n- [Beecrowd](https://judge.beecrowd.com/) — Juiz brasileiro [pt] [prática]\n',
  ),
  guide(
    '---\ntype: sources\ntitle: Sistemas\n---\n- [Grokking](https://www.educative.io/x) — System design [en] [pago] [curso]\n',
    'fontes/S.md',
  ),
]

describe('findLinks', () => {
  it('finds by every word, ignoring accents and case, in name, description, site and guide', () => {
    const label = (marker: string) => (marker === 'pt' ? 'Português' : marker)
    expect(findLinks(shelf, 'juiz BRASILEIRO', new Set(), label).map((f) => f.link.name)).toEqual([
      'Beecrowd',
    ])
    expect(findLinks(shelf, 'educative', new Set(), label).map((f) => f.link.name)).toEqual([
      'Grokking',
    ])
    expect(findLinks(shelf, 'portugues', new Set(), label).map((f) => f.link.name)).toEqual([
      'Beecrowd',
    ])
    expect(findLinks(shelf, 'treino', new Set(), label)).toHaveLength(2)
    expect(findLinks(shelf, '', new Set(), label)).toHaveLength(3)
  })

  it('filters by marker, and free is whatever is not paid', () => {
    const label = (marker: string) => marker
    expect(findLinks(shelf, '', new Set(['free']), label).map((f) => f.link.name)).toEqual([
      'LeetCode',
      'Beecrowd',
    ])
    expect(findLinks(shelf, '', new Set(['pago']), label).map((f) => f.link.name)).toEqual([
      'Grokking',
    ])
    expect(findLinks(shelf, '', new Set(['prática', 'pt']), label).map((f) => f.link.name)).toEqual(
      ['Beecrowd'],
    )
    const paid = shelf[1]?.guide.sections[0]?.links[0]
    if (paid === undefined) throw new Error('no link')
    expect(passesFilters(paid, new Set(['free']))).toBe(false)
  })
})

const python = guide(
  [
    '---',
    'type: sources',
    'title: Python',
    '---',
    '## Para começar',
    '- [Tutorial](https://docs.python.org/3/tutorial/) — O oficial. [en] [guia]',
    '- [Curso em Vídeo](https://www.cursoemvideo.com/) — Do zero. [pt] [vídeo] [curso]',
    '- [Livro](https://automatetheboringstuff.com/) — Automatize tarefas. [en] [livro]',
    '## Para praticar',
    '- [Exercism](https://exercism.org/tracks/python) — Exercícios com mentoria. [en] [prática]',
    '- [Real Python](https://realpython.com/) — Artigos e cursos. [en] [pago] [curso]',
    '',
  ].join('\n'),
  'fontes/Python.md',
)

describe('linkKind', () => {
  it('is the first kind the link names, as written, and none without one', () => {
    const links = python.guide.sections.flatMap((section) => section.links)
    expect(links.map(linkKind)).toEqual(['guia', 'vídeo', 'livro', 'prática', 'curso'])
    expect(
      linkKind({ name: 'x', url: 'https://x.example/', about: '', markers: ['en'], line: 1 }),
    ).toBe(null)
  })
})

describe('guideFilters', () => {
  it('counts the links of each marker, and leaves out what would not narrow the list', () => {
    expect(guideFilters(python.guide)).toEqual([
      { filter: 'free', count: 4 },
      { filter: 'pago', count: 1 },
      { filter: 'pt', count: 1 },
      { filter: 'en', count: 4 },
      { filter: 'curso', count: 2 },
      { filter: 'vídeo', count: 1 },
      { filter: 'livro', count: 1 },
      { filter: 'prática', count: 1 },
      { filter: 'guia', count: 1 },
    ])
    // Every link free: "Gratuito" would show them all, so it is not offered.
    const free = guide(
      '---\ntype: sources\n---\n- [A](https://a.example/) [en]\n- [B](https://b.example/) [pt]\n',
    )
    expect(guideFilters(free.guide)).toEqual([
      { filter: 'pt', count: 1 },
      { filter: 'en', count: 1 },
    ])
  })
})

describe('filterGuide', () => {
  const label = (marker: string) => (marker === 'pt' ? 'Português' : marker)

  it('keeps every section as it is without a search or a filter', () => {
    const shown = filterGuide(python.guide, '', new Set(), label)
    expect(shown.count).toBe(5)
    expect(shown.sections.map((section) => [section.title, section.links.length])).toEqual([
      ['Para começar', 3],
      ['Para praticar', 2],
    ])
  })

  it('adds filters together, and a section with nothing left goes away', () => {
    const paidCourse = filterGuide(python.guide, '', new Set(['curso', 'pago'] as const), label)
    expect(paidCourse.count).toBe(1)
    expect(
      paidCourse.sections.map((section) => [section.title, section.links.map((l) => l.name)]),
    ).toEqual([['Para praticar', ['Real Python']]])
    const freeCourse = filterGuide(python.guide, '', new Set(['curso', 'free'] as const), label)
    expect(freeCourse.sections.flatMap((section) => section.links.map((l) => l.name))).toEqual([
      'Curso em Vídeo',
    ])
    expect(
      filterGuide(python.guide, '', new Set(['livro', 'pt'] as const), label).sections,
    ).toEqual([])
  })

  it('searches the name, what it is for, the site and the markers, without accents', () => {
    const names = (query: string) =>
      filterGuide(python.guide, query, new Set(), label).sections.flatMap((section) =>
        section.links.map((l) => l.name),
      )
    expect(names('MENTORIA')).toEqual(['Exercism'])
    expect(names('realpython')).toEqual(['Real Python'])
    expect(names('portugues')).toEqual(['Curso em Vídeo'])
    expect(names('praticar')).toEqual(['Exercism', 'Real Python'])
    expect(names('nada disso')).toEqual([])
  })
})
