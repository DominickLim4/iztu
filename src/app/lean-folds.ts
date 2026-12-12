import { leanFoldSlot, type LeanFold, type ModuleRegistry } from '@/kernel'

// The side lists Tela enxuta folds (the kernel's `leanFoldSlot`): the app's own, then what the
// modules put in the slot (a course's topics are Cursos', under the key `topics`).

/** The side lists the app folds itself, by key; no module may take these keys. */
const APP_LEAN_FOLDS: Readonly<Record<string, LeanFold>> = {}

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
