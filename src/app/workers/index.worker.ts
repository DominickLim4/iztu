// Dedicated worker that keeps the vault index: its own OPFS adapter on the page's vault, the
// device's mounts (content of a class, read-only) shown inside it, the IndexedDB cache, and the
// index core, served to the page by index-host.
import { createIndexCacheName, createIndexedDbIndexCache } from '@/platform/opfs/index-cache'
import { openOpfsVault } from '@/platform/opfs/opfs'
import { createIndexedDbMountStore, createMountStoreName } from '@/platform/mounts/idb-mount-store'
import { VaultFsError } from '@/platform/types'
import { createIndex, openVault } from '@/vault'
import { composeMounts, mountsOrNone } from '@/vault/mounts'
import { serveIndex } from './index-host'

serveIndex(globalThis, async ({ vaultId, folder, namespace }) => {
  // The folder the page has open, by its id: not the active pointer (another tab may have switched
  // vaults meanwhile), and nothing collected (that is the page's restore). A folder that is gone
  // fails here, without falling back to another vault.
  const fs = await openOpfsVault(folder, namespace === undefined ? {} : { namespace })
  const opened = await openVault(fs)
  if (opened.status !== 'ok' || opened.vault.info.vaultId !== vaultId) {
    throw new VaultFsError('unavailable', undefined, {
      detail: 'the vault in that folder is not the one the index was asked for',
    })
  }
  // The same mounts the page shows (one database per origin, heard across tabs and this worker).
  const mounts = mountsOrNone(
    createIndexedDbMountStore({ databaseName: createMountStoreName(namespace) }),
  )
  const view = composeMounts(fs, mounts)
  return createIndex(view, vaultId, createIndexedDbIndexCache(createIndexCacheName(namespace)), {
    mounts: view,
  })
})
