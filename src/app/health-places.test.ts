import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { FindingPlace } from '@/features/health'
import type { HealthKindTexts } from '@/kernel'
import { linkTarget, placeOf as placeIn } from './health-places'
import { APP_MODULES, startModules } from './modules'
import { routeHref } from './router'

// The app as it starts: its modules installed, and their words for their kinds of finding loaded
// (as the screen loads them).
let stop: () => void = () => undefined
beforeEach(() => {
  stop = startModules()
})
afterEach(() => {
  stop()
})
const areas = new Map<string, HealthKindTexts>()
beforeAll(async () => {
  for (const definition of APP_MODULES) {
    const loaded = await definition.health?.()
    for (const [kind, texts] of Object.entries(loaded?.health.kinds ?? {})) areas.set(kind, texts)
  }
})
const placeOf = (place: FindingPlace) => placeIn(place, areas)

describe('where a finding of Saúde dos dados opens', () => {
  it('a problem with something wrong in its files: its workspace, by its address', () => {
    const place = placeOf({
      finding: {
        kind: 'problem',
        path: 'problems/Two Sum/problem.md',
        dir: 'problems/Two Sum',
        title: 'Two Sum',
        issues: [],
      },
    })
    expect(routeHref(place.route)).toBe('#/problems/Two%20Sum')
    expect(place.reveal).toBeNull()
  })

  it('a roadmap with a link that leads nowhere: its map, by its address', () => {
    const place = placeOf({
      finding: { kind: 'track-item', path: 'tracks/Sub/T 1.md', title: 'T', target: 'Y', line: 3 },
    })
    expect(routeHref(place.route)).toBe('#/tracks/Sub/T%201.md')
    expect(place.reveal).toBeNull()
  })

  it('a broken link: its note, at that mention of the link', () => {
    expect(
      placeOf({
        finding: {
          kind: 'broken-link',
          path: 'notes/a.md',
          title: 'a',
          target: 'Grafos',
          embed: false,
          line: 4,
          occurrence: 1,
          context: 'veja [[Grafos]]',
        },
      }),
    ).toEqual({
      route: { name: 'note', path: 'notes/a.md' },
      reveal: { kind: 'link', target: 'Grafos', occurrence: 1 },
    })
  })

  it('a card: its note, at the card block; a repeated card at the place chosen', () => {
    expect(
      placeOf({
        finding: { kind: 'broken-card', path: 'notes/a.md', title: 'a', line: 8, message: 'x' },
      }),
    ).toEqual({ route: { name: 'note', path: 'notes/a.md' }, reveal: { kind: 'card', line: 8 } })
    const finding = {
      kind: 'duplicate-card' as const,
      id: 'c1',
      sources: [
        { path: 'notes/a.md', title: 'a', line: 2 },
        { path: 'notes/b.md', title: 'b', line: 5 },
      ],
    }
    expect(placeOf({ finding }).route).toEqual({ name: 'note', path: 'notes/a.md' })
    expect(placeOf({ finding, source: { path: 'notes/b.md', line: 5 } })).toEqual({
      route: { name: 'note', path: 'notes/b.md' },
      reveal: { kind: 'card', line: 5 },
    })
  })

  it('a problem, a roadmap, a reading, any other file: their own screens', () => {
    expect(
      placeOf({
        finding: {
          kind: 'problem',
          path: 'problems/x/problem.md',
          dir: 'problems/x',
          title: 'x',
          issues: [],
        },
      }),
    ).toEqual({
      route: { name: 'module', module: 'problems', path: ['x'], query: '' },
      reveal: null,
    })
    expect(
      placeOf({
        finding: { kind: 'track-item', path: 'tracks/T.md', title: 'T', target: 'Y', line: 3 },
      }).route,
    ).toEqual({ name: 'module', module: 'tracks', path: ['T.md'], query: '' })
    expect(
      placeOf({ finding: { kind: 'reading', path: 'reading/r.md', title: 'r', issues: [] } }),
    ).toEqual({ route: { name: 'note', path: 'reading/r.md' }, reveal: null })
    expect(
      placeOf({ finding: { kind: 'empty-file', path: 'notes/mapa.excalidraw', title: 'mapa' } })
        .route,
    ).toEqual({ name: 'module', module: 'drawings', path: ['notes', 'mapa.excalidraw'], query: '' })
    expect(
      placeOf({ finding: { kind: 'empty-file', path: 'notes/vazia.md', title: 'vazia' } }).route,
    ).toEqual({ name: 'note', path: 'notes/vazia.md' })
  })

  it('a kind whose module says nothing of where it opens: the thing at its path', () => {
    expect(
      placeIn({ finding: { kind: 'sonda', path: 'tracks/T.md', title: 'T' } }, new Map()),
    ).toEqual({
      route: { name: 'module', module: 'tracks', path: ['T.md'], query: '' },
      reveal: null,
    })
  })

  it('creates the note a link names without a ".md" the link may carry', () => {
    expect(linkTarget(' pasta/Grafos.md ')).toBe('pasta/Grafos')
    expect(linkTarget('Grafos')).toBe('Grafos')
  })
})
