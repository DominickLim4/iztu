import { ulid } from 'ulid'
import { ChangeListeners } from '@/platform/change-listeners'
import { decodeText, encodeData } from '@/platform/text'
import {
  VaultFsError,
  type AppUpdates,
  type BackupFolders,
  type DesktopShell,
  type Entry,
  type LocalStore,
  type Platform,
  type RecoveryStore,
  type StagedVault,
  type Stat,
  type VaultFS,
  type VaultPath,
  type WriteOptions,
} from '@/platform/types'
import {
  EMPTY_REGISTRY,
  needsVaultId,
  parseRegistry,
  readVaultId,
  replaceInRegistry,
  sameRegistry,
  serializeRegistry,
  settleRegistry,
  sparedFolders,
  type RegistryRead,
} from '@/platform/vault-registry'
import { normalizeNewPath, normalizePath, pathKey } from '@/vault/paths'
import { createMemoryVaultFolders as foldersOver, type MemoryVaultFolders } from './vault-folders'

export {
  createMemoryBackupFolder,
  createMemoryBackupFolders,
  type MemoryBackupFolder,
  type MemoryBackupFolders,
} from './backup-folders'
export type { MemoryVaultFolders } from './vault-folders'
export {
  createMemoryMountDevice,
  createMemoryMountStore,
  type MemoryMountDevice,
} from '@/platform/mounts/memory-mount-store'

export interface MemoryOptions {
  /** Clock used for mtimes; tests freeze it to prove writes still get distinct stats. */
  now?: () => number
  /** Recovery storage shared with other platforms, as the tabs of one browser share it. */
  recoveryDevice?: MemoryRecoveryDevice
  /** Vault storage shared with other platforms, as the tabs of one browser share it. */
  vaultStorage?: MemoryVaultStorage
  /** Folders for automatic copies; without them the platform cannot write to a folder. */
  backupFolders?: BackupFolders
  /** The vault as a folder of a pretend computer (the desktop flows); without it, kept here. */
  vaultFolders?: MemoryVaultFolders
  /** New versions of a pretend installed app (the desktop flows); without them, none. */
  updates?: AppUpdates
  /** The window of a pretend installed app (the desktop flows); without it, a browser's. */
  desktop?: DesktopShell
}

type MemoryNode = { kind: 'file'; bytes: Uint8Array<ArrayBuffer>; mtime: number } | { kind: 'dir' }

const directoryStat: Stat = { size: 0, mtime: 0 }

function run<T>(operation: () => T): Promise<T> {
  return new Promise((resolve) => {
    resolve(operation())
  })
}

function ancestors(path: VaultPath): VaultPath[] {
  const parts = path.split('/')
  return parts.slice(0, -1).map((_, index) => parts.slice(0, index + 1).join('/'))
}

function isWithin(path: VaultPath, dir: VaultPath): boolean {
  return dir === '' || path === dir || path.startsWith(`${dir}/`)
}

/** The contents of one vault. Handles (MemoryVaultFS) share it, like tabs share a browser vault. */
class MemoryVault {
  readonly nodes = new Map<VaultPath, MemoryNode>()
  /** pathKey -> exact path, to refuse names that differ only by case or Unicode form. */
  readonly keys = new Map<string, VaultPath>()
  readonly listeners = new ChangeListeners()
  version = 0
  retired = false

  constructor(readonly now: () => number) {}

  assertLive(): void {
    if (this.retired) throw new VaultFsError('unavailable', undefined, { detail: 'vault replaced' })
  }

  node(path: VaultPath): MemoryNode | undefined {
    return path === '' ? { kind: 'dir' } : this.nodes.get(path)
  }

  /** Throws unless `path` could be created: no file in the way, no case-insensitive twin. */
  assertCreatable(path: VaultPath, movingFrom?: VaultPath): void {
    for (const dir of ancestors(path)) {
      const node = this.nodes.get(dir)
      if (node?.kind === 'file')
        throw new VaultFsError('exists', dir, { detail: 'a file is in the way' })
      if (node === undefined) this.assertNoTwin(dir, movingFrom)
    }
    if (this.nodes.has(path)) throw new VaultFsError('exists', path)
    this.assertNoTwin(path, movingFrom)
  }

