import { Waypoints } from 'lucide-react'
import { lazy } from 'react'
import { contribute, defineModule, focusedPlace, go, noteToolSlot, type AnyModule } from '@/kernel'
import type { VaultPath } from '@/platform/types'
import { normalizePath } from '@/vault'
import { graphLabels as text } from './labels'

// Grafo (the graph of the notes) as the app sees it before its screen is loaded: its address, its
// place in Biblioteca, its commands, its guide and its button in every note's header. The screen,
// the layout worker and the canvas come on demand (./route); this file stays light.

export const GRAPH_ID = 'graph'
const NOTE_SEGMENT = 'nota'

/** The whole graph (`note` null), or the local graph around a note, `depth` links away. */
export interface GraphLocation {
  note: VaultPath | null
  depth: 1 | 2
}

function notePath(path: readonly string[]): VaultPath | null {
  if (path[0] !== NOTE_SEGMENT || path.length < 2) return null
  try {
    const joined = normalizePath(path.slice(1).join('/'))
    return /\.md$/iu.test(joined) ? joined : null
  } catch {
    return null
  }
}

/** The note the focused pane shows, if it shows one. */
function noteHere(): VaultPath | null {
  const place = focusedPlace()
  if (place === null) return null
  if (place.name !== 'note' && place.name !== 'file') return null
  return /\.md$/iu.test(place.path) ? place.path : null
}

// Its code comes the first time a note is shown with it; the notes wait for it without blinking.
const NoteGraphButton = lazy(() =>
  import('./note-button').then((loaded) => ({ default: loaded.NoteGraphButton })),
)

export const graphModule: AnyModule = defineModule<GraphLocation>({
  id: GRAPH_ID,
  label: text.name,
  route: {
    location: {
      slug: 'grafo',
      parse: (path, query) => ({
        note: notePath(path),
        depth: new URLSearchParams(query).get('profundidade') === '2' ? 2 : 1,
      }),
      format: (location) =>
        location.note === null
          ? { path: [], query: '' }
          : {
              path: [NOTE_SEGMENT, ...location.note.split('/')],
              query: location.depth === 2 ? 'profundidade=2' : '',
            },
      recentKey: () => null,
      startsTour: (location) => location.note === null,
      // A note's graph and the whole graph are one screen: it stays mounted between them.
      screen: () => ({ note: null, depth: 1 }),
    },
    load: () => import('./route').then((loaded) => ({ Screen: loaded.GraphRoute })),
    texts: { loading: text.loading, loadFailed: text.loadFailed },
  },
  nav: {
    group: 'library',
    order: 60,
    icon: Waypoints,
    // Unmarked in the opening for general studies, where notes rarely link to each other at first.
    setup: { text: text.about, offFor: ['general'] },
  },
  commands: [
    {
      id: 'nav.graph',
      title: text.goGraph,
      group: 'navigation',
      area: true,
      keywords: ['mapa', 'ligações', 'links', 'graph'],
      run: () => {
        go({ name: 'module', module: GRAPH_ID })
      },
    },
    {
      id: 'graph.note',
      title: text.noteGraph,
      area: true,
      keywords: ['vizinhas', 'ligações', 'links'],
      when: () => noteHere() !== null,
      run: () => {
        const path = noteHere()
        if (path !== null)
          go({ name: 'module', module: GRAPH_ID, path: [NOTE_SEGMENT, ...path.split('/')] })
      },
    },
  ],
  tour: {
    steps: [
      { ...text.tour.map, target: 'graph-stage' },
      { ...text.tour.filters, target: 'graph-filters' },
      { ...text.tour.list, target: 'graph-view' },
    ],
  },
  slots: [contribute(noteToolSlot, GRAPH_ID, NoteGraphButton)],
})
