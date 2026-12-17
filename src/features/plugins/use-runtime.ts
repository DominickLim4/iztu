import { useEffect, useState, useSyncExternalStore } from 'react'
import { useLoadedRuntime, usePluginsAccess } from './provider'
import type { PluginRuntime, RuntimeSnapshot } from './runtime'

// The runtime of the open vault for a screen of the module: loaded when the screen shows (its code
// is here already: the screen came with it), then followed as it changes.

export type RuntimeLoad =
  { status: 'loading' } | { status: 'failed' } | { status: 'ready'; runtime: PluginRuntime }

export function useRuntime(): RuntimeLoad {
  const access = usePluginsAccess()
  // Loaded already (by Configurações, or a plugin on at start): the screen has its title from its
  // first draw, so the keyboard the app gives a new screen's title finds it.
  const ready = useLoadedRuntime()
  const [load, setLoad] = useState<RuntimeLoad>(() =>
    ready === null ? { status: 'loading' } : { status: 'ready', runtime: ready },
  )
  useEffect(() => {
    let alive = true
    access.load().then(
      (runtime) => {
        if (alive) setLoad({ status: 'ready', runtime })
      },
      () => {
        if (alive) setLoad({ status: 'failed' })
      },
    )
    return () => {
      alive = false
    }
  }, [access])
  return load
}

const NONE = () => () => undefined

export function useRuntimeSnapshot(runtime: PluginRuntime): RuntimeSnapshot {
  return useSyncExternalStore(runtime.subscribe, runtime.getSnapshot, runtime.getSnapshot)
}

export function usePanelTree(runtime: PluginRuntime | null, id: string | null) {
  return useSyncExternalStore(runtime?.subscribePanels ?? NONE, () =>
    runtime === null || id === null ? null : runtime.panel(id),
  )
}
