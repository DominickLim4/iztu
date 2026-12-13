import type { MountInput, MountManifest, MountSource } from '@/vault/mounts'

/**
 * The mounts kept on this device (content of a class, one day), outside every vault: never in an
 * export, a copy or the trash. Device state, like the recovery store.
 *
 * Every answer describes one version of a mount whole: a read that runs while the mount is
 * replaced sees the old version or the new one, never a mix. Errors: MountError for a mount that
 * is refused (nothing of it kept, the version before left as it was); VaultFsError 'quota' when
 * the device refuses the space, 'unavailable' where there is no such storage, 'io' for the rest.
 */
export interface MountStore extends MountSource {
  /** Sorted by id. */
  list(): Promise<MountManifest[]>
  /** The mount's current version with every file's bytes; null when there is no such mount. */
  read(id: string): Promise<{ manifest: MountManifest; files: Map<string, Uint8Array> } | null>
  /**
   * Keeps `mount` whole in place of the version of the same id, at once, after checking it
   * (checkMount, and no other mount showing a folder of the same name).
   */
  put(mount: MountInput): Promise<MountManifest>
  /** Removes the mount and its files; nothing happens when there is no such mount. */
  remove(id: string): Promise<void>
}
