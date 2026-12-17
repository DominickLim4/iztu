import {
  createContext,
  use,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  type ComponentType,
  type ReactNode,
} from 'react'
import { useModuleHost, type ModuleHost } from '@/kernel'
import { useOpenVault, useSession, type Session } from '@/session'
import type { PluginRuntime } from './runtime'
import { anyPluginOn, whenIdle } from './boot'

// The plugins' provider, mounted around the shell while a vault is open. Light, in the first load:
// it carries no plugin code. Once the app is idle, and only when a plugin of this vault is on for
// this device, it loads the runtime (./runtime, which brings the host) and starts them. The
// screens of the module (Configurações › Plugins, a plugin's panel) ask for the same runtime when
// they show, whether or not any plugin runs.

export interface PluginsAccess {
  /** The runtime of the open vault, loaded on first call. */
  load: () => Promise<PluginRuntime>
}

const PluginsContext = createContext<PluginsAccess | null>(null)

const LoadedContext = createContext<PluginRuntime | null>(null)

/**
 * The runtime once something loaded it (a plugin on at start, a screen of the module), or null: for
 * what shows plugins only when they run (the block on Início), without loading them.
 */
export function useLoadedRuntime(): PluginRuntime | null {
  return use(LoadedContext)
}

export function usePluginsAccess(): PluginsAccess {
  const access = use(PluginsContext)
  if (access === null) throw new Error('usePluginsAccess outside the plugins provider')
  return access
}

interface Loaded {
  runtime: PluginRuntime
  Watcher: ComponentType<{ runtime: PluginRuntime }>
}

interface Access extends PluginsAccess {
  /** The shell's parts the runtime uses, given (and given again) once rendered. */
  setHost: (host: ModuleHost) => void
  dispose: () => void
}

/** One runtime for the open vault, loaded the first time it is asked for. */
function createAccess(
  session: Session,
  vaultId: string,
  onLoaded: (loaded: Loaded) => void,
): Access {
  let loading: Promise<Loaded> | null = null
  let disposed = false
  let shell: ModuleHost | null = null
  const host = (): ModuleHost => {
    if (shell === null) throw new Error('the plugins runtime was asked for before the shell')
    return shell
  }
  const load = (): Promise<Loaded> => {
    loading ??= import('./runtime').then(
      (code) => {
        const runtime = code.createPluginRuntime({
          vaultId,
          fs: () => session.vaultFs(),
          index: () => session.index(),
          local: host().local,
          announce: (message, tone) => {
            host().announce(message, tone)
          },
          mountAt: (path) => code.mountAtIn(session, path),
          flushPending: (path) => session.flushPending(path),
          device: () => host().device(),
        })
        if (disposed) runtime.dispose()
        return { runtime, Watcher: code.PluginsWatcher }
      },
      (error: unknown) => {
        // Offline before its code was ever fetched: the next ask tries again.
        loading = null
        throw error
      },
    )
    return loading
  }
  return {
    setHost: (next) => {
      shell = next
    },
    load: () =>
      load().then((loaded) => {
        if (!disposed) onLoaded(loaded)
        return loaded.runtime
      }),
    dispose: () => {
      disposed = true
      void loading?.then(
        ({ runtime }) => {
          runtime.dispose()
        },
        () => undefined,
      )
    },
  }
}

export function PluginsProvider({ children }: { children: ReactNode }) {
  const host = useModuleHost()
  const session = useSession()
  const vaultId = useOpenVault().info.vaultId
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const access = useMemo(() => createAccess(session, vaultId, setLoaded), [session, vaultId])
  // Before any effect of the screens inside asks for the runtime.
  useLayoutEffect(() => {
    access.setHost(host)
  }, [access, host])

  useEffect(
    () => () => {
      access.dispose()
      setLoaded(null)
    },
    [access],
  )

  useEffect(() => {
    let alive = true
    const cancel = whenIdle(() => {
      anyPluginOn(host.local, vaultId).then(
        (on) => {
          if (!alive || !on) return
          access.load().then(
            (runtime) => {
              if (alive) runtime.boot()
            },
            () => undefined,
          )
        },
        () => undefined,
      )
    })
    return () => {
      alive = false
      cancel()
    }
  }, [access, host.local, vaultId])

  return (
    <PluginsContext value={access}>
      <LoadedContext value={loaded?.runtime ?? null}>
        {children}
        {loaded === null ? null : <loaded.Watcher runtime={loaded.runtime} />}
      </LoadedContext>
    </PluginsContext>
  )
}