  private assertNoTwin(path: VaultPath, movingFrom?: VaultPath): void {
    const twin = this.keys.get(pathKey(path))
    if (twin !== undefined && twin !== path && twin !== movingFrom) {
      throw new VaultFsError('exists', path, { detail: `"${twin}" differs only by case` })
    }
  }

  set(path: VaultPath, node: MemoryNode): void {
    for (const dir of ancestors(path)) {
      if (!this.nodes.has(dir)) this.setNode(dir, { kind: 'dir' })
    }
    this.setNode(path, node)
  }

  private setNode(path: VaultPath, node: MemoryNode): void {
    this.nodes.set(path, node)
    this.keys.set(pathKey(path), path)
  }

  deleteSubtree(path: VaultPath): [VaultPath, MemoryNode][] {
    const removed = [...this.nodes].filter(([nodePath]) => isWithin(nodePath, path))
    for (const [nodePath] of removed) {
      this.nodes.delete(nodePath)
      this.keys.delete(pathKey(nodePath))
    }
    return removed
  }

  changed(paths: VaultPath[]): void {
    this.version += 1
    this.listeners.emit(paths)
  }

  retire(): void {
    this.retired = true
    this.listeners.emit([''])
  }
}

/** A checked path; `fresh` for something new (a write, a move's target), which takes fewer names. */
function toPath(input: VaultPath, allowRoot: boolean, fresh = false): VaultPath {
  const path = fresh ? normalizeNewPath(input) : normalizePath(input)
  if (path === '' && !allowRoot) {
    throw new VaultFsError('invalid-path', input, { detail: 'the vault root itself' })
  }
  return path
}

function sameStat(a: Stat, b: Stat): boolean {
  return a.size === b.size && a.mtime === b.mtime
}

class MemoryVaultFS implements VaultFS {
  constructor(private readonly vault: MemoryVault) {}

  list(dir: VaultPath, opts?: { recursive?: boolean }): Promise<Entry[]> {
    return run(() => {
      const path = toPath(dir, true)
      this.vault.assertLive()
      if (this.vault.node(path)?.kind !== 'dir') throw new VaultFsError('not-found', path)
      const depth = path === '' ? 1 : path.split('/').length + 1
      const entries: Entry[] = []
      for (const [nodePath, node] of this.vault.nodes) {
        if (nodePath === path || !isWithin(nodePath, path)) continue
        if (opts?.recursive !== true && nodePath.split('/').length !== depth) continue
        entries.push(
          node.kind === 'file'
            ? { path: nodePath, kind: 'file', size: node.bytes.length, mtime: node.mtime }
            : { path: nodePath, kind: 'dir', ...directoryStat },
        )
      }
      return entries.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
    })
  }

  stat(path: VaultPath): Promise<Stat | null> {
    return run(() => {
      const normalized = toPath(path, true)
      this.vault.assertLive()
      const node = this.vault.node(normalized)
      if (node === undefined) return null
      return node.kind === 'file' ? { size: node.bytes.length, mtime: node.mtime } : directoryStat
    })
  }

  async readText(path: VaultPath): Promise<{ text: string; stat: Stat }> {
    const { bytes, stat } = await this.readBytes(path)
    return { text: decodeText(bytes, normalizePath(path)), stat }
  }

  readBytes(path: VaultPath): Promise<{ bytes: Uint8Array; stat: Stat }> {
    return run(() => {
      const normalized = toPath(path, false)
      this.vault.assertLive()
      const node = this.vault.node(normalized)
      if (node?.kind !== 'file') throw new VaultFsError('not-found', normalized)
      return { bytes: node.bytes.slice(), stat: { size: node.bytes.length, mtime: node.mtime } }
    })
  }

