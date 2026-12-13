import { afterEach, describe, expect, it } from 'vitest'
import { createMemoryVaultFS } from '@/platform/memory/memory'
import type { VaultFS } from '@/platform/types'
import { readOnly } from '@/vault/testing/index-helpers'
import { createIndex, whenIdle, type IndexOptions } from './core'
import { createMemoryIndexCache } from './memory-cache'
import type { VaultIndexHandle } from './types'
import type { DomainContribution } from '@/vault/contrib'
import { DOMAIN_CONTRIBUTIONS } from '@/vault/contrib/list'

// The catalog: what the palette finds besides notes (problems, courses, their lessons, packs of
// cards, roadmaps, readings), each with its title and where it opens, read from the index's picture only.

const VAULT_ID = '01JE5Z1AXRQ2N4V6B8D0F2H4K6'
const fast: IndexOptions = {
  settleMs: 0,
  maxSettleMs: 0,
  saveDelayMs: 0,
  retryDelayMs: 5,
  progressIntervalMs: 0,
}

const open: VaultIndexHandle[] = []
afterEach(() => {
  for (const index of open.splice(0)) index.dispose()
})

async function start(fs: VaultFS, options: IndexOptions = {}) {
  const index = createIndex(fs, VAULT_ID, createMemoryIndexCache(), { ...fast, ...options })
  open.push(index)
  await whenIdle(index)
  return index
}

async function sample(): Promise<VaultFS> {
  const fs = createMemoryVaultFS()
  const files: Record<string, string> = {
    'problems/two-sum/problem.md': '---\ntype: problem\nid: P1\ntitle: Soma de dois\n---\nTexto.\n',
    // No title: the folder's name.
    'problems/sem-titulo/problem.md': '---\ntype: problem\nid: P2\n---\nTexto.\n',
    'courses/grafos/course.md': [
      '---',
      'type: course',
      'id: C1',
      'title: Grafos',
      '---',
      '- [[01-intro|Introdução]]',
      '## Percursos',
      '- [[02-largura]]',
      '- [[03-pendente|Ainda não escrita]]',
      '',
    ].join('\n'),
    'courses/grafos/01-intro.md': '---\ntype: lesson\nid: L1\ncourse: C1\n---\nTexto.\n',
    'courses/grafos/02-largura.md':
      '---\ntype: lesson\nid: L2\ncourse: C1\ntitle: Busca em largura\n---\nTexto.\n',
    'flashcards/Programação/Python/deck.md':
      '---\ntype: deck\nid: 01JE5Z1AXRQ2N4V6B8D0F2H4K7\ntitle: Python básico\n---\n',
    'flashcards/Solto/deck.md': '---\ntype: deck\nid: 01JE5Z1AXRQ2N4V6B8D0F2H4K8\n---\n',
    'tracks/backend.md': '---\ntype: track\nid: T1\ntitle: Backend\ncategory: Web\n---\n## Base\n',
    'tracks/sem-titulo.md': '---\ntype: track\nid: T2\n---\n## Base\n',
    'notes/comum.md': '# Uma nota comum\n',
    // A reading is known by its frontmatter, wherever it is; no title: the file's name.
    'notes/artigo.md': '---\ntype: reading\nstatus: lendo\n---\nAnotações.\n',
    'reading/redes.md': '---\ntype: reading\ntitle: Redes de computadores\n---\n',
  }
  for (const [path, text] of Object.entries(files)) await fs.write(path, text)
  return fs
}

