import { useSyncExternalStore } from 'react'
import type { LeanFold } from '@/kernel'

// The probe's side list, as Tela enxuta folds it (the kernel's `leanFoldSlot`): kept in memory for
// the page, shown and changed by hand on the probe's screen. One for every probe: a test sets it
// where it starts.

let folded: boolean | null = false
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of [...listeners]) listener()
}

export const probeFold: LeanFold = {
  folded: () => folded,
  fold: (next) => {
    folded = next
    emit()
  },
}

/** Where the probe's list starts: open, folded, or not read yet (null). */
export function resetProbeFold(value: boolean | null = false): void {
  folded = value
  emit()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useProbeFold(): boolean | null {
  return useSyncExternalStore(subscribe, () => folded)
}
