import { describe, expect, it } from 'vitest'
import {
  addLink,
  guideLinks,
  guideText,
  isSourcesText,
  linkInputProblems,
  linkLine,
  moveLink,
  normalizeMarker,
  parseSourceGuide,
  readLinkLine,
  removeLink,
  SourceEditError,
  updateGuideMeta,
  updateLink,
  type GuideInput,
  type LinkRef,
} from './sources-format'

const GUIDE = `---
type: sources
id: 01J0000000000000000000000A
title: Treino de algoritmos
icon: dumbbell
tags: [algoritmos, entrevistas]
order: 10
---
Onde praticar problemas de entrevista.
Com uma segunda linha.

> [!tip] Por onde começar
> Comece pelo NeetCode 150.
>
> Depois, LeetCode.

Um parágrafo solto que o app não lê.

## Para praticar
- [LeetCode](https://leetcode.com/) — Problemas com juiz online. [en] [prática]
- [Beecrowd](https://judge.beecrowd.com/) - Juiz brasileiro [pt]
- [Ruim](javascript:alert(1)) — não conta
* nota solta

\`\`\`
- [Dentro do bloco](https://example.com/) — não conta
\`\`\`

## Vídeos
- [NeetCode](https://neetcode.io/)
`

function ref(text: string, name: string): LinkRef {
  const guide = parseSourceGuide(text, 'x')
  const link = guide === null ? undefined : guideLinks(guide).find((each) => each.name === name)
  if (link === undefined) throw new Error(`no link ${name}`)
  return { line: link.line, url: link.url, name: link.name }
}

describe('parseSourceGuide', () => {
  it('reads the frontmatter, the about paragraph, the start block, sections and links', () => {
    const guide = parseSourceGuide(GUIDE, 'Arquivo')
    expect(guide).not.toBeNull()
    expect(guide?.id).toBe('01J0000000000000000000000A')
    expect(guide?.title).toBe('Treino de algoritmos')
    expect(guide?.icon).toBe('dumbbell')
    expect(guide?.tags).toEqual(['algoritmos', 'entrevistas'])
    expect(guide?.order).toBe(10)
    expect(guide?.about).toBe('Onde praticar problemas de entrevista. Com uma segunda linha.')
    expect(guide?.start).toEqual({
      title: 'Por onde começar',
      text: 'Comece pelo NeetCode 150.\nDepois, LeetCode.',
    })
    expect(guide?.sections.map((section) => section.title)).toEqual(['Para praticar', 'Vídeos'])
    expect(guide?.sections[0]?.links).toEqual([
      {
        name: 'LeetCode',
        url: 'https://leetcode.com/',
        about: 'Problemas com juiz online.',
        markers: ['en', 'prática'],
        line: 19,
      },
      {
        name: 'Beecrowd',
        url: 'https://judge.beecrowd.com/',
        about: 'Juiz brasileiro',
        markers: ['pt'],
        line: 20,
      },
    ])
    expect(guide?.sections[1]?.links.map((link) => link.name)).toEqual(['NeetCode'])
    expect(guide?.problems).toEqual([{ line: 21, message: 'not an http or https link' }])
  })

  it('is null for a note that is not a guide, and uses the fallback title', () => {
    expect(parseSourceGuide('# Só uma nota\n', 'x')).toBeNull()
    expect(parseSourceGuide('---\ntype: lesson\n---\n', 'x')).toBeNull()
    expect(parseSourceGuide('---\ntype: [quebrado\n---\n', 'x')).toBeNull()
    expect(parseSourceGuide('---\ntype: sources\n---\n', 'Python')?.title).toBe('Python')
    expect(isSourcesText(GUIDE)).toBe(true)
    expect(isSourcesText('oi')).toBe(false)
  })

  it('keeps links before any heading in a section without a title, first', () => {
    const guide = parseSourceGuide(
      '---\ntype: sources\n---\n- [A](https://a.example/)\n\n## B\n- [B](https://b.example/)\n',
      'x',
    )
    expect(guide?.sections.map((section) => [section.title, section.links.length])).toEqual([
      [null, 1],
      ['B', 1],
    ])
  })

  it('ignores an unknown icon and keeps unknown markers as written', () => {
    const guide = parseSourceGuide(
      '---\ntype: sources\nicon: rocket-ship\n---\n- [A](https://a.example/) [Vídeo] [video] [Parte paga]\n',
      'x',
    )
    expect(guide?.icon).toBeUndefined()
    expect(guide?.sections[0]?.links[0]?.markers).toEqual(['vídeo', 'parte paga'])
  })

  it('reads an optional group as written, and has none when it is absent or not a word', () => {
    const read = (head: string) => parseSourceGuide(`---\ntype: sources\n${head}---\n`, 'x')
    expect(read('group: frontend\n')?.group).toBe('frontend')
    expect(read('group: "  Infra e DevOps "\n')?.group).toBe('Infra e DevOps')
    expect(read('group: Cozinha\n')?.group).toBe('Cozinha')
    expect(read('')?.group).toBeUndefined()
    expect(read('group: [a, b]\n')?.group).toBeUndefined()
    expect(read('group: 3\n')?.group).toBeUndefined()
    expect(read(`group: ${'x'.repeat(61)}\n`)?.group).toBeUndefined()
    expect(read(`group: ""\n`)?.group).toBeUndefined()
  })

  it('reads CRLF line breaks', () => {
    const guide = parseSourceGuide(GUIDE.replace(/\n/gu, '\r\n'), 'x')
    if (guide === null) throw new Error('not a guide')
    expect(guideLinks(guide).map((link) => link.line)).toEqual([19, 20, 29])
  })
})

