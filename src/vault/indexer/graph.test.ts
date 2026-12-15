import { afterEach, describe, expect, it } from 'vitest'
import { createMemoryVaultFS } from '@/platform/memory/memory'
import type { VaultPath } from '@/platform/types'
import {
  DEFAULT_GRAPH_FILTERS,
  GRAPH_GLOBAL,
  GRAPH_KIND,
  GRAPH_LOCAL,
  type GraphFilters,
  type GraphPicture,
} from '@/vault/contrib/graph-queries'
import { createIndex, whenIdle, type IndexOptions } from './core'
import { createMemoryIndexCache } from './memory-cache'
import type { VaultIndexHandle } from './types'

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

async function start(contents: Record<VaultPath, string>) {
  const fs = createMemoryVaultFS()
  for (const [path, content] of Object.entries(contents)) await fs.write(path, content)
  const index = createIndex(fs, VAULT_ID, createMemoryIndexCache(), fast)
  open.push(index)
  await whenIdle(index)
  return index
}

/** The links of a picture by the names of their notes, each pair sorted, the list sorted. */
function links(graph: GraphPicture): string[] {
  const pairs: string[] = []
  for (let k = 0; k < graph.edges.length; k += 2) {
    const a = graph.labels[graph.edges[k] ?? -1] ?? '?'
    const b = graph.labels[graph.edges[k + 1] ?? -1] ?? '?'
    pairs.push([a, b].sort().join(' – '))
  }
  return pairs.sort()
}

const filters = (change: Partial<GraphFilters>): GraphFilters => ({
  ...DEFAULT_GRAPH_FILTERS,
  ...change,
})

// A small vault: a chain A – B – C – D in notes/, E alone, a note in another folder linked to A,
// a lesson of a course and a roadmap that link to B.
const VAULT: Record<VaultPath, string> = {
  'notes/A.md': 'Vai para [[B]] e de novo [[B|bê]], e para [[Nenhuma]] e ![[foto.png]] e [[A]].\n',
  'notes/B.md': '---\ntags: [grafos]\n---\nVolta para [[A]] e segue para [[C]].\n',
  'notes/C.md': 'Segue para [[D]] #Grafos\n',
  'notes/D.md': 'Fim.\n',
  'notes/E.md': 'Sozinha.\n',
  'outra/F.md': '---\ntitle: "Nota F: a outra"\n---\nLiga em [[A]].\n',
  'courses/py/course.md': '---\ntitle: Python\n---\n# Python\n',
  'courses/py/aula.md': '---\ntype: lesson\ntitle: Primeira aula\n---\nVer [[B]].\n',
  'tracks/Web.md': '---\ntitle: Web\n---\n- [[B]]\n',
  'notes/foto.png': '',
}

