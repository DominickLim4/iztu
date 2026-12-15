import type { LocalStore, VaultFS, VaultPath } from '@/platform/types'
import {
  InvalidEventError,
  NO_EXT_KINDS,
  checkEvent,
  compareEvents,
  type ExtKinds,
  type WritableEvent,
} from './events'
import { appendEvent } from './log'

/**
 * Events of this device waiting to be written to the vault's log (restriction 31). Kept in the
 * device's local store, never in the vault. Entries that are not events this outbox writes (an
 * `ext` event of a kind it does not write, left by a newer version or a plugin, or anything else)
 * are kept as they are and never listed, flushed or deleted.
 */
export interface EventOutbox {
  /** The `ext` kinds it writes: those of the modules the app registered. */
  readonly ext: ExtKinds
  /** Adds the event unless an event with its id is already waiting. */
  add(event: WritableEvent): Promise<void>
  /** The waiting events this version writes, by (at, id). */
  pending(): Promise<WritableEvent[]>
  /** Drops the waiting events with these ids. */
  remove(ids: readonly string[]): Promise<void>
}

/**
 * An outbox for the vault `vaultId` in `store` (the device's local store). Operations through one
 * outbox run one at a time. The store has no compare-and-set, so two pages changing the outbox at
 * the same instant can drop the other's change; recordEvent adds an event again after a failed
 * append, which narrows that to a page that crashes in the same moment.
 */
export function createEventOutbox(
  store: LocalStore,
  vaultId: string,
  ext: ExtKinds = NO_EXT_KINDS,
): EventOutbox {
  const key = `log-outbox:${vaultId}`
  let queue: Promise<unknown> = Promise.resolve()
  const serial = <T>(task: () => Promise<T>): Promise<T> => {
    const run = queue.then(task, task)
    queue = run.catch(() => undefined)
    return run
  }
  const load = async (): Promise<unknown[]> => {
    const stored = await store.get<unknown>(key)
    return Array.isArray(stored) ? (stored as unknown[]) : []
  }
  /** The entry as an event this outbox writes; null for anything else, which it leaves alone. */
  const eventOf = (entry: unknown): WritableEvent | null => {
    try {
      return checkEvent(entry, ext)
    } catch {
      return null
    }
  }
  const idOf = (entry: unknown): string | null => eventOf(entry)?.id ?? null
  return {
    ext,
    add: (event) =>
      serial(async () => {
        const valid = checkEvent(event, ext)
        const entries = await load()
        if (entries.some((entry) => idOf(entry) === valid.id)) return
        await store.set(key, [...entries, valid])
      }),
    pending: () =>
      serial(async () => {
        const events: WritableEvent[] = []
        for (const entry of await load()) {
          const event = eventOf(entry)
          if (event !== null) events.push(event)
        }
        return events.sort(compareEvents)
      }),
    remove: (ids) =>
      serial(async () => {
        const drop = new Set(ids)
        const entries = await load()
        const kept = entries.filter((entry) => {
          const id = idOf(entry)
          return id === null || !drop.has(id)
        })
        if (kept.length === entries.length) return
        if (kept.length === 0) await store.delete(key)
        else await store.set(key, kept)
      }),
  }
}

export type RecordResult =
  | { status: 'written'; path: VaultPath }
  /** Not in the vault yet; waiting in the outbox for flushOutbox. */
  | { status: 'queued'; error: Error }
  /** Neither the vault nor the outbox took it: `event` exists only here, for the caller to keep. */
  | { status: 'failed'; event: WritableEvent; error: Error }

function asError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error))
}

/**
 * Records an event of `device`: puts it in the outbox first, appends it to the log, then takes it
 * out of the outbox. If the page closes or the append fails, the event waits in the outbox; if the
 * append landed but the outbox was not cleared, flushing finds the id in the file and writes
 * nothing. Throws InvalidEventError for an event of an unknown shape, an `ext` of a kind the
 * outbox does not write, or an event of another device.
 */
export async function recordEvent(
  fs: VaultFS,
  outbox: EventOutbox,
  device: string,
  event: WritableEvent,
): Promise<RecordResult> {
  const valid = checkEvent(event, outbox.ext)
  if (valid.device !== device) {
    throw new InvalidEventError(`the event is of device "${valid.device}", not "${device}"`)
  }
  await outbox.add(valid).catch(() => undefined)
  const result = await appendEvent(fs, device, valid, outbox.ext)
  if (result.status !== 'failed') {
    await outbox.remove([valid.id]).catch(() => undefined)
    return { status: 'written', path: result.path }
  }
  try {
    // Again: another page may have rewritten the outbox without it since it was added.
    await outbox.add(valid)
  } catch (error) {
    return { status: 'failed', event: valid, error: asError(error) }
  }
  return { status: 'queued', error: result.error }
}

export interface FlushResult {
  /** Events now in the log (written now, or found already there). */
  written: number
  /** Events still waiting. */
  remaining: number
  /** Why flushing stopped early. */
  error?: Error
}

/**
 * Appends the waiting events in order of (at, id), each to the folder of its own device, taking
 * each out of the outbox once it is in the log. Stops at the first failure and leaves the rest
 * waiting. Running it twice, at once in two pages, or after a crash halfway never duplicates an
 * event: an event whose id is already in its file is not written again.
 */
export async function flushOutbox(fs: VaultFS, outbox: EventOutbox): Promise<FlushResult> {
  const pending = await outbox.pending()
  let written = 0
  for (const event of pending) {
    const result = await appendEvent(fs, event.device, event, outbox.ext)
    if (result.status === 'failed') {
      return { written, remaining: pending.length - written, error: result.error }
    }
    written++
    try {
      await outbox.remove([event.id])
    } catch (error) {
      // In the log, but still waiting: the next flush finds it there and only takes it out.
      return { written, remaining: pending.length - written, error: asError(error) }
    }
  }
  return { written, remaining: 0 }
}
