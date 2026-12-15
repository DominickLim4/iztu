import type { Place } from '@/kernel'
import type { VaultPath } from '@/platform/types'

// The places of Grafo that its screen and its button in the notes go to. Kept apart from
// ./module, which the first load carries: these come only with the code that uses them. The
// address they make is the one ./module reads (module.test.ts holds the two together).

/** The local graph of the note at `path`, `depth` links around it. */
export function localGraphPlace(path: VaultPath, depth: 1 | 2 = 1): Place {
  return {
    name: 'module',
    module: 'graph',
    path: ['nota', ...path.split('/')],
    ...(depth === 2 ? { query: 'profundidade=2' } : {}),
  }
}

/** The whole graph. */
export const WHOLE_GRAPH: Place = { name: 'module', module: 'graph' }
