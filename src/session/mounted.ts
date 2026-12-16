import { useMemo } from 'react'
import type { VaultFS } from '@/platform/types'
import {
  NO_MOUNTS,
  composeMounts,
  mountsOrNone,
  type MountSource,
  type MountedVaultFS,
} from '@/vault/mounts'
import { useOpenVault, useSession } from './react'
import type { MountsLoader, Session, SessionMounts } from './session'

// The device's mounts (content of a class, read-only) and the open vault with them shown inside
// it, for the notes' runtime, the reading screens of Cursos and Questões and Configurações. Apart
// from the session's barrel: this code loads only with the screens that show mounts, never in the
// first load. Everything else (exporting, copying, the trash, the log, the profile) keeps the vault
// itself (Session.vaultFs).

const NONE: SessionMounts = { ...NO_MOUNTS, remove: () => Promise.resolve() }

/**
 * The store `load` gives, loaded the first time it is asked: a store that fails to load is tried
 * again on the next call, and a watch asked before it loads starts once it has.
 */
export function lazyMounts(load: MountsLoader): SessionMounts {
  let loading: Promise<SessionMounts> | null = null
  const store = (): Promise<SessionMounts> => {
    if (loading !== null) return loading
    const pending = load()
    loading = pending
    pending.catch(() => {
      if (loading === pending) loading = null
    })
    return pending
  }
  return {
    list: () => store().then((mounts) => mounts.list()),
    readFile: (id, path) => store().then((mounts) => mounts.readFile(id, path)),
    remove: (id) => store().then((mounts) => mounts.remove(id)),
    watch(onChange) {
      let stop: (() => void) | null = null
      let stopped = false
      store().then(
        (mounts) => {
          if (!stopped) stop = mounts.watch(onChange)
        },
        () => undefined,
      )
      return () => {
        stopped = true
        stop?.()
      }
    },
  }
}

const stores = new WeakMap<MountsLoader, SessionMounts>()

/** The device's mounts of `session`, one handle per store; none without a store. */
export function deviceMounts(session: Pick<Session, 'mounts'>): SessionMounts {
  const load = session.mounts()
  if (load === null) return NONE
  let mounts = stores.get(load)
  if (mounts === undefined) {
    mounts = lazyMounts(load)
    stores.set(load, mounts)
  }
  return mounts
}

const views = new WeakMap<VaultFS, { mounts: MountSource; view: MountedVaultFS }>()

/**
 * `fs` with `session`'s mounts shown inside it: reading shows both, writing reaches the vault
 * only (a change under a mounted path fails with VaultFsError 'read-only'). A mount store that
 * cannot answer shows no mounts. One view per vault handle, so every screen shares it.
 */
export function mountedView(session: Pick<Session, 'mounts'>, fs: VaultFS): MountedVaultFS {
  const mounts = deviceMounts(session)
  const known = views.get(fs)
  if (known?.mounts === mounts) return known.view
  const view = composeMounts(fs, mountsOrNone(mounts))
  views.set(fs, { mounts, view })
  return view
}

/** The open vault with the mounts shown inside it; null unless a vault is ready. */
export function mountedFs(session: Pick<Session, 'mounts' | 'vaultFs'>): MountedVaultFS | null {
  const fs = session.vaultFs()
  return fs === null ? null : mountedView(session, fs)
}

/** The open vault (see useOpenVault) with the mounts shown inside it. */
export function useMountedFs(): MountedVaultFS {
  const session = useSession()
  const vault = useOpenVault()
  return useMemo(() => mountedView(session, vault.fs), [session, vault])
}
