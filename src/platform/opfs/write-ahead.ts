import type { LocalStore } from '@/platform/types'

// What the device keeps (IndexedDB) is written asynchronously: a page that goes away right after a
// change (a reload a moment after a click) would lose it, though the screen had shown it. So every
// change is first noted in a synchronous journal (localStorage, which survives the page going
// away, as the recovery of unsaved text does), and the note goes once the store has the change.
// A read finds a note first: it is the newest change, asked for by a page that went away before
// storing it (or by another tab still storing it), and the reading page stores it. With this, a
// screen may show a change at once and write it after, whatever store it keeps it in.
//
// Notes: `<prefix><key>` → `{"s":<stamp>,"v":<value>}`, or `{"s":<stamp>}` for a deletion. Only a
// value JSON gives back as it is (plain objects, arrays, text, finite numbers, booleans, null), and
// small, is noted; any other change forgets the key's note, so an older change never comes back.

/** The part of localStorage the journal uses. */
export interface Journal {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

/** The most a noted change may weigh, as JSON: the journal is shared with the drafts of notes. */
export const JOURNAL_LIMIT = 64 * 1024

interface Note {
  s: string
  v?: unknown
}

/** Whether JSON gives `value` back as it is (a field left undefined is left out, as readers expect). */
function plain(value: unknown, depth = 0): boolean {
  if (value === null || ['string', 'boolean'].includes(typeof value)) return true
  if (typeof value === 'number') return Number.isFinite(value)
  if (typeof value !== 'object' || depth > 32) return false
  const proto: unknown = Object.getPrototypeOf(value)
  if (Array.isArray(value))
    return value.every((item) => item !== undefined && plain(item, depth + 1))
  return (
    (proto === Object.prototype || proto === null) &&
    Object.values(value).every((item) => item === undefined || plain(item, depth + 1))
  )
}

/** `store`, with each change noted ahead in `journal` under `prefix`; `store` itself without one. */
export function withWriteAhead(
  store: LocalStore,
  journal: Journal | null,
  prefix: string,
): LocalStore {
  if (journal === null) return store
  /** The key's note, or null (none, or one that cannot be read). */
  const read = (key: string): Note | null => {
    try {
      const note = JSON.parse(journal.getItem(prefix + key) ?? 'null') as Note | null
      return typeof note?.s === 'string' ? note : null
    } catch {
      return null
    }
  }
  /** Drops the key's note; with `stamp`, only if it is still that change's (a later one stays). */
  const drop = (key: string, stamp?: string) => {
    try {
      if (stamp === undefined || read(key)?.s === stamp) journal.removeItem(prefix + key)
    } catch {
      // No journal to reach: a reload reads the store.
    }
  }
  /** Notes a change (null: a deletion) and stores it; the note goes once the store answers. */
  const write = (key: string, change: { v: unknown } | null): Promise<void> => {
    // A stamp no other change of any tab shares.
    const s = Math.random().toString(36).slice(2) + Date.now().toString(36)
    let noted = false
    try {
      if (change !== null && !plain(change.v)) throw new TypeError('not plain')
      const text = JSON.stringify(change === null ? { s } : { s, v: change.v })
      if (text.length > JOURNAL_LIMIT) throw new RangeError('too large')
      journal.setItem(prefix + key, text)
      noted = true
    } catch {
      // Not noted: an older note of the key must not come back over this change.
      drop(key)
    }
    const done = change === null ? store.delete(key) : store.set(key, change.v)
    // Stored, or refused (then it is not kept, as without the journal): the note goes either way.
    return done.finally(() => {
      if (noted) drop(key, s)
    })
  }

  return {
    get<T>(key: string): Promise<T | undefined> {
      const pending = read(key)
      if (pending === null) return store.get<T>(key)
      // The newest change, which its page did not store (or another tab is storing): stored now.
      const kept = 'v' in pending
      void (kept ? store.set(key, pending.v) : store.delete(key)).then(
        () => {
          drop(key, pending.s)
        },
        () => undefined,
      )
      return Promise.resolve(kept ? (pending.v as T) : undefined)
    },
    set: (key, value) => write(key, { v: value }),
    delete: (key) => write(key, null),
  }
}

/** This page's localStorage as a journal; null where there is none (a worker, site data blocked). */
export function localJournal(): Journal | null {
  try {
    return (globalThis as { localStorage?: Storage }).localStorage ?? null
  } catch {
    return null
  }
}
