import { describe, expect, it } from 'vitest'
import type { IndexedRoadmapNode, IndexedTrack } from '@/vault'
import { roadmapEntry } from './list-organize'

function node(
  key: string,
  kind: 'main' | 'topic',
  fields: Partial<IndexedRoadmapNode> = {},
): IndexedRoadmapNode {
  return {
    key,
    title: key,
    kind,
    status: null,
    source: 'none',
    done: 0,
    total: 0,
    items: [],
    ...fields,
  }
}

function track(nodes: IndexedRoadmapNode[], fields: Partial<IndexedTrack> = {}): IndexedTrack {
  const done = nodes.filter((one) => one.status === 'done').length
  const doing = nodes.filter((one) => one.status === 'doing').length
  const next = nodes.find((one) => one.status !== 'done' && one.status !== 'skip')
  return {
    path: 'tracks/Backend.md',
    title: 'Backend',
    items: [],
    repeated: [],
    done: 0,
    total: 0,
    next: null,
    size: 1,
    mtime: 1,
    issues: [],
    format: 'roadmap',
    nodes,
    roadmap: { done, doing, skipped: 0, total: nodes.length, next: next?.key ?? null },
    ...fields,
  }
}

const MAP = [
  node('web', 'main', { title: 'Fundamentos da web', status: 'done' }),
  node('http', 'topic', { parent: 'web', status: 'done' }),
  node('cache', 'topic', { parent: 'web' }),
  node('dados', 'main', { title: 'Bancos de dados', status: 'doing' }),
  node('tx', 'topic', { parent: 'dados', title: 'Transações' }),
  node('iso', 'topic', { parent: 'tx', title: 'Níveis de isolamento' }),
  node('prod', 'main', { title: 'Produção' }),
]

describe('roadmapEntry', () => {
  it('is dated by its latest block mark or an opening here, whichever is later', () => {
    expect(roadmapEntry(track(MAP, { markedAt: '2026-12-02' })).touchedAt).toBe('2026-12-02')
    expect(
      roadmapEntry(track(MAP, { markedAt: '2026-12-02' }), { at: '2026-12-05' }).touchedAt,
    ).toBe('2026-12-05')
    expect(roadmapEntry(track(MAP)).touchedAt).toBe('')
  })

  it('stands as begun with a block done or being studied, done when every block counted is', () => {
    expect(roadmapEntry(track(MAP)).state).toBe('doing')
    expect(roadmapEntry(track([node('a', 'main'), node('b', 'main')])).state).toBe('new')
    expect(roadmapEntry(track([node('a', 'main', { status: 'doing' })])).state).toBe('doing')
    expect(roadmapEntry(track([node('a', 'main', { status: 'done' })])).state).toBe('done')
    expect(roadmapEntry(track([node('a', 'main', { status: 'done' })])).share).toBe(1)
    // Without blocks there is nothing to go on with: opened, it is still not begun.
    expect(roadmapEntry(track([]), { at: '2026-12-05T10:00:00.000Z' }).state).toBe('new')
  })

  it('names the next block and, for a topic, the main block it hangs from', () => {
    const entry = roadmapEntry(
      track(MAP, {
        roadmap: { done: 2, doing: 1, skipped: 0, total: 7, next: 'iso' },
      }),
    )
    expect(entry.step).toEqual({
      key: 'iso',
      title: 'Níveis de isolamento',
      main: 'Bancos de dados',
    })
    const main = roadmapEntry(
      track(MAP, { roadmap: { done: 2, doing: 1, skipped: 0, total: 7, next: 'dados' } }),
    )
    expect(main.step).toEqual({ key: 'dados', title: 'Bancos de dados' })
    expect(roadmapEntry(track([node('a', 'main', { status: 'done' })])).step).toBeNull()
  })

  it('is searched by its title and its category', () => {
    expect(roadmapEntry(track(MAP, { category: 'Carreira' })).words).toEqual([
      'Backend',
      'Carreira',
    ])
  })
})
