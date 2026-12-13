import { ChangeListeners } from '@/platform/change-listeners'
import {
  checkMount,
  MOUNT_LIMITS,
  MountError,
  mountFolderKey,
  type MountLimits,
  type MountManifest,
} from '@/vault/mounts'
import type { MountStore } from './mount-store'

interface StoredMount {
  manifest: MountManifest
  files: ReadonlyMap<string, Uint8Array>
}

/** The mounts of one pretend device: the handles opened on it share them, as tabs do. */
export interface MemoryMountDevice {
  readonly mounts: Map<string, StoredMount>
  readonly listeners: ChangeListeners
}

export function createMemoryMountDevice(): MemoryMountDevice {
  return { mounts: new Map(), listeners: new ChangeListeners() }
}

export interface MemoryMountStoreOptions {
  device?: MemoryMountDevice
  limits?: MountLimits
  /** Clock for storedAt; tests stop it to prove each version still gets its own. */
  now?: () => number
}

function run<T>(operation: () => T): Promise<T> {
  return new Promise((resolve) => {
    resolve(operation())
  })
}

/** Mounts that live as long as the page: for tests and the memory platform. */
export function createMemoryMountStore(options: MemoryMountStoreOptions = {}): MountStore {
  const device = options.device ?? createMemoryMountDevice()
  const limits = options.limits ?? MOUNT_LIMITS
  const now = options.now ?? Date.now

  return {
    list: () =>
      run(() =>
        [...device.mounts.values()]
          .map((mount) => mount.manifest)
          .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)),
      ),

    read: (id) =>
      run(() => {
        const mount = device.mounts.get(id)
        if (mount === undefined) return null
        const files = new Map([...mount.files].map(([path, bytes]) => [path, bytes.slice()]))
        return { manifest: mount.manifest, files }
      }),

    readFile: (id, path) =>
      run(() => {
        const mount = device.mounts.get(id)
        const bytes = mount?.files.get(path)
        if (mount === undefined || bytes === undefined) return null
        return { bytes: bytes.slice(), storedAt: mount.manifest.storedAt }
      }),

    put: (input) =>
      run(() => {
        const checked = checkMount(input, limits)
        const key = mountFolderKey(checked.folder)
        for (const other of device.mounts.values()) {
          if (other.manifest.id !== checked.id && mountFolderKey(other.manifest.folder) === key) {
            throw new MountError({
              kind: 'folder-taken',
              folder: input.folder,
              by: other.manifest.id,
            })
          }
        }
        const before = device.mounts.get(checked.id)?.manifest.storedAt
        const manifest: MountManifest = Object.freeze({
          id: checked.id,
          origin: checked.origin,
          publication: checked.publication,
          folder: checked.folder,
          storedAt: before === undefined ? now() : Math.max(now(), before + 1),
          files: Object.freeze(
            checked.files.map((file) =>
              Object.freeze({ path: file.path, size: file.bytes.byteLength }),
            ),
          ),
        })
        // One assignment: a reader sees the version before or this one, whole.
        device.mounts.set(checked.id, {
          manifest,
          files: new Map(checked.files.map((file) => [file.path, file.bytes])),
        })
        device.listeners.emit([checked.id])
        return manifest
      }),

    remove: (id) =>
      run(() => {
        if (device.mounts.delete(id)) device.listeners.emit([id])
      }),

    watch: (onChange) => device.listeners.add(onChange),
  }
}