  write(path: VaultPath, data: string | Uint8Array, opts?: WriteOptions): Promise<Stat> {
    return run(() => {
      const normalized = toPath(path, false, true)
      this.vault.assertLive()
      const existing = this.vault.nodes.get(normalized)
      if (existing?.kind === 'dir')
        throw new VaultFsError('exists', normalized, { detail: 'a folder' })
      if (existing === undefined) this.vault.assertCreatable(normalized)

      const expected = opts?.ifUnchanged
      if (expected === null && existing !== undefined) throw new VaultFsError('exists', normalized)
      if (expected != null) {
        const current = existing && { size: existing.bytes.length, mtime: existing.mtime }
        if (current === undefined || !sameStat(current, expected)) {
          throw new VaultFsError('changed', normalized)
        }
      }

      const bytes = encodeData(data)
      // Strictly increasing per file, so a stat once seen never comes back after a later write.
      const mtime = existing ? Math.max(this.vault.now(), existing.mtime + 1) : this.vault.now()
      this.vault.set(normalized, { kind: 'file', bytes, mtime })
      this.vault.changed([normalized])
      return { size: bytes.length, mtime }
    })
  }

  rename(from: VaultPath, to: VaultPath): Promise<void> {
    return run(() => {
      const source = toPath(from, false)
      const target = toPath(to, false, true)
      this.vault.assertLive()
      if (this.vault.nodes.get(source) === undefined) throw new VaultFsError('not-found', source)
      if (source === target) return
      if (pathKey(target).startsWith(`${pathKey(source)}/`)) {
        throw new VaultFsError('invalid-path', target, {
          detail: 'a folder cannot move into itself',
        })
      }
      this.vault.assertCreatable(target, source)

      const moved = this.vault.deleteSubtree(source)
      for (const [nodePath, node] of moved) {
        this.vault.set(target + nodePath.slice(source.length), node)
      }
      this.vault.changed([source, target])
    })
  }

  remove(path: VaultPath): Promise<void> {
    return run(() => {
      const normalized = toPath(path, false)
      this.vault.assertLive()
      if (!this.vault.nodes.has(normalized)) throw new VaultFsError('not-found', normalized)
      this.vault.deleteSubtree(normalized)
      this.vault.changed([normalized])
    })
  }

  watch(onChange: (paths: VaultPath[]) => void): () => void {
    return this.vault.listeners.add(onChange)
  }
}

export function createMemoryVaultFS(options: MemoryOptions = {}): VaultFS {
  return new MemoryVaultFS(new MemoryVault(options.now ?? Date.now))
}

/** The folders of a pretend computer, each a memory vault; see MemoryVaultFolders. */
export function createMemoryVaultFolders(): MemoryVaultFolders {
  return foldersOver(() => createMemoryVaultFS())
}

class MemoryLocalStore implements LocalStore {
  private readonly values = new Map<string, unknown>()

  get<T>(key: string): Promise<T | undefined> {
    return run(() => structuredClone(this.values.get(key)) as T | undefined)
  }

  set(key: string, value: unknown): Promise<void> {
    return run(() => {
      this.values.set(key, structuredClone(value))
    })
  }

  delete(key: string): Promise<void> {
    return run(() => {
      this.values.delete(key)
    })
  }
}

/** One page of a device: its recovery stores, and closing it as closing a tab would. */
export interface MemoryRecoveryPage {
  recovery(vaultId: string): RecoveryStore
  /** The page goes away; its entries stay for another page to adopt. */
  close(): Promise<void>
}

/** Recovery storage shared by the pages of one device, as localStorage is by a browser's tabs. */
export interface MemoryRecoveryDevice {
  openPage(): MemoryRecoveryPage
}

interface RecoveryEntry {
  vaultId: string
  page: number
  key: string
  value: string
}

