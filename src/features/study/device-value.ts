import type { LocalStore } from '@/platform/types'

// The session of Estudar agora kept on this device (`host.local`), never in the vault: read once,
// checked, changed at once and saved. The device's store keeps a change even when the page goes
// away before it was written (it is noted ahead, see src/platform/opfs/write-ahead.ts), so what
// the screen shows is what a reload brings back.

export interface DeviceValue<T> {
  /** The value; null until it was read (see `loaded`), or when the check found none. */
  getSnapshot: () => T | null
  loaded: () => boolean
  /** Resolves once the stored value was read (or could not be). */
  ready: Promise<void>
  subscribe: (listener: () => void) => () => void
  /**
   * Applies at once, then saves (null deletes it); resolves once saved. A failed save still
   * applies, for this page. Overlapping calls end at the last one. Never rejects.
   */
  set: (next: T | null) => Promise<void>
}

/**
 * The value under `key`, through `check` (what is stored can be anything: an older version, damage):
 * `check` gets undefined when nothing is stored or it cannot be read.
 */
export function createDeviceValue<T>(
  local: LocalStore,
  key: string,
  check: (stored: unknown) => T | null,
): DeviceValue<T> {
  let value: T | null = null
  let loaded = false
  let changed = false
  const listeners = new Set<() => void>()
  const apply = (next: T | null) => {
    value = next
    for (const listener of [...listeners]) listener()
  }
  const ready = local
    .get<unknown>(key)
    .catch(() => undefined)
    .then((stored) => {
      loaded = true
      // A change made before the read came back wins over what was stored.
      if (!changed) apply(check(stored))
    })
  return {
    getSnapshot: () => value,
    loaded: () => loaded,
    ready,
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    async set(next) {
      changed = true
      loaded = true
      apply(next)
      await (next === null ? local.delete(key) : local.set(key, next)).catch(() => undefined)
    },
  }
}
