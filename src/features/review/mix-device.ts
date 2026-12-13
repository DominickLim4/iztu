import { useMemo, useSyncExternalStore } from 'react'
import type { LocalStore } from '@/platform/types'

// "Misturar assuntos" of Revisão on this device (never in the vault; off by default), for every
// vault of the device: read once, checked, then saved and only then changed, so what the screen
// shows is what a reload brings back.

/** True or absent; for every vault of this device. */
export const REVIEW_MIX_KEY = 'review-mix'

interface MixStore {
  /** null until it was read. */
  get: () => boolean | null
  subscribe: (listener: () => void) => () => void
  /** Saves, then applies (a failed save still applies, for this page); the last call wins. */
  set: (on: boolean) => Promise<void>
}

function createMixStore(local: LocalStore): MixStore {
  let value: boolean | null = null
  let changed = false
  /** The change asked for last; only it applies once saved. */
  let wanted: { on: boolean } | null = null
  const listeners = new Set<() => void>()
  const apply = (next: boolean) => {
    value = next
    for (const listener of [...listeners]) listener()
  }
  void local
    .get<unknown>(REVIEW_MIX_KEY)
    .catch(() => undefined)
    .then((stored) => {
      // A change made before the read came back wins over what was stored.
      if (!changed) apply(stored === true)
    })
  return {
    get: () => value,
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    async set(on) {
      changed = true
      const asked = { on }
      wanted = asked
      await local.set(REVIEW_MIX_KEY, on).catch(() => undefined)
      if (wanted === asked) apply(on)
    },
  }
}

const stores = new WeakMap<LocalStore, MixStore>()

function mixStore(local: LocalStore): MixStore {
  let store = stores.get(local)
  if (store === undefined) {
    store = createMixStore(local)
    stores.set(local, store)
  }
  return store
}

/** The switch on this device; undefined until it was read, so it never shows a value it does not have. */
export function useReviewMix(
  local: LocalStore,
): { on: boolean; onChange: (on: boolean) => void } | undefined {
  const store = mixStore(local)
  const on = useSyncExternalStore(store.subscribe, store.get)
  return useMemo(
    () =>
      on === null
        ? undefined
        : {
            on,
            onChange: (next: boolean) => {
              void store.set(next)
            },
          },
    [on, store],
  )
}
