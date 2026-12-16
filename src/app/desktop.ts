// The desktop app's environment, loaded only by the desktop build: the vault in a folder of the
// computer, and its index kept on the page (the web runs it in a worker over its own storage).
import { createIndexCacheName, createIndexedDbIndexCache } from '@/platform/opfs/index-cache'
import { createTauriPlatform } from '@/platform/tauri/tauri-platform'
import { createIndex } from '@/vault'
import { composeMounts, mountsOrNone } from '@/vault/mounts'
import { lazyMounts } from '@/session/mounted'
import { browserMounts, type AppEnvironment } from './platform'
import { keepStrayDropsInPage } from './stray-drops'

export function createDesktopEnvironment(): AppEnvironment {
  const cache = createIndexedDbIndexCache(createIndexCacheName())
  const platform = createTauriPlatform()
  // The window must never leave the app's page for something dropped on it (see stray-drops).
  keepStrayDropsInPage(window)
  // A build checked by scripts/macos-probe.sh (VITE_STUDY_DOM_PROBE=1) hands its script what it
  // checks; in every other build this is false at build time and nothing of it is left.
  if (import.meta.env.VITE_STUDY_DOM_PROBE === '1') {
    Object.assign(window, {
      __studyDomProbe: {
        platform,
        runner: () => import('@/runner'),
        seed: () => import('@/samples/seed'),
      },
    })
  }
  // The mounts live in the webview's IndexedDB, as in the browser: no folder of the computer.
  const mounts = lazyMounts(browserMounts)
  return {
    platform,
    createIndex: (vault) => {
      const view = composeMounts(vault.fs, mountsOrNone(mounts))
      return createIndex(view, vault.info.vaultId, cache, { mounts: view })
    },
    mounts: browserMounts,
    offline: false,
  }
}