describe('catalog', () => {
  it('lists problems, courses, written lessons, packs, roadmaps and readings, with their titles', async () => {
    const index = await start(await sample())
    expect(await index.catalog()).toEqual([
      { kind: 'course', path: 'courses/grafos/course.md', dir: 'courses/grafos', title: 'Grafos' },
      {
        kind: 'lesson',
        path: 'courses/grafos/01-intro.md',
        dir: 'courses/grafos',
        target: '01-intro',
        title: 'Introdução',
        context: 'Grafos',
      },
      {
        kind: 'lesson',
        path: 'courses/grafos/02-largura.md',
        dir: 'courses/grafos',
        target: '02-largura',
        title: 'Busca em largura',
        context: 'Grafos › Percursos',
      },
      {
        kind: 'deck',
        path: 'flashcards/Programação/Python/deck.md',
        dir: 'flashcards/Programação/Python',
        title: 'Python básico',
        context: 'Programação',
      },
      { kind: 'deck', path: 'flashcards/Solto/deck.md', dir: 'flashcards/Solto', title: 'Solto' },
      { kind: 'reading', path: 'notes/artigo.md', title: 'artigo' },
      {
        kind: 'problem',
        path: 'problems/sem-titulo/problem.md',
        dir: 'problems/sem-titulo',
        title: 'sem-titulo',
      },
      {
        kind: 'problem',
        path: 'problems/two-sum/problem.md',
        dir: 'problems/two-sum',
        title: 'Soma de dois',
      },
      { kind: 'reading', path: 'reading/redes.md', title: 'Redes de computadores' },
      { kind: 'roadmap', path: 'tracks/backend.md', title: 'Backend', context: 'Web' },
      { kind: 'roadmap', path: 'tracks/sem-titulo.md', title: 'sem-titulo' },
    ])
  })

  it('follows the vault: a removed problem and a renamed course leave it', async () => {
    const fs = await sample()
    const index = await start(fs)
    await fs.remove('problems/two-sum/problem.md')
    await fs.write(
      'courses/grafos/course.md',
      '---\ntype: course\nid: C1\ntitle: Grafos e árvores\n---\n- [[01-intro|Introdução]]\n',
    )
    await whenIdle(index)
    const catalog = await index.catalog()
    expect(catalog.some((entry) => entry.path === 'problems/two-sum/problem.md')).toBe(false)
    expect(catalog.filter((entry) => entry.kind === 'course').map((entry) => entry.title)).toEqual([
      'Grafos e árvores',
    ])
    expect(catalog.filter((entry) => entry.kind === 'lesson').map((entry) => entry.path)).toEqual([
      'courses/grafos/01-intro.md',
    ])
  })

  it('lists each file once, as what its place makes it, and a course’s lessons right after it', async () => {
    const fs = createMemoryVaultFS()
    const files: Record<string, string> = {
      // Files of an area whose frontmatter also says `type: reading`: what their place makes them.
      'problems/p/problem.md': '---\ntype: reading\nid: P1\ntitle: Problema lido\n---\n',
      'courses/b/course.md': '---\ntype: reading\nid: C2\ntitle: Curso B\n---\n- [[aula]]\n',
      'courses/b/aula.md': '---\ntype: lesson\nid: L9\ncourse: C2\n---\nTexto.\n',
      'flashcards/x/deck.md': '---\ntype: reading\nid: 01JE5Z1AXRQ2N4V6B8D0F2H4K9\n---\n',
      'tracks/t.md': '---\ntype: reading\nid: T1\ntitle: Trilha lida\n---\n## Base\n',
      // Readings among a course's files: by their own path, before and after the course's group.
      'courses/a/aa-leitura.md': '---\ntype: reading\ntitle: Antes\n---\n',
      'courses/a/course.md': [
        '---',
        'type: course',
        'id: C1',
        'title: Curso A',
        '---',
        '- [[zz-aula]]',
        '- [[ab-lida|Lida no curso]]',
        '- [[../b/aula|Emprestada]]',
        '',
      ].join('\n'),
      'courses/a/zz-aula.md': '---\ntype: lesson\nid: L1\ncourse: C1\n---\nTexto.\n',
      // A reading the outline links as a lesson: listed as both, each where it belongs.
      'courses/a/ab-lida.md': '---\ntype: reading\ntitle: Leitura\n---\n',
      'courses/a/zz-depois.md': '---\ntype: reading\ntitle: Depois\n---\n',
    }
    for (const [path, text] of Object.entries(files)) await fs.write(path, text)
    const index = await start(fs)
    expect(
      (await index.catalog()).map((entry) => [entry.kind, entry.path, entry.title, entry.context]),
    ).toEqual([
      ['reading', 'courses/a/aa-leitura.md', 'Antes', undefined],
      ['reading', 'courses/a/ab-lida.md', 'Leitura', undefined],
      ['course', 'courses/a/course.md', 'Curso A', undefined],
      ['lesson', 'courses/a/zz-aula.md', 'zz-aula', 'Curso A'],
      ['lesson', 'courses/a/ab-lida.md', 'Lida no curso', 'Curso A'],
      // A lesson of two outlines is listed once, under the first course by path.
      ['lesson', 'courses/b/aula.md', 'Emprestada', 'Curso A'],
      ['reading', 'courses/a/zz-depois.md', 'Depois', undefined],
      ['course', 'courses/b/course.md', 'Curso B', undefined],
      ['deck', 'flashcards/x/deck.md', 'x', undefined],
      ['problem', 'problems/p/problem.md', 'Problema lido', undefined],
      ['roadmap', 'tracks/t.md', 'Trilha lida', undefined],
    ])
  })

  it('reads nothing but the picture and writes nothing', async () => {
    const guarded = readOnly(await sample())
    const index = await start(guarded.fs)
    await index.catalog()
    expect(guarded.attempts).toEqual([])
  })
})

