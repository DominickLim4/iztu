import { describe, expect, it } from 'vitest'
import type { GuideFile } from '@/vault/sources'
import { parseSourceGuide } from '@/vault/sources-format'
import { findLinks, passesFilters, sealOf } from './model'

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

describe('sealOf', () => {
  it('is the first letter of the site, the same hue for the same site', () => {
    expect(sealOf('https://www.educative.io/a').letter).toBe('E')
    expect(sealOf('https://www.educative.io/a').hue).toBe(sealOf('https://educative.io/b').hue)
    expect(sealOf('https://15445.courses.cs.cmu.edu/').letter).toBe('1')
  })
})