describe('one link line', () => {
  it('reads back what it writes, whatever the name and description hold', () => {
    const cases = [
      {
        name: 'A [b] c',
        url: 'https://a.example/x?y=1#z',
        about: 'termina em [pago]',
        markers: [],
      },
      { name: 'Wiki', url: 'https://en.wikipedia.org/wiki/Foo_(bar)', about: '', markers: ['en'] },
      { name: 'Com espaço', url: 'https://a.example/a b', about: 'x — y', markers: ['pt', 'pago'] },
      { name: 'Barra \\ invertida', url: 'http://a.example/', about: 'a\\b', markers: ['livro'] },
    ]
    for (const link of cases) {
      const read = readLinkLine(linkLine(link))
      expect(read).toMatchObject({ kind: 'link', name: link.name, about: link.about })
      if (read?.kind === 'link') {
        expect(read.markers).toEqual(link.markers)
        expect(new URL(read.url).href).toBe(new URL(link.url).href)
      }
    }
  })

  it('accepts only http and https', () => {
    expect(readLinkLine('- [X](ftp://a.example/)')).toEqual({
      kind: 'bad',
      message: 'not an http or https link',
    })
    expect(readLinkLine('- [X](/relativo)')?.kind).toBe('bad')
    expect(readLinkLine('- [X](data:text/html,oi)')?.kind).toBe('bad')
    expect(readLinkLine('- texto sem link')).toBeNull()
    expect(readLinkLine('- [X](https://a.example/)texto colado')).toBeNull()
    expect(linkInputProblems({ name: '', url: 'javascript:alert(1)', about: '' })).toEqual([
      'name',
      'url',
    ])
    expect(linkInputProblems({ name: 'A', url: ' https://a.example/ ', about: '' })).toEqual([])
  })

  it('normalizes markers', () => {
    expect(normalizeMarker(' Prática ')).toBe('prática')
    expect(normalizeMarker('pratica')).toBe('prática')
    expect(normalizeMarker('PT-BR')).toBe('pt')
    expect(normalizeMarker('')).toBeNull()
    expect(normalizeMarker('a]b')).toBeNull()
  })
})

