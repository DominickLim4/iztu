import type { LocalStore } from '@/platform/types'
import { parseLeanMemory, storedLeanMemory, type LeanMemory } from './lean'

// The layout as it was before Tela enxuta, kept on the device so a reload during the mode can
// still restore it, with whether the mode put the menu bar's row away. Part of the mode's code:
// read from the device once that code is there.

/** Where the device keeps it. */
export const LAYOUT_KEY = 'attention-layout'

export interface StoredLayout {
  memory: LeanMemory
  menuBarShown: boolean
}

export interface LayoutMemory {
  /** The remembered layout; null when none, undefined until the device answered. */
  getSnapshot: () => StoredLayout | null | undefined
  subscribe: (listener: () => void) => () => void
  /**
   * Kept on the device as well, so a reload during the mode can still restore. Resolves once
   * saved (or failed to): the layout changes only then, so a reload never finds a changed
   * layout without the memory of how it was.
   */
  set: (next: StoredLayout | null) => Promise<void>
}

/**
 * The remembered layout as a small store, read from the device when first followed; undefined
 * until the device answered.
 */
export function createLayoutMemory(local: LocalStore): LayoutMemory {
  let value: StoredLayout | null | undefined = undefined
  const listeners = new Set<() => void>()
  const emit = () => {
    for (const listener of [...listeners]) listener()
  }
  let asked = false
  const read = () => {
    asked = true
    void local.get<unknown>(LAYOUT_KEY).then(
      (stored) => {
        if (value !== undefined) return
        const record = (typeof stored === 'object' ? stored : null) as {
          memory?: unknown
          menuBarShown?: unknown
        } | null
        const memory = parseLeanMemory(record?.memory)
        const shown = record?.menuBarShown
        value = memory === null ? null : { memory, menuBarShown: shown !== false }
        emit()
      },
      () => {
        if (value !== undefined) return
        value = null
        emit()
      },
    )
  }
  return {
    getSnapshot: () => value,
    subscribe: (listener) => {
      if (!asked) read()
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    set(next) {
      value = next
      emit()
      const saving =
        next === null
          ? local.delete(LAYOUT_KEY)
          : local.set(LAYOUT_KEY, {
              memory: storedLeanMemory(next.memory),
              menuBarShown: next.menuBarShown,
            })
      return saving.catch(() => undefined)
    },
  }
}
