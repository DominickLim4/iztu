import { useCallback, useSyncExternalStore } from 'react'
import type { LocalStore } from '@/platform/types'

// "Confortável" or "Ampla", the width of reading: one choice on this device (never in the vault)
// for the notes and the courses alike (owner, 2026-12-13: "uma escolha só, para notas e cursos").
// Both areas reach it here, the place they share without importing each other; the menu items
// that set it are a primitive of src/ui (ReadingWidthChoices). Until 2026-12-14 the courses kept
// it inside their own preferences (`course-reader`, its `width`): read once, when this device has
// no choice under the new key yet, and copied there. The old preferences are left as they were.
// A change is saved before it is shown (a reload right after brings it back), one after another
// in the order made; a device that refuses to save still shows it on this page.

export type ReadingWidth = 'comfortable' | 'wide'

/** `{ v: 1, width }`, for every vault of this device. */
export const READING_WIDTH_KEY = 'reading-width'
/** The course screen's preferences, where the width was kept until 2026-12-14. */
export const OLD_COURSE_READER_KEY = 'course-reader'

const DEFAULT_WIDTH: ReadingWidth = 'comfortable'

function isWidth(value: unknown): value is ReadingWidth {
  return value === 'comfortable' || value === 'wide'
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** The width kept under READING_WIDTH_KEY; null when there is none this version reads. */
export function parseReadingWidth(raw: unknown): ReadingWidth | null {
  if (!isRecord(raw) || raw['v'] !== 1) return null
  return isWidth(raw['width']) ? raw['width'] : null
}

/** The width the course screen kept, before it was shared; null when it kept none. */
function oldCourseWidth(raw: unknown): ReadingWidth | null {
  return isRecord(raw) && isWidth(raw['width']) ? raw['width'] : null
}

export interface ReadingWidthStore {
  /** Null until the device answered. */
  getSnapshot: () => ReadingWidth | null
  subscribe: (listener: () => void) => () => void
  /** Saves `width`, then shows it; resolves when shown. */
  set: (width: ReadingWidth) => Promise<void>
}

function createReadingWidth(local: LocalStore): ReadingWidthStore {
  let value: ReadingWidth | null = null
  const listeners = new Set<() => void>()
  const tell = () => {
    for (const listener of [...listeners]) listener()
  }
  const save = (width: ReadingWidth) =>
    local.set(READING_WIDTH_KEY, { v: 1, width }).catch(() => undefined)
  let queue: Promise<void> = Promise.all([
    local.get<unknown>(READING_WIDTH_KEY),
    local.get<unknown>(OLD_COURSE_READER_KEY),
  ]).then(
    async ([kept, old]) => {
      const current = parseReadingWidth(kept)
      const migrated = current === null ? oldCourseWidth(old) : null
      if (migrated !== null) await save(migrated)
      value = current ?? migrated ?? DEFAULT_WIDTH
      tell()
    },
    () => {
      value = DEFAULT_WIDTH
      tell()
    },
  )
  return {
    getSnapshot: () => value,
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    set(width) {
      queue = queue.then(async () => {
        if (value === width) return
        await save(width)
        value = width
        tell()
      })
      return queue
    },
  }
}

const stores = new WeakMap<LocalStore, ReadingWidthStore>()

/** The width of reading on this device: one store per device store, shared by every screen. */
export function readingWidth(local: LocalStore): ReadingWidthStore {
  let store = stores.get(local)
  if (store === undefined) {
    store = createReadingWidth(local)
    stores.set(local, store)
  }
  return store
}

/** The width of reading as a React state (null until the device answers) and how to change it. */
export function useReadingWidth(
  local: LocalStore,
): readonly [ReadingWidth | null, (width: ReadingWidth) => void] {
  const store = readingWidth(local)
  const width = useSyncExternalStore(store.subscribe, store.getSnapshot)
  const set = useCallback(
    (next: ReadingWidth) => {
      void store.set(next)
    },
    [store],
  )
  return [width, set] as const
}
