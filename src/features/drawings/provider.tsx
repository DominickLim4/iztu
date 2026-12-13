import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import { useModuleHost, type Announce } from '@/kernel'
import type { VaultPath } from '@/platform/types'
import { useOpenVault, useSession } from '@/session'
import { attachDrawings, type LoadedDrawings } from './bridge'
import { drawingsLabels as text } from './labels'
import { drawingName } from './places'

// The drawings of the open vault, around the shell: loaded on first use (a drawing shown in a pane,
// "Novo desenho", a note that embeds a drawing, or a drawing change left by a page that closed). The
// feature itself is small; Excalidraw (most of the weight) loads later still, when something is
// actually drawn. Light: the feature's code comes by `import('./index')`.

let modulePromise: Promise<typeof import('./index')> | null = null

function loadDrawingsModule(): Promise<typeof import('./index')> {
  modulePromise ??= import('./index').catch((error: unknown) => {
    modulePromise = null
    throw error
  })
  return modulePromise
}

/** Tries again to adopt changes of a page that just reloaded and still held its lock. */
const RECOVERY_RETRIES_MS = [300, 1500, 5000]
const DRAFT_PREFIX = 'drawing:'

interface Loader {
  ensure: () => Promise<LoadedDrawings>
  getLoaded: () => LoadedDrawings | null
  subscribe: (listener: () => void) => () => void
  /** Saves and closes the drawings of this vault; a later ensure() starts over. */
  close: () => void
}

function createLoader(
  vault: ReturnType<typeof useOpenVault>,
  session: ReturnType<typeof useSession>,
  announce: Announce,
): Loader {
  let pending: Promise<LoadedDrawings> | null = null
  let loaded: LoadedDrawings | null = null
  const listeners = new Set<() => void>()
  const set = (next: LoadedDrawings | null) => {
    loaded = next
    for (const listener of [...listeners]) listener()
  }
  return {
    ensure() {
      if (pending !== null) return pending
      const promise = loadDrawingsModule().then((module) => {
        const runtime = module.createDrawingsRuntime({
          fs: vault.fs,
          recovery: session.recovery(),
          registerPendingWrite: session.registerPendingWrite,
        })
        runtime.onNotice((notice) => {
          const name = drawingName(notice.path)
          if (notice.kind === 'recovered') announce(text.recovered(name), 'positive')
          else announce(text.recoveryNeedsYou(name), 'negative')
        })
        return { module, runtime, previews: module.createDrawingPreviews(vault.fs) }
      })
      pending = promise
      promise.then(
        (result) => {
          if (pending === promise) set(result)
          else {
            result.runtime.dispose()
            result.previews.dispose()
          }
        },
        () => {
          if (pending === promise) pending = null
        },
      )
      return promise
    },
    getLoaded: () => loaded,
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    close() {
      const previous = pending
      pending = null
      if (loaded !== null) set(null)
      void previous?.then(
        (result) => {
          void result.runtime.flushAll().finally(() => {
            result.runtime.dispose()
            result.previews.dispose()
          })
        },
        () => undefined,
      )
    },
  }
}

export interface DrawingsState {
  /** Loads the feature and makes the runtime of the open vault (once). */
  ensure: () => Promise<LoadedDrawings>
  loaded: LoadedDrawings | null
  /** Creates an empty drawing (in drawings/ unless a folder is given) and returns its path. */
  create: (dir?: VaultPath) => Promise<VaultPath>
}

const DrawingsContext = createContext<DrawingsState | null>(null)

export function DrawingsProvider({ children }: { children: ReactNode }) {
  const session = useSession()
  const vault = useOpenVault()
  const { announce } = useModuleHost()
  const loader = useMemo(() => createLoader(vault, session, announce), [vault, session, announce])
  const loaded = useSyncExternalStore(loader.subscribe, loader.getLoaded)
  const ensure = loader.ensure

  // A new vault: the drawings of the previous one are saved and closed.
  useEffect(
    () => () => {
      loader.close()
    },
    [loader],
  )

  // The command, the tree's "Novo desenho aqui" and the notes' previews reach this vault's drawings.
  useEffect(() => attachDrawings({ ensure, announce }), [announce, ensure])

  // Drawing changes left by a page that closed are taken up when the vault opens.
  useEffect(() => {
    const store = session.recovery()
    if (store === null) return
    let cancelled = false
    const isCancelled = () => cancelled
    const check = async () => {
      await store.adoptOrphans().catch(() => [])
      if (isCancelled()) return
      if (!store.keys().some((key) => key.startsWith(DRAFT_PREFIX))) return
      const { runtime } = await ensure()
      if (!isCancelled()) await runtime.recover()
    }
    void check()
    const timers = RECOVERY_RETRIES_MS.map((ms) =>
      setTimeout(() => {
        void check()
      }, ms),
    )
    return () => {
      cancelled = true
      for (const timer of timers) clearTimeout(timer)
    }
  }, [ensure, session])

  const state = useMemo<DrawingsState>(
    () => ({
      ensure,
      loaded,
      create: async (dir?: VaultPath) => (await ensure()).runtime.create(dir),
    }),
    [ensure, loaded],
  )
  return <DrawingsContext value={state}>{children}</DrawingsContext>
}

/** The open vault's drawings, for the screen. */
export function useDrawings(): DrawingsState {
  const state = useContext(DrawingsContext)
  if (state === null) throw new Error('useDrawings needs the DrawingsProvider above it')
  return state
}
