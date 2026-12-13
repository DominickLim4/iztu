import type { TypedNote, TypedNotes } from '@/features/notes'
import { getModules, installCatalog, type CatalogLookup, type CoursePlace } from '@/kernel'
import type { VaultPath } from '@/platform/types'
import { pathKey, trackIndexChanges, type CatalogEntry, type VaultIndex } from '@/vault'

// What the app knows of the index's catalog (what every module lists: problems, courses and their
// lessons, roadmaps…), read again when the index changes: the typed notes among its files, by the
// titles the notes show (a kind whose module gives it a note type, ModuleDefinition.catalog), the
// entries each file is, for the modules' places (installed in the kernel while it follows the
// index, see catalogEntry), and the lesson a note is, from the place its module gives it. Page
// code: the index answers from its worker, so no YAML is read here.

export interface AppCatalog extends TypedNotes, CatalogLookup {
  /**
   * The course a lesson's note is read in, and its target in the outline, from the place the module
   * listing it gives it; null for a note that is no lesson.
   */
  lessonAt(path: VaultPath): { course: { dir: VaultPath }; lesson: { target: string } } | null
  /** Follows the index until the returned function is called; may be started again. */
  start(): () => void
}

/** How long to wait after a change of the index before reading it again (changes come in runs). */
const REFRESH_DELAY_MS = 120

export function createAppCatalog(source: {
  index: () => VaultIndex | null
  subscribeIndex: (listener: () => void) => () => void
}): AppCatalog {
  let notes = new Map<string, TypedNote>()
  /** Every file's entries, by its key, in the catalog's order. */
  let entries = new Map<string, CatalogEntry[]>()
  let version = 0
  let generation = 0
  let index: VaultIndex | null = null
  let stopIndex: () => void = () => undefined
  let timer: ReturnType<typeof setTimeout> | null = null
  let running = false
  const listeners = new Set<() => void>()

  const read = async () => {
    const mine = ++generation
    const current = index
    if (current === null) return
    try {
      const catalog = await current.catalog()
      if (mine !== generation || !running) return
      const modules = getModules()
      const nextNotes = new Map<string, TypedNote>()
      const nextEntries = new Map<string, CatalogEntry[]>()
      for (const entry of catalog) {
        const key = pathKey(entry.path)
        nextEntries.set(key, [...(nextEntries.get(key) ?? []), entry])
        const type = modules.catalogKind(entry.kind)?.spec.note
        // A file the catalog lists twice is typed by the last entry that types it: the catalog
        // lists by path, so a problem's or a roadmap's file an outline links stays what its folder
        // makes it (courses/ comes before problems/ and tracks/), as before modules listed it.
        if (type === undefined) continue
        const previous = notes.get(key)
        // The same object while nothing changed: the notes compare what they get.
        nextNotes.set(
          key,
          previous?.type === type && previous.title === entry.title
            ? previous
            : { type, title: entry.title },
        )
      }
      notes = nextNotes
      entries = nextEntries
      version++
      for (const listener of [...listeners]) listener()
    } catch {
      // The index failed or was replaced; the next index or change reads again.
    }
  }

  const schedule = () => {
    if (timer !== null) clearTimeout(timer)
    timer = setTimeout(() => {
      timer = null
      void read()
    }, REFRESH_DELAY_MS)
  }

  const attach = () => {
    const next = source.index()
    if (next === index) return
    stopIndex()
    index = next
    // The progress of a scan changes nothing listed here: only changes, and the end of a scan.
    const changes = trackIndexChanges()
    stopIndex =
      next === null
        ? () => undefined
        : next.subscribe((event) => {
            if (changes(event)) schedule()
          })
    void read()
  }

  const entry = (path: VaultPath, kind: string) =>
    entries.get(pathKey(path))?.find((each) => each.kind === kind) ?? null

  /** The lesson place the module listing one of the file's entries gives it. */
  const lessonOf = (path: VaultPath): Extract<CoursePlace, { name: 'lesson' }> | null => {
    for (const each of entries.get(pathKey(path)) ?? []) {
      const place = getModules().catalogKind(each.kind)?.spec.place(each)
      if (place?.name === 'lesson') return place
    }
    return null
  }

  return {
    get: (path) => notes.get(pathKey(path)) ?? null,
    entry,
    version: () => version,
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    lessonAt(path) {
      const place = lessonOf(path)
      return place === null
        ? null
        : { course: { dir: place.course }, lesson: { target: place.lesson } }
    },
    start() {
      running = true
      const stopSource = source.subscribeIndex(attach)
      const stopLookup = installCatalog({ entry })
      attach()
      return () => {
        running = false
        generation++
        if (timer !== null) clearTimeout(timer)
        timer = null
        stopLookup()
        stopSource()
        stopIndex()
        stopIndex = () => undefined
        index = null
      }
    },
  }
}

/** Sources of typed notes as one: each answers before the ones after it. */
export function combineTypedNotes(sources: readonly TypedNotes[]): TypedNotes {
  // A count of its own that goes up when any source's version differs from the last one read:
  // the same between changes (as useSyncExternalStore needs), with any number of sources.
  let seen: readonly number[] = []
  let version = 0
  return {
    get(path) {
      for (const source of sources) {
        const note = source.get(path)
        if (note !== null) return note
      }
      return null
    },
    version() {
      const now = sources.map((source) => source.version())
      if (now.some((each, at) => each !== seen[at])) {
        seen = now
        version++
      }
      return version
    },
    subscribe(listener) {
      const stops = sources.map((source) => source.subscribe(listener))
      return () => {
        for (const stop of stops) stop()
      }
    },
  }
}
