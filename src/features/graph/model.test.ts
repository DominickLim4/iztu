import { describe, expect, it } from 'vitest'
import { createMemoryPlatform } from '@/platform/memory/memory'
import type { GraphPicture } from '@/vault/contrib/graph-queries'
import {
  buildModel,
  firstNode,
  loose,
  neighbours,
  nodeRadius,
  searchMatches,
  towards,
} from './model'
import { keepLayout, mergeLayouts, readLayout, startingHeat, startingPlaces } from './positions'

// A star: B in the middle, linked to A (left), C (right), D (below); E alone.
const PICTURE: GraphPicture = {
  paths: ['A.md', 'B.md', 'C.md', 'D.md', 'E.md'],
  labels: ['Árvore binária', 'Busca', 'Cálculo', 'Dados', 'Estatística'],
  kinds: new Uint8Array(5),
  edges: Uint32Array.from([0, 1, 1, 2, 1, 3]),
  center: -1,
  total: 5,
  folders: [],
  tags: [],
}
const XY = Float32Array.from([-10, 0, 0, 0, 10, 0, 0, 10, 50, 50])

describe('the graph on the page', () => {
  it('knows each note’s links and neighbours, and makes the busiest larger', () => {
    const model = buildModel(PICTURE)
    expect([...model.degree]).toEqual([1, 3, 1, 1, 0])
    expect([...neighbours(model, 1)].sort()).toEqual([0, 2, 3])
    expect([...neighbours(model, 4)]).toEqual([])
    expect(model.radius[1]).toBeGreaterThan(model.radius[0] ?? 0)
    expect(nodeRadius(10_000)).toBe(20)
    expect(loose(model)).toBe(1)
  })

  it('finds names by every word, accents and case ignored', () => {
    const model = buildModel(PICTURE)
    expect(searchMatches(model, '  ')).toBeNull()
    expect([...(searchMatches(model, 'arvore') ?? [])]).toEqual([1, 0, 0, 0, 0])
    expect([...(searchMatches(model, 'BIN árv') ?? [])]).toEqual([1, 0, 0, 0, 0])
    expect([...(searchMatches(model, 'zzz') ?? [])]).toEqual([0, 0, 0, 0, 0])
  })

  it('starts the keyboard on the local graph’s note, else on the busiest', () => {
    expect(firstNode(buildModel(PICTURE))).toBe(1)
    expect(firstNode(buildModel({ ...PICTURE, center: 3 }))).toBe(3)
    expect(
      firstNode(buildModel({ ...PICTURE, paths: [], labels: [], edges: new Uint32Array() })),
    ).toBe(-1)
  })

  it('moves the keyboard to the neighbour the arrow points at, or nowhere', () => {
    const model = buildModel(PICTURE)
    expect(towards(model, XY, 1, -1, 0)).toBe(0)
    expect(towards(model, XY, 1, 1, 0)).toBe(2)
    expect(towards(model, XY, 1, 0, 1)).toBe(3)
    expect(towards(model, XY, 1, 0, -1)).toBe(-1)
    expect(towards(model, XY, 0, 1, 0)).toBe(1)
    expect(towards(model, XY, 4, 1, 0)).toBe(-1)
  })
})

describe('the places kept on the device', () => {
  it('start each note where it was, NaN for a new one, and say how hot to start', () => {
    const kept = { paths: ['B.md', 'A.md'], xy: Float32Array.from([1, 2, 3, 4]) }
    const { initial, known } = startingPlaces(kept, ['A.md', 'B.md', 'C.md'])
    expect(known).toBe(2)
    expect([...initial.slice(0, 4)]).toEqual([3, 4, 1, 2])
    expect(Number.isNaN(initial[4])).toBe(true)
    expect(startingHeat(3, 3)).toBe(0)
    expect(startingHeat(0, 3)).toBe(1)
    expect(startingHeat(9, 10)).toBe(0.3)
    expect(startingHeat(2, 10)).toBe(0.6)
    expect(startingHeat(0, 0)).toBe(0)
    expect(startingPlaces(null, ['A.md']).known).toBe(0)
  })

  it('merge the global graph’s places, the newer over the older, up to a limit', () => {
    const older = { paths: ['A.md', 'B.md'], xy: Float32Array.from([1, 1, 2, 2]) }
    const newer = { paths: ['B.md', 'C.md'], xy: Float32Array.from([9, 9, 3, 3]) }
    const merged = mergeLayouts(older, newer, 10)
    expect(merged.paths).toEqual(['B.md', 'C.md', 'A.md'])
    expect([...merged.xy]).toEqual([9, 9, 3, 3, 1, 1])
    expect(mergeLayouts(older, newer, 2).paths).toEqual(['B.md', 'C.md'])
  })

  it('are kept per vault and per graph, and a damaged value reads as none', async () => {
    const { local } = createMemoryPlatform()
    const layout = { paths: ['A.md'], xy: Float32Array.from([5, 6]) }
    await keepLayout(local, 'v1', { kind: 'global' }, layout)
    await keepLayout(
      local,
      'v1',
      { kind: 'local', path: 'A.md', depth: 1 },
      {
        paths: ['A.md'],
        xy: Float32Array.from([7, 8]),
      },
    )
    expect(await readLayout(local, 'v1', { kind: 'global' })).toEqual(layout)
    expect(await readLayout(local, 'v2', { kind: 'global' })).toBeNull()
    const own = await readLayout(local, 'v1', { kind: 'local', path: 'a.md', depth: 1 })
    expect([...(own?.xy ?? [])]).toEqual([7, 8])
    expect(await readLayout(local, 'v1', { kind: 'local', path: 'A.md', depth: 2 })).toBeNull()
    await local.set('graph-layout:v1', { paths: ['A.md'], xy: [1, 2] })
    expect(await readLayout(local, 'v1', { kind: 'global' })).toBeNull()
  })

  it('keep the last twenty local graphs', async () => {
    const { local } = createMemoryPlatform()
    for (let i = 0; i < 25; i++) {
      await keepLayout(
        local,
        'v',
        { kind: 'local', path: `${String(i)}.md`, depth: 1 },
        {
          paths: [`${String(i)}.md`],
          xy: Float32Array.from([i, i]),
        },
      )
    }
    expect(await readLayout(local, 'v', { kind: 'local', path: '24.md', depth: 1 })).not.toBeNull()
    expect(await readLayout(local, 'v', { kind: 'local', path: '5.md', depth: 1 })).not.toBeNull()
    expect(await readLayout(local, 'v', { kind: 'local', path: '4.md', depth: 1 })).toBeNull()
  })
})