describe('a module’s part of the catalog', () => {
  // A probe module listing each note of sonda/ and one note of no area (asked after the app's
  // modules), and a second one listing the same notes, and two entries at sonda/b.md: the first
  // in the list keeps each note.
  const probe: DomainContribution = {
    id: 'sonda',
    queries: [],
    catalog: () => (path) =>
      path.startsWith('sonda/') || path === 'notes/comum.md'
        ? { kind: 'sonda-item', path, title: `Sonda ${path}`, extra: 1 }
        : undefined,
  }
  const echo: DomainContribution = {
    id: 'eco',
    queries: [],
    catalog: () => (path) =>
      path.startsWith('sonda/')
        ? [
            { kind: 'eco', path, title: 'Eco' },
            { kind: 'eco', path: 'sonda/x.md', title: 'Eco' },
          ]
        : undefined,
  }

  it('lists its entries among the others, by path, with what it adds to them', async () => {
    const fs = await sample()
    await fs.write('sonda/b.md', 'B\n')
    await fs.write('sonda/a.md', 'A\n')
    const index = await start(fs, { contributions: [...DOMAIN_CONTRIBUTIONS, probe, echo] })
    const catalog = await index.catalog()
    expect(catalog.map((entry) => [entry.kind, entry.path])).toEqual([
      ['course', 'courses/grafos/course.md'],
      ['lesson', 'courses/grafos/01-intro.md'],
      ['lesson', 'courses/grafos/02-largura.md'],
      ['deck', 'flashcards/Programação/Python/deck.md'],
      ['deck', 'flashcards/Solto/deck.md'],
      ['reading', 'notes/artigo.md'],
      ['sonda-item', 'notes/comum.md'],
      ['problem', 'problems/sem-titulo/problem.md'],
      ['problem', 'problems/two-sum/problem.md'],
      ['reading', 'reading/redes.md'],
      ['sonda-item', 'sonda/a.md'],
      ['sonda-item', 'sonda/b.md'],
      ['roadmap', 'tracks/backend.md'],
      ['roadmap', 'tracks/sem-titulo.md'],
    ])
    expect(catalog.find((entry) => entry.path === 'sonda/a.md')).toEqual({
      kind: 'sonda-item',
      path: 'sonda/a.md',
      title: 'Sonda sonda/a.md',
      extra: 1,
    })
  })

  it('lists nothing of a module without a part, and the app’s modules list theirs', async () => {
    const index = await start(await sample(), { contributions: [] })
    expect(await index.catalog()).toEqual([])
  })
})
