import type { LocalStore } from '@/platform/types'

// Typed text kept on this device (`platform.local`), never in the vault, outside React: the store a
// field reads and writes as the person types ("Como foi?" in Fechar o dia). See useDeviceDraft for
// a draft that lives with one component.

export interface DeviceDraft<T> {
  /** The value: what was typed last, else what was stored; null until read, or when none. */
  getSnapshot: () => T | null
  /** Resolves once the stored value was read (or could not be). */
  ready: Promise<void>
  subscribe: (listener: () => void) => () => void
  /**
   * Applies at once (a field shows each key as it is typed) and writes in the background once the
   * changes pause for the delay. Null forgets the stored value now, and any write still waiting;
   * the returned promise is that removal. Never rejects.
   */
  set: (next: T | null) => Promise<void>
  /** Writes the value still waiting now (when the field closes, or the page is hidden). */
  flush: () => Promise<void>
}

/**
 * Typed text kept on this device (a draft): a change shows at once, as every value the device keeps
 * does, but is written only once the typing pauses. A reload right after typing can lose at most
 * the last `delay` ms (call flush when the field closes); once written, the device's store keeps it
 * even when the page goes away first. `check` reads what is stored.
 */
export function createDeviceDraft<T>(
  local: LocalStore,
  key: string,
  check: (stored: unknown) => T | null,
  delay: number,
): DeviceDraft<T> {
  let value: T | null = null
  let changed = false
  let timer: ReturnType<typeof setTimeout> | null = null
  const listeners = new Set<() => void>()
  const apply = (next: T | null) => {
    value = next
    for (const listener of [...listeners]) listener()
  }
  const ready = local
    .get<unknown>(key)
    .catch(() => undefined)
    .then((stored) => {
      // What was typed before the read came back wins over what was stored.
      if (!changed) apply(check(stored))
    })
  const cancel = () => {
    if (timer !== null) clearTimeout(timer)
    timer = null
  }
  const write = (): Promise<void> => {
    cancel()
    const next = value
    return (next === null ? local.delete(key) : local.set(key, next)).catch(() => undefined)
  }
  return {
    getSnapshot: () => value,
    ready,
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    set(next) {
      changed = true
      apply(next)
      if (next === null) return write()
      cancel()
      timer = setTimeout(() => {
        void write()
      }, delay)
      return Promise.resolve()
    },
    flush: () => (timer === null ? Promise.resolve() : write()),
  }
}
