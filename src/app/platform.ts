import { createOpfsPlatform } from '@/platform/opfs/opfs'
import type { Platform } from '@/platform/types'
import type { MountsLoader, SessionOptions } from '@/session'
import { createIndexClient } from './workers/index-client'

/**
 * What the app runs on: where the vault lives, how its index is made, the mounts of the device
 * (content of a class, read-only) and the offline worker.
 */
export interface AppEnvironment {
  platform: Platform
  createIndex: NonNullable<SessionOptions['createIndex']>
  mounts: MountsLoader
  /** Whether the service worker (offline use and updates of the web app) runs. */
  offline: boolean
}

/** The desktop build (`--mode desktop`) loads its own environment; nothing of it reaches the web. */
export async function createAppEnvironment(): Promise<AppEnvironment> {
  if (import.meta.env.MODE === 'desktop') {
    const { createDesktopEnvironment } = await import('./desktop')
    return createDesktopEnvironment()
  }
  // The web build keeps the vault in the browser's origin private file system.
  const platform = createOpfsPlatform()
  return {
    platform,
    createIndex: (vault) => {
      // The worker opens the folder of the vault this tab has open, by its id: another tab may
      // have made another vault the active one meanwhile. Every vault the session opens comes
      // from this platform's restoreVault, so it always has one.
      const folder = platform.workspaces.folderOf(vault.fs)
      if (folder === null) throw new Error('the vault to index is not one this browser keeps')
      // The worker reads the same mounts (IndexedDB) on its own.
      return createIndexClient({ vaultId: vault.info.vaultId, folder })
    },
    mounts: browserMounts,
    offline: import.meta.env.PROD,
  }
}

/**
 * The mounts of this browser (and of the desktop's webview): IndexedDB, as the index worker reads
 * them. Loaded the first time a screen asks, never with the first page.
 */
export const browserMounts: MountsLoader = () =>
  import('@/platform/mounts/idb-mount-store').then((store) => store.createIndexedDbMountStore())
