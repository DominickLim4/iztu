import { leanFoldSlot, type LeanFold, type ModuleRegistry } from '@/kernel'

// The side lists Tela enxuta folds (the kernel's `leanFoldSlot`): the app's own, then what the
// modules put in the slot. Until Cursos is a module, the course's topics are the app's own, under
// the key `topics`, fed by the courses host while it is mounted.

/** What the course screen keeps on the device about its topics, as the fold reads it. */
interface TopicsSource {
  getSnapshot(): { collapsed: boolean } | null
  setCollapsed(collapsed: boolean): Promise<void>
}

let topics: TopicsSource | null = null

/** The course's topics: unknown (null) while no courses host feeds them. */
const courseTopics: LeanFold = {
  folded: () => topics?.getSnapshot()?.collapsed ?? null,
  fold: (folded) => {
    void topics?.setCollapsed(folded)
  },
}

/** Feeds the course's topics from `source` until the returned function is called. */
export function provideCourseTopics(source: TopicsSource): () => void {
  topics = source
  return () => {
    if (topics === source) topics = null
  }
}

/** The side lists the app folds itself, by key; no module may take these keys. */
const APP_LEAN_FOLDS: Readonly<Record<string, LeanFold>> = { topics: courseTopics }

/**
 * The keys the app keeps in the slot: its own lists, and `sidebar`, which the memory of Tela enxuta
 * keeps under the name a list of that key would have ('sidebarCollapsed').
 */
export const APP_LEAN_FOLD_KEYS: readonly string[] = [...Object.keys(APP_LEAN_FOLDS), 'sidebar']

/** Every side list Tela enxuta folds, by key: the app's, then the modules' in list order. */
export function leanFoldsOf(registry: ModuleRegistry): ReadonlyMap<string, LeanFold> {
  const folds = new Map(Object.entries(APP_LEAN_FOLDS))
  for (const [key, { value }] of registry.slot(leanFoldSlot)) folds.set(key, value)
  return folds
}