describe('guideText', () => {
  it('reads back as the guide it was made from', () => {
    const input: GuideInput = {
      title: 'Python: do zero',
      about: 'Para aprender Python.',
      icon: 'code',
      tags: ['python', 'linguagens'],
      order: 30,
      start: { text: 'Primeiro o tutorial.\nDepois os exercícios.' },
      sections: [
        {
          title: null,
          links: [
            { name: 'Docs', url: 'https://docs.python.org/', about: 'Oficial.', markers: [] },
          ],
        },
        {
          title: 'Prática',
          links: [
            {
              name: 'Exercism',
              url: 'https://exercism.org/',
              about: 'Exercícios.',
              markers: ['prática'],
            },
          ],
        },
      ],
    }
    const text = guideText(input, { id: 'ID1' })
    const guide = parseSourceGuide(text, 'x')
    expect(guide).toMatchObject({
      id: 'ID1',
      title: 'Python: do zero',
      about: 'Para aprender Python.',
      icon: 'code',
      tags: ['python', 'linguagens'],
      order: 30,
      start: { title: 'Por onde começar', text: 'Primeiro o tutorial.\nDepois os exercícios.' },
      problems: [],
    })
    expect(
      guide?.sections.map((section) => ({
        title: section.title,
        links: section.links.map((link) => ({
          name: link.name,
          url: link.url,
          about: link.about,
          markers: link.markers,
        })),
      })),
    ).toEqual(input.sections)
    expect(text.endsWith('\n')).toBe(true)
  })

  it('writes the group after the icon, and reads it back', () => {
    const text = guideText({ title: 'React', icon: 'atom', group: 'frontend' }, { id: 'ID3' })
    expect(text).toBe(
      '---\ntype: sources\nid: ID3\ntitle: React\nicon: atom\ngroup: frontend\n---\n',
    )
    expect(parseSourceGuide(text, 'x')?.group).toBe('frontend')
  })

  it('writes a guide with only a title', () => {
    const text = guideText({ title: 'Vazio' }, { id: 'ID2' })
    expect(text).toBe('---\ntype: sources\nid: ID2\ntitle: Vazio\n---\n')
    expect(parseSourceGuide(text, 'x')?.sections).toEqual([])
  })
})