export function createMemoryRecoveryDevice(): MemoryRecoveryDevice {
  const entries: RecoveryEntry[] = []
  const livePages = new Set<number>()
  let nextPage = 1

  const find = (vaultId: string, page: number, key: string) =>
    entries.findIndex(
      (entry) => entry.vaultId === vaultId && entry.page === page && entry.key === key,
    )

  function storeFor(page: number, vaultId: string): RecoveryStore {
    const own = () => entries.filter((entry) => entry.vaultId === vaultId && entry.page === page)
    return {
      keys: () => own().map((entry) => entry.key),
      get: (key) => own().find((entry) => entry.key === key)?.value ?? null,
      set(key, value) {
        const index = find(vaultId, page, key)
        if (index === -1) entries.push({ vaultId, page, key, value })
        else entries.splice(index, 1, { vaultId, page, key, value })
      },
      remove(key) {
        const index = find(vaultId, page, key)
        if (index !== -1) entries.splice(index, 1)
      },
      adoptOrphans: () =>
        run(() => {
          const adopted: string[] = []
          for (const entry of entries) {
            if (entry.vaultId !== vaultId || livePages.has(entry.page)) continue
            let key = entry.key
            for (let number = 2; find(vaultId, page, key) !== -1; number++) {
              key = `${entry.key} (${String(number)})`
            }
            entry.page = page
            entry.key = key
            adopted.push(key)
          }
          return adopted
        }),
    }
  }

  return {
    openPage() {
      const page = nextPage++
      livePages.add(page)
      const stores = new Map<string, RecoveryStore>()
      return {
        recovery(vaultId) {
          let store = stores.get(vaultId)
          if (store === undefined) {
            store = storeFor(page, vaultId)
            stores.set(vaultId, store)
          }
          return store
        },
        close: () =>
          run(() => {
            livePages.delete(page)
          }),
      }
    },
  }
}

/**
 * The vaults of one pretend browser origin, shared by the platforms (tabs) given it: the vault
 * folders, the active pointer and the registry of the vaults kept, as the browser adapter keeps
 * them, so the same contract holds for both. The methods are what a test sees of the storage.
 */
export class MemoryVaultStorage {
  /** Vault folders by id. A staged vault joins them only when committed. */
  readonly vaults = new Map<string, MemoryVault>()
  active: string | null = null
  registry: string | null = null
  private queue: Promise<unknown> = Promise.resolve()

  constructor(readonly now: () => number = Date.now) {}

  /** One task at a time, as the browser runs them under the pointer lock. */
  exclusive<T>(task: () => Promise<T> | T): Promise<T> {
    const result = this.queue.then(task)
    this.queue = result.catch(() => undefined)
    return result
  }

  /** The active vault id, creating an empty vault on first use. */
  ensureActive(): string {
    if (this.active !== null) return this.active
    const id = ulid()
    this.vaults.set(id, new MemoryVault(this.now))
    this.active = id
    return id
  }

  vault(id: string): MemoryVault {
    const vault = this.vaults.get(id)
    if (vault === undefined) {
      throw new VaultFsError('io', undefined, { detail: 'the active vault folder is missing' })
    }
    return vault
  }

  readRegistryState(): RegistryRead {
    return this.registry === null ? { status: 'absent' } : parseRegistry(this.registry)
  }

  /** Removes a vault folder; its handles stop answering. */
  removeVault(id: string): void {
    const vault = this.vaults.get(id)
    if (vault === undefined) return
    this.vaults.delete(id)
    vault.retire()
  }

  folders(): Promise<string[]> {
    return run(() => [...this.vaults.keys()].sort())
  }

  pointer(): Promise<string | null> {
    return run(() => this.active)
  }

  readRegistry(): Promise<string | null> {
    return run(() => this.registry)
  }

  writeRegistry(text: string | null): Promise<void> {
    return run(() => {
      this.registry = text
    })
  }

  plantFolder(): Promise<string> {
    return run(() => {
      const id = ulid()
      const vault = new MemoryVault(this.now)
      vault.set('kept.md', { kind: 'file', bytes: new TextEncoder().encode('kept'), mtime: 1 })
      this.vaults.set(id, vault)
      return id
    })
  }
}

export function createMemoryVaultStorage(now?: () => number): MemoryVaultStorage {
  return new MemoryVaultStorage(now)
}

