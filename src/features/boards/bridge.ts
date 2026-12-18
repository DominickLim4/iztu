import type { Announce } from '@/kernel'
import type { RecoveryStore, VaultFS, VaultPath } from '@/platform/types'
import type { BoardsRuntime } from './runtime'
import type { loadBoards } from './load'

// The open vault's boards, as every part of Quadros reaches them: the provider attaches the vault
// while it is mounted; the command, the tree's "Novo quadro aqui" and the screens wait for it and
// load the boards' code (./index) the first time one is needed. Light: the runtime is only a type
// here.

export interface BoardsVault {
  fs: VaultFS
  /** This page's recovery store for the vault; null where there is none. */
  recovery: RecoveryStore | null
  registerPendingWrite: (path: VaultPath, flush: () => Promise<boolean>) => () => void
  announce: Announce
}

interface Attached {
  vault: BoardsVault
  load: typeof loadBoards
  pending: Promise<BoardsRuntime> | null
  runtime: BoardsRuntime | null
}

let attached: Attached | null = null
let waiting: (() => void)[] = []
const listeners = new Set<() => void>()

function changed(): void {
  for (const listener of [...listeners]) listener()
}

/** The vault's boards, until the returned function is called (a new vault, the shell gone). */
export function attachBoards(vault: BoardsVault, load: typeof loadBoards): () => void {
  const mine: Attached = { vault, load, pending: null, runtime: null }
  attached = mine
  const called = waiting
  waiting = []
  for (const resolve of called) resolve()
  changed()
  return () => {
    if (attached === mine) {
      attached = null
      changed()
    }
    // What is unsaved is saved before the boards of that vault close.
    void mine.pending?.then(
      (runtime) =>
        runtime.flushAll().finally(() => {
          runtime.dispose()
        }),
      () => undefined,
    )
  }
}

/** The runtime of the open vault: its code loaded and made once, when a vault is attached. */
export async function ensureBoards(): Promise<BoardsRuntime> {
  while (attached === null) {
    await new Promise<void>((resolve) => {
      waiting.push(resolve)
    })
  }
  const mine = attached
  mine.pending ??= mine.load().then(
    (module) => {
      const runtime = module.startBoards(mine.vault)
      mine.runtime = runtime
      if (attached === mine) changed()
      return runtime
    },
    (error: unknown) => {
      mine.pending = null
      throw error
    },
  )
  return mine.pending
}

/** The open vault's runtime once made; null before (for useSyncExternalStore). */
export function loadedBoards(): BoardsRuntime | null {
  return attached?.runtime ?? null
}

export function subscribeBoards(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Creates an empty board (in boards/ unless a folder is given) and gives its path. */
export async function createBoardIn(dir: VaultPath | null): Promise<VaultPath> {
  return (await ensureBoards()).create(dir)
}

/** Says it on the status line of the open vault's app (nothing while no vault is attached). */
export function announceBoards(message: string, tone: 'positive' | 'negative'): void {
  attached?.vault.announce(message, tone)
}
