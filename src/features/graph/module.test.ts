import { describe, expect, it } from 'vitest'
import type { ModuleLocation } from '@/kernel'
import type { VaultPath } from '@/platform/types'
import { graphModule } from './module'
import { localGraphPlace, WHOLE_GRAPH } from './places'
import type { GraphLocation } from './module'

// The places the screen and the note's button go to (./places) are read back by the module's own
// address (./module): the two files must agree, or the button opens the whole graph.

const location = graphModule.route?.location as unknown as ModuleLocation<GraphLocation>

function read(place: { path?: readonly string[]; query?: string }): GraphLocation {
  return location.parse(place.path ?? [], place.query ?? '')
}

describe('graph addresses', () => {
  it('reads the places the screen and the button make', () => {
    const path = 'notes/Pasta/Árvore B.md' as VaultPath
    const one = localGraphPlace(path)
    const two = localGraphPlace(path, 2)
    if (one.name !== 'module' || two.name !== 'module' || WHOLE_GRAPH.name !== 'module') {
      throw new Error('graph places are module places')
    }
    expect(one.module).toBe(graphModule.id)
    expect(read(one)).toEqual({ note: path, depth: 1 })
    expect(read(two)).toEqual({ note: path, depth: 2 })
    expect(read(WHOLE_GRAPH)).toEqual({ note: null, depth: 1 })
  })

  it('writes what it reads', () => {
    const at: GraphLocation = { note: 'a/b.md', depth: 2 }
    const { path, query } = location.format(at)
    expect(location.parse(path, query)).toEqual(at)
    expect(location.format({ note: null, depth: 1 })).toEqual({ path: [], query: '' })
  })

  it('gives the whole graph for anything that is not a note', () => {
    expect(read({ path: ['nota'] })).toEqual({ note: null, depth: 1 })
    expect(read({ path: ['nota', 'a.png'] })).toEqual({ note: null, depth: 1 })
    expect(read({ path: ['outra', 'a.md'] })).toEqual({ note: null, depth: 1 })
    expect(read({ path: ['nota', '..', '..', 'a.md'] })).toEqual({ note: null, depth: 1 })
    expect(read({ path: [], query: 'profundidade=7' })).toEqual({ note: null, depth: 1 })
  })

  it('keeps one screen for every graph and starts its guide only on the whole one', () => {
    expect(location.screen?.({ note: 'a.md', depth: 2 })).toEqual({
      note: null,
      depth: 1,
    })
    expect(location.startsTour?.({ note: null, depth: 1 })).toBe(true)
    expect(location.startsTour?.({ note: 'a.md', depth: 1 })).toBe(false)
    expect(location.recentKey?.({ note: null, depth: 1 })).toBeNull()
  })
})