describe('edits', () => {
  const link = {
    name: 'Exercism',
    url: 'https://exercism.org/',
    about: 'Mentoria.',
    markers: ['prática'],
  }

  it('adds at the end of a section, touching nothing else', () => {
    const next = addLink(GUIDE, link, 'Para praticar')
    const lines = next.split('\n')
    expect(lines[21]).toBe(linkLine(link))
    expect(lines.filter((_line, at) => at !== 21).join('\n')).toBe(GUIDE)
  })

  it('adds a new section at the end, and to the untitled section before the first heading', () => {
    const next = addLink(GUIDE, link, 'Cursos')
    expect(next.startsWith(GUIDE)).toBe(true)
    expect(next.slice(GUIDE.length)).toBe(`\n## Cursos\n${linkLine(link)}\n`)
    const untitled = addLink(GUIDE, link, null)
    const guide = parseSourceGuide(untitled, 'x')
    expect(guide?.sections[0]?.title).toBeNull()
    expect(guide?.sections[0]?.links[0]?.name).toBe('Exercism')
    expect(guide?.sections.map((section) => section.links.length)).toEqual([1, 2, 1])
  })

  it('adds to an empty guide, and to a section without links', () => {
    const empty = guideText({ title: 'Vazio' }, { id: 'ID' })
    expect(addLink(empty, link, null)).toBe(`${empty}\n${linkLine(link)}\n`)
    const sectioned = `${empty}\n## Nada ainda\n`
    expect(addLink(sectioned, link, 'Nada ainda')).toBe(
      `${empty}\n## Nada ainda\n${linkLine(link)}\n`,
    )
  })

  it('changes one line, moves to another section, removes and reorders', () => {
    const changed = updateLink(GUIDE, ref(GUIDE, 'Beecrowd'), { ...link, name: 'Beecrowd 2' })
    expect(changed.split('\n')[20]).toBe(linkLine({ ...link, name: 'Beecrowd 2' }))
    expect(changed.split('\n').length).toBe(GUIDE.split('\n').length)

    const moved = updateLink(GUIDE, ref(GUIDE, 'Beecrowd'), link, 'Vídeos')
    const guide = parseSourceGuide(moved, 'x')
    expect(guide?.sections[0]?.links.map((each) => each.name)).toEqual(['LeetCode'])
    expect(guide?.sections[1]?.links.map((each) => each.name)).toEqual(['NeetCode', 'Exercism'])

    const removed = removeLink(GUIDE, ref(GUIDE, 'LeetCode'))
    expect(removed).toBe(GUIDE.replace(/^- \[LeetCode\].*\n/mu, ''))

    const down = moveLink(GUIDE, ref(GUIDE, 'LeetCode'), 1)
    expect(parseSourceGuide(down, 'x')?.sections[0]?.links.map((each) => each.name)).toEqual([
      'Beecrowd',
      'LeetCode',
    ])
    expect(moveLink(GUIDE, ref(GUIDE, 'LeetCode'), -1)).toBe(GUIDE)
  })

  it('finds a link that moved in a newer text, and says when it is gone', () => {
    const old = ref(GUIDE, 'Beecrowd')
    const newer = GUIDE.replace('Onde praticar', 'Linha nova\n\nOnde praticar')
    const removed = removeLink(newer, old)
    expect(removed).not.toContain('Beecrowd')
    expect(() => removeLink(removed, old)).toThrow(SourceEditError)
    expect(() => removeLink('# nota', old)).toThrow(SourceEditError)
  })

  it('changes the title, icon, tags and about paragraph and nothing else', () => {
    const next = updateGuideMeta(GUIDE, {
      title: 'Treino',
      about: 'Novo texto.',
      icon: 'brain',
      tags: ['leetcode'],
    })
    const guide = parseSourceGuide(next, 'x')
    expect(guide).toMatchObject({
      title: 'Treino',
      about: 'Novo texto.',
      icon: 'brain',
      tags: ['leetcode'],
      order: 10,
    })
    expect(next.slice(next.indexOf('> [!tip]'))).toBe(GUIDE.slice(GUIDE.indexOf('> [!tip]')))
    const cleared = updateGuideMeta(GUIDE, { title: 'T', about: '', icon: null, tags: [] })
    const read = parseSourceGuide(cleared, 'x')
    expect(read?.icon).toBeUndefined()
    expect(read?.tags).toEqual([])
    expect(read?.about).toBe('')
    expect(read?.start?.title).toBe('Por onde começar')

    // No group asked: the file keeps its own, whatever it says.
    expect(next).not.toContain('group:')
    const hand = GUIDE.replace('order: 10\n', 'order: 10\ngroup: Cozinha\n')
    const kept = updateGuideMeta(hand, { title: 'T', about: '', icon: null, tags: [] })
    expect(parseSourceGuide(kept, 'x')?.group).toBe('Cozinha')
    // Not even one it cannot read as a word (a list, a number, a long text): the line is not touched.
    for (const odd of [
      'group: [cozinha, casa]\n',
      'group:\n  - cozinha\n  - casa\n',
      'group: 2024\n',
      `group: ${'x'.repeat(80)}\n`,
    ]) {
      const renamed = updateGuideMeta(GUIDE.replace('order: 10\n', `order: 10\n${odd}`), {
        title: 'Outro nome',
        about: '',
        icon: null,
        tags: [],
      })
      expect(renamed).toContain(`order: 10\n${odd}`)
      expect(parseSourceGuide(renamed, 'x')?.title).toBe('Outro nome')
    }
    // A group chosen is written; null takes the key away, the rest of the file as it was.
    const grouped = updateGuideMeta(GUIDE, {
      title: 'Treino de algoritmos',
      about: 'Onde praticar problemas de entrevista. Com uma segunda linha.',
      icon: 'dumbbell',
      tags: ['algoritmos', 'entrevistas'],
      group: 'fundamentos',
    })
    expect(parseSourceGuide(grouped, 'x')?.group).toBe('fundamentos')
    expect(grouped.split('\n').filter((line) => line.startsWith('group:'))).toEqual([
      'group: fundamentos',
    ])
    expect(grouped.slice(grouped.indexOf('> [!tip]'))).toBe(GUIDE.slice(GUIDE.indexOf('> [!tip]')))
    const ungrouped = updateGuideMeta(grouped, {
      title: 'T',
      about: '',
      icon: null,
      tags: [],
      group: null,
    })
    expect(ungrouped).not.toContain('group:')

    const bare = guideText({ title: 'Vazio' }, { id: 'ID' })
    expect(
      parseSourceGuide(
        updateGuideMeta(bare, { title: 'V', about: 'Oi.', icon: null, tags: [] }),
        'x',
      )?.about,
    ).toBe('Oi.')
  })
})