describe('index: the graph of the notes', () => {
  it('has a node per note, in path order, named by its title, and each link once', async () => {
    const index = await start(VAULT)
    const graph = await index.contribution(GRAPH_GLOBAL, DEFAULT_GRAPH_FILTERS)
    expect(graph.paths).toEqual([
      'courses/py/aula.md',
      'courses/py/course.md',
      'notes/A.md',
      'notes/B.md',
      'notes/C.md',
      'notes/D.md',
      'notes/E.md',
      'outra/F.md',
      'tracks/Web.md',
    ])
    expect(graph.labels).toEqual([
      'Primeira aula',
      'Python',
      'A',
      'B',
      'C',
      'D',
      'E',
      'Nota F: a outra',
      'Web',
    ])
    expect([...graph.kinds]).toEqual([
      GRAPH_KIND.course,
      GRAPH_KIND.course,
      GRAPH_KIND.note,
      GRAPH_KIND.note,
      GRAPH_KIND.note,
      GRAPH_KIND.note,
      GRAPH_KIND.note,
      GRAPH_KIND.note,
      GRAPH_KIND.roadmap,
    ])
    // A → B written twice (once with an alias) and B → A: one link. A link that leads nowhere, an
    // image and a note's link to itself are not links between notes.
    expect(links(graph)).toEqual([
      'A – B',
      'A – Nota F: a outra',
      'B – C',
      'B – Primeira aula',
      'B – Web',
      'C – D',
    ])
    expect(graph.edges).toBeInstanceOf(Uint32Array)
    for (let k = 0; k < graph.edges.length; k += 2) {
      expect(graph.edges[k]).toBeLessThan(graph.edges[k + 1] ?? 0)
    }
    expect(graph.center).toBe(-1)
    expect(graph.total).toBe(9)
    expect(graph.folders).toEqual(['courses', 'courses/py', 'notes', 'outra', 'tracks'])
    expect(graph.tags).toEqual(['grafos'])
  })

  it('leaves out the notes linked to none when asked, and the courses and roadmaps', async () => {
    const index = await start(VAULT)
    const noOrphans = await index.contribution(GRAPH_GLOBAL, filters({ orphans: false }))
    expect(noOrphans.labels).not.toContain('E')
    expect(noOrphans.labels).not.toContain('Python')
    expect(noOrphans.labels).toContain('A')

    const noAreas = await index.contribution(GRAPH_GLOBAL, filters({ areas: false }))
    expect(noAreas.labels).toEqual(['A', 'B', 'C', 'D', 'E', 'Nota F: a outra'])
    expect(links(noAreas)).toEqual(['A – B', 'A – Nota F: a outra', 'B – C', 'C – D'])
    expect(noAreas.total).toBe(9)
  })

  it('shows a folder and its neighbours up to the depth asked', async () => {
    const index = await start(VAULT)
    const only = await index.contribution(
      GRAPH_GLOBAL,
      filters({ folder: 'outra', depth: 0, areas: false }),
    )
    expect(only.labels).toEqual(['Nota F: a outra'])
    const one = await index.contribution(
      GRAPH_GLOBAL,
      filters({ folder: 'outra', depth: 1, areas: false }),
    )
    expect(one.labels).toEqual(['A', 'Nota F: a outra'])
    expect(links(one)).toEqual(['A – Nota F: a outra'])
    const two = await index.contribution(
      GRAPH_GLOBAL,
      filters({ folder: 'outra', depth: 2, areas: false }),
    )
    expect(two.labels).toEqual(['A', 'B', 'Nota F: a outra'])
    // A folder's name is not a prefix of another's: 'note' is not 'notes'.
    const none = await index.contribution(GRAPH_GLOBAL, filters({ folder: 'note', depth: 0 }))
    expect(none.labels).toEqual([])
  })

  it('filters by a tag, written in the frontmatter or in the text, case ignored', async () => {
    const index = await start(VAULT)
    const tagged = await index.contribution(GRAPH_GLOBAL, filters({ tag: 'GRAFOS', depth: 0 }))
    expect(tagged.labels).toEqual(['B', 'C'])
    expect(links(tagged)).toEqual(['B – C'])
  })

  it('makes the local graph of a note: its neighbours, then theirs', async () => {
    const index = await start(VAULT)
    const one = await index.contribution(GRAPH_LOCAL, 'notes/C.md', 1, true)
    expect(one.labels).toEqual(['B', 'C', 'D'])
    expect(one.labels[one.center]).toBe('C')
    expect(links(one)).toEqual(['B – C', 'C – D'])
    expect(one.folders).toEqual([])

    const two = await index.contribution(GRAPH_LOCAL, 'notes/C.md', 2, true)
    expect(two.labels).toEqual(['Primeira aula', 'A', 'B', 'C', 'D', 'Web'])
    expect(two.labels[two.center]).toBe('C')

    const plain = await index.contribution(GRAPH_LOCAL, 'notes/C.md', 2, false)
    expect(plain.labels).toEqual(['A', 'B', 'C', 'D'])
  })

  it('keeps the note itself in its local graph, even a lesson without the areas', async () => {
    const index = await start(VAULT)
    const lesson = await index.contribution(GRAPH_LOCAL, 'courses/py/aula.md', 1, false)
    expect(lesson.labels).toEqual(['Primeira aula', 'B'])
    expect(lesson.center).toBe(0)
    const alone = await index.contribution(GRAPH_LOCAL, 'notes/E.md', 2, true)
    expect(alone.labels).toEqual(['E'])
    expect(alone.edges).toHaveLength(0)
  })

  it('finds the note by its path with another case, and answers empty for an unknown one', async () => {
    const index = await start(VAULT)
    const other = await index.contribution(GRAPH_LOCAL, 'Notes/c.md', 1, true)
    expect(other.labels[other.center]).toBe('C')
    const unknown = await index.contribution(GRAPH_LOCAL, 'notes/Z.md', 1, true)
    expect(unknown.center).toBe(-1)
    expect(unknown.paths).toEqual([])
  })

  it('refuses a depth out of range and a filter of the wrong shape', async () => {
    const index = await start(VAULT)
    await expect(index.contribution(GRAPH_LOCAL, 'notes/C.md', 9, true)).rejects.toThrow()
    await expect(
      index.contribution(GRAPH_GLOBAL, { ...DEFAULT_GRAPH_FILTERS, depth: -1 }),
    ).rejects.toThrow()
  })

  it('follows a change of the vault', async () => {
    const fs = createMemoryVaultFS()
    await fs.write('A.md', '[[B]]')
    await fs.write('B.md', '')
    const index = createIndex(fs, VAULT_ID, createMemoryIndexCache(), fast)
    open.push(index)
    await whenIdle(index)
    expect(links(await index.contribution(GRAPH_GLOBAL, DEFAULT_GRAPH_FILTERS))).toEqual(['A – B'])
    await fs.write('C.md', '[[A]]')
    await whenIdle(index)
    await new Promise((resolve) => setTimeout(resolve, 20))
    await whenIdle(index)
    expect(links(await index.contribution(GRAPH_GLOBAL, DEFAULT_GRAPH_FILTERS))).toEqual([
      'A – B',
      'A – C',
    ])
  })
})