/**
 * The browser adapter's restore, on memory: lists the active vault in the registry and collects
 * the folders it does not list. A registry that does not read well collects nothing and stays as
 * it is; see OpfsStore.keepRegistered for the reasons, which are the same.
 */
async function restoreMemory(storage: MemoryVaultStorage): Promise<VaultFS> {
  return storage.exclusive(async () => {
    const id = storage.ensureActive()
    const fs = new MemoryVaultFS(storage.vault(id))
    const read = storage.readRegistryState()
    if (read.status === 'unreadable') return fs
    const base = read.status === 'ok' ? read.registry : EMPTY_REGISTRY
    const vaultId = needsVaultId(base, id) ? await readVaultId(fs) : null
    const next = settleRegistry(base, id, new Set(storage.vaults.keys()), vaultId, storage.now())
    if (read.status !== 'ok' || !sameRegistry(next, read.registry)) {
      storage.registry = serializeRegistry(next)
    }
    if (read.status === 'blank') return fs
    const spared = sparedFolders(next, id)
    for (const folder of [...storage.vaults.keys()]) {
      if (!spared.has(folder)) storage.removeVault(folder)
    }
    return fs
  })
}

/** A platform whose vault lives only as long as the page: for tests and demonstrations. */
export function createMemoryPlatform(options: MemoryOptions = {}): Platform {
  const now = options.now ?? Date.now
  const storage = options.vaultStorage ?? new MemoryVaultStorage(now)
  const recoveryPage = (options.recoveryDevice ?? createMemoryRecoveryDevice()).openPage()

  function stage(): StagedVault {
    const baseId = storage.ensureActive()
    const base = storage.vault(baseId)
    const baseVersion = base.version
    const id = ulid()
    const vault = new MemoryVault(now)
    const fs = new MemoryVaultFS(vault)
    let state: 'staging' | 'committed' | 'discarded' = 'staging'
    return {
      fs,
      commit: async () => {
        if (state === 'committed') return
        if (state === 'discarded') {
          throw new VaultFsError('unavailable', undefined, { detail: 'staged vault discarded' })
        }
        const toVaultId = await readVaultId(fs)
        await storage.exclusive(() => {
          if (state === 'committed') return
          if (state === 'discarded') {
            throw new VaultFsError('unavailable', undefined, { detail: 'staged vault discarded' })
          }
          if (storage.active !== baseId || base.version !== baseVersion) {
            throw new VaultFsError('changed', undefined, { detail: 'the active vault changed' })
          }
          const read = storage.readRegistryState()
          if (read.status !== 'unreadable') {
            const settled = settleRegistry(
              read.status === 'ok' ? read.registry : EMPTY_REGISTRY,
              baseId,
              new Set(storage.vaults.keys()),
              null,
              now(),
            )
            // In memory the switch cannot stop halfway, so the registry goes straight to `after`.
            const { after } = replaceInRegistry(settled, baseId, id, toVaultId, now())
            storage.vaults.set(id, vault)
            storage.active = id
            storage.registry = serializeRegistry(after)
          } else {
            // Unreadable: left as it is. The old vault still goes, as the person asked.
            storage.vaults.set(id, vault)
            storage.active = id
          }
          state = 'committed'
          storage.removeVault(baseId)
        })
      },
      discard: () =>
        run(() => {
          if (state !== 'staging') return
          state = 'discarded'
          vault.retire()
        }),
    }
  }

  return {
    kind: 'memory',
    local: new MemoryLocalStore(),
    backupFolders: options.backupFolders ?? null,
    vaultFolders: options.vaultFolders ?? null,
    updates: options.updates ?? null,
    desktop: options.desktop ?? null,
    restoreVault: () =>
      options.vaultFolders === undefined ? restoreMemory(storage) : options.vaultFolders.restore(),
    stageVault: () => run(stage),
    recovery: (vaultId) => recoveryPage.recovery(vaultId),
    storage: {
      persisted: () => Promise.resolve(false),
      requestPersist: () => Promise.resolve(false),
      estimate: () => Promise.resolve(null),
    },
  }
}
