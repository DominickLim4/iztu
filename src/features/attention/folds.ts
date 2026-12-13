import { leanFoldSlot, type LeanFold, type ModuleRegistry } from '@/kernel'

// The side lists Tela enxuta folds (the kernel's `leanFoldSlot`): what the modules put in the slot,
// by key, in the order of the list (a course's topics are Cursos', under the key `topics`). The key
// `sidebar` is the app's: the memory keeps the sidebar under the name a list of that key would have.

/** Every side list Tela enxuta folds, by key, in the modules' order. */
export function leanFoldsOf(registry: ModuleRegistry): ReadonlyMap<string, LeanFold> {
  const folds = new Map<string, LeanFold>()
  for (const [key, { value }] of registry.slot(leanFoldSlot)) folds.set(key, value)
  return folds
}
