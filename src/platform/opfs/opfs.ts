import { ulid } from 'ulid'
import { z } from 'zod'
import { ChangeListeners } from '@/platform/change-listeners'
import { decodeText, encodeData } from '@/platform/text'
import {
  VaultFsError,
  WorkspacesError,
  type Entry,
  type KeptVault,
  type Platform,
  type StagedVault,
  type Stat,
  type VaultFS,
  type VaultPath,
  type Workspaces,
  type WriteOptions,
} from '@/platform/types'
import { isValidName, normalizeNewPath, normalizePath, pathKey } from '@/vault/paths'
import { createVault } from '@/vault/vault'
import {
  addToRegistry,
  EMPTY_REGISTRY,
  keptWithVaultId,
  needsVaultId,
  parseRegistry,
  readVaultId,
  readVaultInfo,
  removeFromRegistry,
  replaceInRegistry,
  sameRegistry,
  serializeRegistry,
  settleRegistry,
  sparedFolders,
  type RegistryRead,
  type VaultRegistry,
} from '@/platform/vault-registry'
import {
  changedWhileReading,
  explainWriteFailure,
  isMissingError,
  isNotFoundError,
  toUnavailable,
  toVaultFsError,
} from './errors'
import { createFsAccessBackupFolders } from '@/platform/fs-access/backup-folders'
import { createIndexedDbLocalStore } from './local-store'
import { createWebRecoveryPage, type WebRecoveryPage } from './recovery-store'
import { holdLock, ifLockFree, withLock, withLocks, type LockMode, type LockRequest } from './locks'

// Layout inside the origin private file system:
//   <namespace>/current          id of the active vault (written atomically, so switching is one step)
//   <namespace>/vaults.json      the registry of the vault folders kept (see platform/vault-registry)
//   <namespace>/vaults/<id>/     one folder per vault: the active one and the others kept beside it
//                                (Workspaces); a restore collects only folders nobody registered
//                                (left by an interrupted import), and only when the registry reads
//                                well
// GitHub Pages shares one origin between all of a user's sites, hence the namespace folder.

export interface OpfsOptions {
  /** Folder, lock and channel namespace. Tests use a fresh one each. */
  namespace?: string
  /** Defaults to navigator.storage; tests pass a failing one. */
  storage?: Pick<StorageManager, 'getDirectory' | 'persisted' | 'persist' | 'estimate'> | undefined
}

const DEFAULT_NAMESPACE = 'study-dom'
const VAULTS_DIR = 'vaults'
const POINTER_FILE = 'current'
const REGISTRY_FILE = 'vaults.json'
/** Far above any registry the app writes (about 100 bytes a vault); larger is not one to parse. */
const MAX_REGISTRY_BYTES = 1024 * 1024
const VAULT_ID = /^[0-7][0-9A-HJKMNP-TV-Z]{25}$/
const WRITE_SLICE = 1024 * 1024
const directoryStat: Stat = { size: 0, mtime: 0 }
const changeMessage = z.object({ paths: z.array(z.string()).max(10_000) })

/**
 * File stats the listings of one vault handle read at once. Storage answers each file's stat
 * separately; read one at a time, listing a large folder or the whole vault waits on each in turn.
 * More at once is no faster (measured 2026-12-06: Chromium gains nothing past 4, Firefox answers
 * them one by one), and eight is what the index's eight folder listings already had in flight.
 */
export const LIST_STAT_CONCURRENCY = 8

/** Runs at most `max` tasks at a time; the others wait, in the order they came. */
class Limit {
  private active = 0
  private readonly waiting: (() => void)[] = []

  constructor(private readonly max: number) {}

  async run<T>(task: () => Promise<T>): Promise<T> {
    if (this.active < this.max) this.active++
    // A finishing task hands its place over, so `active` already counts this one.
    else await new Promise<void>((resolve) => this.waiting.push(resolve))
    try {
      return await task()
    } finally {
      const next = this.waiting.shift()
      if (next === undefined) this.active--
      else next()
    }
  }
}

/** `name` is the NFC form used in vault paths; `stored` is the spelling the browser reports. */
interface Child {
  name: string
  stored: string
  kind: 'file' | 'dir'
}
interface Movable {
  move?: (parent: FileSystemDirectoryHandle, name: string) => Promise<void>
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

function childPath(dir: VaultPath, name: string): VaultPath {
  return dir === '' ? name : `${dir}/${name}`
}

function ancestors(path: VaultPath): VaultPath[] {
  const parts = path.split('/')
  return parts.slice(0, -1).map((_, index) => parts.slice(0, index + 1).join('/'))
}

/** A checked path; `fresh` for something new (a write, a move's target), which takes fewer names. */
function toPath(input: VaultPath, allowRoot: boolean, fresh = false): VaultPath {
  const path = fresh ? normalizeNewPath(input) : normalizePath(input)
  if (path === '' && !allowRoot) {
    throw new VaultFsError('invalid-path', input, { detail: 'the vault root itself' })
  }
  return path
}

function statOf(file: File): Stat {
  return { size: file.size, mtime: file.lastModified }
}

function sameStat(a: Stat, b: Stat): boolean {
  return a.size === b.size && a.mtime === b.mtime
}

/**
 * The earliest mtime a later write can get. Some engines keep whole seconds (WebKit), others
 * milliseconds; a round second is taken as second precision, which at worst waits needlessly.
 */
function nextMtime(mtime: number): number {
  return mtime % 1000 === 0 ? mtime + 1000 : mtime + 1
}

/**
 * How long a write waits for the clock to pass the file's mtime. Further ahead, the clock was set
 * back (or the file came from a clock that runs ahead): waiting would hang the write for that long,
 * and a write now already gives a stat that differs.
 */
const MTIME_WAIT_MS = 1_100

function mtimeWait(mtime: number): number {
  const wait = nextMtime(mtime) - Date.now()
  return wait > MTIME_WAIT_MS ? 0 : wait
}

async function writeFile(
  handle: FileSystemFileHandle,
  bytes: Uint8Array<ArrayBuffer>,
): Promise<void> {
  // A writable stream replaces the file only on close, so a failed write leaves the old content.
  const writable = await handle.createWritable()
  try {
    // Bounded slices: Chromium checks the quota per write, while one large write that runs out
    // of space fails as an aborted data pipe instead of QuotaExceededError. Each slice is a copy:
    // given a view, WebKit writes the view's whole underlying buffer.
    for (let offset = 0; offset < bytes.length; offset += WRITE_SLICE) {
      await writable.write(bytes.slice(offset, offset + WRITE_SLICE))
    }
    await writable.close()
  } catch (error) {
    await writable.abort().catch(() => undefined)
    throw error
  }
}

// WebKit on macOS reports names in another Unicode form than the one they were created with,
// so names read back from storage are compared in NFC and addressed by their stored spelling.
async function readChildren(handle: FileSystemDirectoryHandle): Promise<Child[]> {
  const children: Child[] = []
  for await (const [stored, child] of handle.entries()) {
    children.push({
      name: stored.normalize('NFC'),
      stored,
      kind: child.kind === 'file' ? 'file' : 'dir',
    })
  }
  return children
}

/** Names the vault never creates (such as a browser's swap files) are not part of it. */
function vaultName(stored: string): string | null {
  const name = stored.normalize('NFC')
  return isValidName(name) ? name : null
}

/**
 * Runs under the exclusive locks of both folders, so nothing writes the files it reads, and
 * nothing reads the files it writes, until it is done.
 */
async function copyDirectory(
  from: FileSystemDirectoryHandle,
  to: FileSystemDirectoryHandle,
): Promise<void> {
  for await (const [stored, child] of from.entries()) {
    const name = vaultName(stored)
    if (name === null) continue
    if (child.kind === 'file') {
      const file = await child.getFile()
      const copy = await to.getFileHandle(name, { create: true })
      await writeFile(copy, new Uint8Array(await file.arrayBuffer()))
    } else {
      const copy = await to.getDirectoryHandle(name, { create: true })
      await copyDirectory(child, copy)
    }
  }
}

interface Located {
  /** Deepest existing folder on the way to the path, and its vault path. */
  dir: FileSystemDirectoryHandle
  dirPath: VaultPath
  /** Folders still to create below `dir` before the path's parent exists. */
  missing: string[]
  name: string
  existing: Child | undefined
}

/** Shared by every handle a platform creates: storage access, lock names, the active pointer. */
class OpfsStore {
  constructor(
    readonly namespace: string,
    private readonly storage: OpfsOptions['storage'],
  ) {}

  lock(...parts: string[]): string {
    return [this.namespace, ...parts].join(':')
  }

  channelName(vaultId: string): string {
    return this.lock('changes', vaultId)
  }

  async appRoot(): Promise<FileSystemDirectoryHandle> {
    try {
      if (typeof this.storage?.getDirectory !== 'function') throw new Error('no getDirectory')
      const opfs = await this.storage.getDirectory()
      return await opfs.getDirectoryHandle(this.namespace, { create: true })
    } catch (error) {
      throw toUnavailable(error)
    }
  }

  async vaultsDir(): Promise<FileSystemDirectoryHandle> {
    const app = await this.appRoot()
    try {
      return await app.getDirectoryHandle(VAULTS_DIR, { create: true })
    } catch (error) {
      throw toUnavailable(error)
    }
  }

  /** The folder of a vault. Never created here, so a replaced vault cannot come back by accident. */
  async vaultRoot(id: string): Promise<FileSystemDirectoryHandle> {
    const vaults = await this.vaultsDir()
    try {
      return await vaults.getDirectoryHandle(id)
    } catch (error) {
      if (isMissingError(error)) {
        throw new VaultFsError('unavailable', undefined, {
          detail: 'this vault was replaced',
          cause: error,
        })
      }
      throw toVaultFsError(error, undefined, 'read')
    }
  }

  async readPointer(): Promise<string | null> {
    const app = await this.appRoot()
    let text: string
    try {
      const file = await (await app.getFileHandle(POINTER_FILE)).getFile()
      text = (await file.text()).trim()
    } catch (error) {
      if (isMissingError(error)) return null
      throw toVaultFsError(error, undefined, 'read')
    }
    // Empty only if the very first initialization stopped halfway; nothing was stored yet.
    if (text === '') return null
    if (!VAULT_ID.test(text)) {
      throw new VaultFsError('io', undefined, { detail: 'the active vault pointer is unreadable' })
    }
    return text
  }

  async writePointer(id: string): Promise<void> {
    const app = await this.appRoot()
    try {
      await writeFile(
        await app.getFileHandle(POINTER_FILE, { create: true }),
        new TextEncoder().encode(id),
      )
    } catch (error) {
      throw toVaultFsError(error, undefined, 'write')
    }
  }

  /** Under the pointer lock: the active vault id, creating an empty vault on first use. */
  async ensureActive(): Promise<string> {
    const current = await this.readPointer()
    const vaults = await this.vaultsDir()
    if (current !== null) {
      try {
        await vaults.getDirectoryHandle(current)
      } catch (error) {
        throw new VaultFsError('io', undefined, {
          detail: 'the active vault folder is missing',
          cause: error,
        })
      }
      return current
    }
    const id = ulid()
    try {
      await vaults.getDirectoryHandle(id, { create: true })
    } catch (error) {
      throw toVaultFsError(error, undefined, 'write')
    }
    await this.writePointer(id)
    return id
  }

  /** The registry of the vaults kept. Any doubt reads as 'unreadable', never as 'absent'. */
  async readRegistry(): Promise<RegistryRead> {
    const app = await this.appRoot()
    let file: File
    try {
      file = await (await app.getFileHandle(REGISTRY_FILE)).getFile()
    } catch (error) {
      // Only a plain "no such entry" means there is none; a folder by that name, or any other
      // failure, is a registry that could not be read.
      if (isNotFoundError(error)) return { status: 'absent' }
      return { status: 'unreadable', reason: 'the registry could not be opened' }
    }
    if (file.size > MAX_REGISTRY_BYTES) return { status: 'unreadable', reason: 'too large' }
    try {
      return parseRegistry(await file.text())
    } catch {
      return { status: 'unreadable', reason: 'the registry could not be read' }
    }
  }

  /** Under the pointer lock. A failed write leaves the previous registry whole (replaced on close). */
  async writeRegistry(registry: VaultRegistry): Promise<void> {
    const app = await this.appRoot()
    try {
      await writeFile(
        await app.getFileHandle(REGISTRY_FILE, { create: true }),
        new TextEncoder().encode(serializeRegistry(registry)),
      )
    } catch (error) {
      throw toVaultFsError(error, undefined, 'write')
    }
  }

  /** The vault folders in storage, by id. */
  async folderIds(): Promise<Set<string>> {
    const children = await readChildren(await this.vaultsDir())
    return new Set(
      children
        .filter(({ name, kind }) => kind === 'dir' && VAULT_ID.test(name))
        .map(({ name }) => name),
    )
  }

  /**
   * Under the pointer lock, after ensureActive: lists the active vault in the registry and then
   * collects the vault folders the registry does not list.
   *
   * When in doubt nothing is removed:
   * - a registry that does not read well (not JSON, another version's, a field this version does
   *   not know, an error reading it) is neither collected by nor rewritten: it may list vaults a
   *   later version keeps;
   * - no registry at all is an origin from before registries (the update to this version) or a new
   *   one: it gets one with the active vault, and the folders it does not list are collected as
   *   before registries, because until then the active vault was the only one an origin kept;
   * - an empty registry is a first write that stopped before closing: it is written again, but
   *   collection waits for an opening that reads it well;
   * - nothing is collected unless the registry on storage already lists everything spared.
   */
  async keepRegistered(activeId: string, active: VaultFS): Promise<void> {
    const read = await this.readRegistry()
    if (read.status === 'unreadable') return
    const base = read.status === 'ok' ? read.registry : EMPTY_REGISTRY
    const vaultId = needsVaultId(base, activeId) ? await readVaultId(active) : null
    const next = settleRegistry(base, activeId, await this.folderIds(), vaultId, Date.now())
    if (read.status !== 'ok' || !sameRegistry(next, read.registry)) await this.writeRegistry(next)
    if (read.status === 'blank') return
    await this.collectOrphans(sparedFolders(next, activeId))
  }

  /**
   * Under the pointer lock, with the registry just read (and written when it changed): removes
   * vault folders left by an interrupted import or commit. Only a direct child of this namespace's
   * vaults folder whose name is a vault id, that is a folder, that is not in `spared` (the active
   * vault and every registered one) and whose staging lock is free (an import still running in
   * some tab holds it) is removed.
   */
  private async collectOrphans(spared: ReadonlySet<string>): Promise<void> {
    const vaults = await this.vaultsDir()
    for (const { name, stored, kind } of await readChildren(vaults)) {
      if (kind !== 'dir' || !VAULT_ID.test(name) || spared.has(name)) continue
      await ifLockFree(this.lock('stage', name), () =>
        vaults.removeEntry(stored, { recursive: true }),
      ).catch(() => false)
    }
  }

  /** A handle on the vault in folder `id`; its writes go through only while it is the active one. */
  handle(id: string): OpfsVaultFS {
    return new OpfsVaultFS(this, id, () => this.assertActive(id), false)
  }

  /**
   * Under the pointer lock, for an operation that writes the registry: the registry brought in
   * line with storage as a restore would (settleRegistry), with the folders in storage. `stored`
   * tells whether storage already holds exactly that registry. A registry that does not read well
   * is refused: it may list vaults a later version keeps, and nothing is written over it.
   */
  async settled(
    active: string,
  ): Promise<{ registry: VaultRegistry; stored: boolean; present: Set<string> }> {
    const read = await this.readRegistry()
    if (read.status === 'unreadable') throw new WorkspacesError('registry-unreadable')
    const base = read.status === 'ok' ? read.registry : EMPTY_REGISTRY
    const vaultId = needsVaultId(base, active) ? await readVaultId(this.handle(active)) : null
    const present = await this.folderIds()
    const registry = settleRegistry(base, active, present, vaultId, Date.now())
    return {
      registry,
      stored: read.status === 'ok' && sameRegistry(registry, read.registry),
      present,
    }
  }

  /** Removes the vault folder `id`, under its exclusive vault lock; one already gone is fine. */
  async removeFolder(id: string): Promise<void> {
    await withLock(this.lock('vault', id), 'exclusive', async () => {
      try {
        await (await this.vaultsDir()).removeEntry(id, { recursive: true })
      } catch (error) {
        if (!isMissingError(error)) throw toVaultFsError(error, undefined, 'write')
      }
    })
  }

  async assertActive(id: string): Promise<void> {
    if ((await this.readPointer()) !== id) {
      throw new VaultFsError('unavailable', undefined, { detail: 'this vault was replaced' })
    }
  }

  announce(vaultId: string, paths: VaultPath[]): void {
    const channel = new BroadcastChannel(this.channelName(vaultId))
    channel.postMessage({ paths })
    channel.close()
  }

  /** Best effort: undefined when the browser cannot tell. */
  async estimate(): Promise<StorageEstimate | undefined> {
    try {
      return await this.storage?.estimate()
    } catch {
      return undefined
    }
  }
}

class OpfsVaultFS implements VaultFS {
  private readonly listeners = new ChangeListeners()
  private channel: BroadcastChannel | undefined
  /**
   * While the vault is private to this handle (a staged import), folder listings are cached:
   * nobody else writes there. Shared vaults list folders on every mutation.
   */
  private cache: Map<VaultPath, Child[]> | undefined
  private readonly statLimit = new Limit(LIST_STAT_CONCURRENCY)

  constructor(
    readonly store: OpfsStore,
    readonly id: string,
    private readonly guard: () => Promise<void>,
    isPrivate: boolean,
  ) {
    this.cache = isPrivate ? new Map() : undefined
  }

  /** Called when a private vault becomes the active one. */
  share(): void {
    this.cache = undefined
  }

  /** Called when the vault behind this handle is gone for good. */
  retire(): void {
    this.listeners.emit([''])
  }

  private get shared(): boolean {
    return this.cache === undefined
  }

  private pathLock(path: VaultPath): string {
    return this.store.lock('path', this.id, pathKey(path))
  }

  /** Each folder above `paths` shared, and each path itself in `mode`. */
  private pathLocks(paths: VaultPath[], mode: LockMode): LockRequest[] {
    return paths.flatMap((path) => [
      ...ancestors(path).map((dir) => ({ name: this.pathLock(dir), mode: 'shared' as const })),
      { name: this.pathLock(path), mode },
    ])
  }

  // Lock order, the same for every operation on vault files in every tab and worker: the vault
  // lock (shared; a commit takes it exclusively), then the path locks in name order, a folder
  // before what is inside it. Writes, moves and removals hold their paths exclusively; reads of
  // content hold theirs shared. So a read never overlaps a write, move or removal of that file
  // or of a folder above it, and a write waits only for the reads already running: Web Locks
  // grant requests for one name in order, so later reads queue behind a waiting write.

  private async mutate<T>(
    paths: VaultPath[],
    task: (root: FileSystemDirectoryHandle) => Promise<T>,
  ): Promise<T> {
    // Shared vault lock: a commit (exclusive) waits for running mutations and blocks new ones.
    return withLock(this.store.lock('vault', this.id), 'shared', async () => {
      await this.guard()
      return withLocks(this.pathLocks(paths, 'exclusive'), async () =>
        task(await this.store.vaultRoot(this.id)),
      )
    })
  }

  private readLocked<T>(path: VaultPath, task: () => Promise<T>): Promise<T> {
    return withLock(this.store.lock('vault', this.id), 'shared', () =>
      withLocks(this.pathLocks([path], 'shared'), task),
    )
  }

  private async children(dirPath: VaultPath, dir: FileSystemDirectoryHandle): Promise<Child[]> {
    const cached = this.cache?.get(dirPath)
    if (cached !== undefined) return cached
    const children = await readChildren(dir)
    this.cache?.set(dirPath, children)
    return children
  }

  private noteAdded(dirPath: VaultPath, child: Child): void {
    this.cache?.get(dirPath)?.push(child)
  }

  private noteRemoved(dirPath: VaultPath, name: string): void {
    const children = this.cache?.get(dirPath)
    if (children === undefined) return
    this.cache?.set(
      dirPath,
      children.filter((child) => child.name !== name),
    )
    for (const key of this.cache?.keys() ?? []) {
      const removed = childPath(dirPath, name)
      if (key === removed || key.startsWith(`${removed}/`)) this.cache?.delete(key)
    }
  }

  /**
   * Finds `name` in a folder by exact spelling. Lookups alone cannot do this: on macOS, WebKit
   * resolves names ignoring case and Unicode form.
   */
  private async match(
    dirPath: VaultPath,
    dir: FileSystemDirectoryHandle,
    name: string,
    purpose: 'create' | 'existing',
    movingFrom?: VaultPath,
  ): Promise<Child | undefined> {
    const key = pathKey(name)
    let exact: Child | undefined
    for (const child of await this.children(dirPath, dir)) {
      if (child.name === name) {
        exact = child
      } else if (
        purpose === 'create' &&
        pathKey(child.name) === key &&
        childPath(dirPath, child.name) !== movingFrom
      ) {
        throw new VaultFsError('exists', childPath(dirPath, name), {
          detail: `"${child.name}" differs only by case`,
        })
      }
    }
    return exact
  }

  private async locate(
    root: FileSystemDirectoryHandle,
    path: VaultPath,
    purpose: 'create' | 'existing',
    movingFrom?: VaultPath,
  ): Promise<Located> {
    const segments = path.split('/')
    const name = segments.pop() ?? ''
    let dir = root
    let dirPath = ''
    for (const [index, segment] of segments.entries()) {
      const found = await this.match(dirPath, dir, segment, purpose, movingFrom)
      if (found === undefined) {
        if (purpose === 'existing') throw new VaultFsError('not-found', path)
        return { dir, dirPath, missing: segments.slice(index), name, existing: undefined }
      }
      if (found.kind === 'file') {
        if (purpose === 'existing') throw new VaultFsError('not-found', path)
        throw new VaultFsError('exists', childPath(dirPath, segment), {
          detail: 'a file is in the way',
        })
      }
      dir = await dir.getDirectoryHandle(found.stored)
      dirPath = childPath(dirPath, segment)
    }
    const existing = await this.match(dirPath, dir, name, purpose, movingFrom)
    if (existing === undefined && purpose === 'existing') throw new VaultFsError('not-found', path)
    return { dir, dirPath, missing: [], name, existing }
  }

  private async materialize(located: Located): Promise<FileSystemDirectoryHandle> {
    let { dir, dirPath } = located
    for (const segment of located.missing) {
      dir = await dir.getDirectoryHandle(segment, { create: true })
      this.noteAdded(dirPath, { name: segment, stored: segment, kind: 'dir' })
      this.cache?.set(childPath(dirPath, segment), [])
      dirPath = childPath(dirPath, segment)
    }
    return dir
  }

  /** Resolves a path for reading: plain lookups, no listing. */
  private async lookup(path: VaultPath): Promise<{
    parent: FileSystemDirectoryHandle
    name: string
  }> {
    let dir = await this.store.vaultRoot(this.id)
    const segments = path.split('/')
    const name = segments.pop() ?? ''
    try {
      for (const segment of segments) dir = await dir.getDirectoryHandle(segment)
    } catch (error) {
      throw toVaultFsError(error, path, 'read')
    }
    return { parent: dir, name }
  }

  private async lookupDirectory(path: VaultPath): Promise<FileSystemDirectoryHandle> {
    if (path === '') return this.store.vaultRoot(this.id)
    const { parent, name } = await this.lookup(path)
    try {
      return await parent.getDirectoryHandle(name)
    } catch (error) {
      throw toVaultFsError(error, path, 'read')
    }
  }

  private announce(paths: VaultPath[]): void {
    this.listeners.emit(paths)
    // A channel never receives its own messages, so local watchers are not told twice.
    if (this.channel === undefined) this.store.announce(this.id, paths)
    else this.channel.postMessage({ paths })
  }

  // list and stat take no locks: they read no content, and a stat seen while a write closes (the
  // old one, the final one early, or on WebKit one no finished version has) only tells a caller
  // whether to read. No engine was seen to hide or drop a file while it was being rewritten.
  //
  // The files' stats are read several at once while the folders are walked, within one limit for
  // all the listings of this handle (the index lists several folders at once). Nothing else
  // changes: each stat is read the same way, and the entries come back sorted by path.
  async list(dir: VaultPath, opts?: { recursive?: boolean }): Promise<Entry[]> {
    const start = toPath(dir, true)
    const entries: Entry[] = []
    // Never rejected, so a failure met while the walk goes on is not left unhandled.
    const stats: Promise<VaultFsError | null>[] = []
    let failed = false
    const statFile = async (handle: FileSystemFileHandle, path: VaultPath) => {
      if (failed) return null
      try {
        entries.push({ path, kind: 'file', ...statOf(await handle.getFile()) })
      } catch (error) {
        // Removed between listing and reading its size: it is no longer part of the vault.
        if (isMissingError(error)) return null
        failed = true
        return toVaultFsError(error, path, 'read')
      }
      return null
    }
    const visit = async (handle: FileSystemDirectoryHandle, path: VaultPath): Promise<void> => {
      for await (const [stored, child] of handle.entries()) {
        const name = vaultName(stored)
        if (name === null) continue
        const entryPath = childPath(path, name)
        if (child.kind === 'directory') {
          entries.push({ path: entryPath, kind: 'dir', ...directoryStat })
          if (opts?.recursive === true) await visit(child, entryPath)
          continue
        }
        stats.push(this.statLimit.run(() => statFile(child, entryPath)))
      }
    }
    try {
      await visit(await this.lookupDirectory(start), start)
    } catch (error) {
      failed = true
      throw toVaultFsError(error, start, 'read')
    }
    const failure = (await Promise.all(stats)).find((outcome) => outcome !== null)
    if (failure !== undefined) throw failure
    return entries.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
  }

  async stat(path: VaultPath): Promise<Stat | null> {
    const target = toPath(path, true)
    if (target === '') {
      await this.store.vaultRoot(this.id)
      return directoryStat
    }
    let located
    try {
      located = await this.lookup(target)
    } catch (error) {
      if (error instanceof VaultFsError && error.code === 'not-found') return null
      throw error
    }
    try {
      return statOf(await (await located.parent.getFileHandle(located.name)).getFile())
    } catch (error) {
      if (!isMissingError(error)) throw toVaultFsError(error, target, 'read')
    }
    try {
      await located.parent.getDirectoryHandle(located.name)
      return directoryStat
    } catch (error) {
      if (isMissingError(error)) return null
      throw toVaultFsError(error, target, 'read')
    }
  }

  async readText(path: VaultPath): Promise<{ text: string; stat: Stat }> {
    const { bytes, stat } = await this.readBytes(path)
    return { text: decodeText(bytes, normalizePath(path)), stat }
  }

  async readBytes(path: VaultPath): Promise<{ bytes: Uint8Array; stat: Stat }> {
    const target = toPath(path, false)
    // A read that overlaps a write cannot be trusted, and cannot always be told apart: while a
    // writable stream closes, WebKit rewrites the file in place, and a reader can get it empty,
    // zero-filled or mixed with the previous version, with the final size and (whole-second)
    // mtime both before and after the read. Chromium fails such a read, sometimes as NotFoundError.
    // So content is read only under the path locks, which no write of the file can hold meanwhile.
    return this.readLocked(target, async () => {
      const { parent, name } = await this.lookup(target)
      let file: File
      try {
        file = await (await parent.getFileHandle(name)).getFile()
      } catch (error) {
        throw toVaultFsError(error, target, 'read')
      }
      let bytes: Uint8Array
      try {
        bytes = new Uint8Array(await file.arrayBuffer())
      } catch (error) {
        throw changedWhileReading(target, error)
      }
      // Free to check, and callers rely on it: the size in the stat is the length of these bytes.
      if (bytes.length !== file.size) throw changedWhileReading(target)
      return { bytes, stat: statOf(file) }
    })
  }

  async write(path: VaultPath, data: string | Uint8Array, opts?: WriteOptions): Promise<Stat> {
    const target = toPath(path, false, true)
    const bytes = encodeData(data)
    const stat = await this.mutate([target], async (root) => {
      try {
        return await this.writeLocked(root, target, bytes, opts)
      } catch (error) {
        throw toVaultFsError(error, target, 'write')
      }
    })
    this.announce([target])
    return stat
  }

  private async writeLocked(
    root: FileSystemDirectoryHandle,
    target: VaultPath,
    bytes: Uint8Array<ArrayBuffer>,
    opts: WriteOptions | undefined,
  ): Promise<Stat> {
    const located = await this.locate(root, target, 'create')
    if (located.existing?.kind === 'dir') {
      throw new VaultFsError('exists', target, { detail: 'a folder is in the way' })
    }
    let handle =
      located.existing === undefined
        ? undefined
        : await located.dir.getFileHandle(located.existing.stored)
    const before = handle === undefined ? null : statOf(await handle.getFile())

    const expected = opts?.ifUnchanged
    if (expected === null && before !== null) throw new VaultFsError('exists', target)
    if (expected != null && (before === null || !sameStat(before, expected))) {
      throw new VaultFsError('changed', target)
    }

    const parentPath = located.missing.reduce(childPath, located.dirPath)
    const parent = handle === undefined ? await this.materialize(located) : located.dir
    const created = handle === undefined
    if (handle === undefined) {
      handle = await parent.getFileHandle(located.name, { create: true })
      this.noteAdded(parentPath, { name: located.name, stored: located.name, kind: 'file' })
    }

    try {
      // Every write must change the stat, or a reader holding the old one could not tell.
      // Engines that keep whole seconds would otherwise give two quick writes the same stat.
      if (before !== null && this.shared) {
        const wait = mtimeWait(before.mtime)
        if (wait > 0) await sleep(wait)
      }
      await writeFile(handle, bytes)
      let after = statOf(await handle.getFile())
      for (
        let retry = 0;
        before !== null && this.shared && after.mtime === before.mtime && retry < 3;
        retry++
      ) {
        // The stat did not change: wait for the clock, but never longer than a tick of it.
        await sleep(Math.min(MTIME_WAIT_MS, Math.max(1, nextMtime(before.mtime) - Date.now())))
        await writeFile(handle, bytes)
        after = statOf(await handle.getFile())
      }
      return after
    } catch (error) {
      if (created) {
        await parent.removeEntry(located.name).catch(() => undefined)
        this.noteRemoved(parentPath, located.name)
      }
      throw explainWriteFailure(error, target, bytes.length, await this.store.estimate())
    }
  }

  async rename(from: VaultPath, to: VaultPath): Promise<void> {
    const source = toPath(from, false)
    const target = toPath(to, false, true)
    const changed = await this.mutate([source, target], async (root) => {
      try {
        return await this.renameLocked(root, source, target)
      } catch (error) {
        throw toVaultFsError(error, target, 'write')
      }
    })
    if (changed) this.announce([source, target])
  }

  private async renameLocked(
    root: FileSystemDirectoryHandle,
    source: VaultPath,
    target: VaultPath,
  ): Promise<boolean> {
    const from = await this.locate(root, source, 'existing')
    if (from.existing === undefined) throw new VaultFsError('not-found', source)
    const { kind, stored } = from.existing
    if (source === target) return false
    if (pathKey(target).startsWith(`${pathKey(source)}/`)) {
      throw new VaultFsError('invalid-path', target, { detail: 'a folder cannot move into itself' })
    }
    const to = await this.locate(root, target, 'create', source)
    if (to.existing !== undefined) throw new VaultFsError('exists', target)
    const parent = await this.materialize(to)

    if (kind === 'file') {
      // Chromium, Firefox and WebKit all move files; only the two-argument form works everywhere.
      const handle = (await from.dir.getFileHandle(stored)) as FileSystemFileHandle & Movable
      if (typeof handle.move !== 'function') {
        throw new VaultFsError('io', source, { detail: 'this browser cannot move files' })
      }
      await handle.move(parent, to.name)
    } else {
      const handle = await from.dir.getDirectoryHandle(stored)
      const movable = handle as FileSystemDirectoryHandle & Movable
      if (typeof movable.move === 'function') {
        await movable.move(parent, to.name)
      } else {
        // Chromium cannot move folders: copy everything first, so an interruption loses nothing.
        await copyDirectory(handle, await parent.getDirectoryHandle(to.name, { create: true }))
        await from.dir.removeEntry(stored, { recursive: true })
      }
    }
    this.cache?.clear()
    return true
  }

  async remove(path: VaultPath): Promise<void> {
    const target = toPath(path, false)
    await this.mutate([target], async (root) => {
      try {
        const located = await this.locate(root, target, 'existing')
        await located.dir.removeEntry(located.existing?.stored ?? located.name, { recursive: true })
        this.noteRemoved(located.dirPath, located.name)
      } catch (error) {
        throw toVaultFsError(error, target, 'write')
      }
    })
    this.announce([target])
  }

  watch(onChange: (paths: VaultPath[]) => void): () => void {
    if (this.channel === undefined) {
      const channel = new BroadcastChannel(this.store.channelName(this.id))
      channel.onmessage = (event: MessageEvent) => {
        const message = changeMessage.safeParse(event.data)
        if (message.success) this.listeners.emit(message.data.paths)
      }
      this.channel = channel
    }
    const unsubscribe = this.listeners.add(onChange)
    return () => {
      unsubscribe()
      if (this.listeners.size === 0) {
        this.channel?.close()
        this.channel = undefined
      }
    }
  }
}

function snapshotKey(entries: Entry[]): string {
  return JSON.stringify(entries.map((entry) => [entry.path, entry.kind, entry.size, entry.mtime]))
}

class OpfsVaults {
  constructor(private readonly store: OpfsStore) {}

  restore(): Promise<VaultFS> {
    return withLock(this.store.lock('pointer'), 'exclusive', async () => {
      const id = await this.store.ensureActive()
      const handle = this.store.handle(id)
      // Housekeeping: a failure here (storage refusing a write) keeps everything and still opens.
      await this.store.keepRegistered(id, handle).catch(() => undefined)
      return handle
    })
  }

  /**
   * An empty folder to build a vault in. 'replace': its commit makes it the active vault and
   * removes the one active before. 'add' (Workspaces.stageNew): its commit keeps it beside the
   * others and makes it the active vault.
   */
  async stage(mode: 'replace' | 'add'): Promise<StagedVault> {
    const store = this.store
    const id = ulid()
    // Held for the whole staging session: tells other tabs this folder is not an orphan.
    const release = await holdLock(store.lock('stage', id))
    let base: { id: string; snapshot: string } | null
    try {
      base = await withLock(store.lock('pointer'), 'exclusive', async () => {
        const baseId = await store.ensureActive()
        const vaults = await store.vaultsDir()
        try {
          await vaults.getDirectoryHandle(id, { create: true })
        } catch (error) {
          throw toVaultFsError(error, undefined, 'write')
        }
        // Adding removes nothing, so it has nothing to compare at its commit.
        if (mode === 'add') return null
        // Taken without locks: a write closing meanwhile shows the old stat, its final one early,
        // or (WebKit) a stat no finished version has. The commit lists again under the exclusive
        // vault lock, with no write in flight, so it can refuse needlessly but never miss a write
        // that finished after this.
        return {
          id: baseId,
          snapshot: snapshotKey(await store.handle(baseId).list('', { recursive: true })),
        }
      })
    } catch (error) {
      release()
      throw error
    }

    let state: 'staging' | 'committed' | 'discarded' = 'staging'
    /**
     * An 'add' commit got as far as writing a registry that keeps this vault: from then on it is
     * one of the person's vaults, and a discard leaves it unless the registry says otherwise.
     */
    let kept = false
    const fs = new OpfsVaultFS(
      store,
      id,
      async () => {
        if (state === 'discarded') {
          throw new VaultFsError('unavailable', undefined, { detail: 'staged vault discarded' })
        }
        if (state === 'committed') await store.assertActive(id)
      },
      true,
    )

    /** Under the pointer lock: refuses the commit for good, removing the staged folder. */
    const refuse = async (error: WorkspacesError): Promise<never> => {
      state = 'discarded'
      await store.removeFolder(id).catch(() => undefined)
      release()
      fs.retire()
      throw error
    }

    const replace = async (from: { id: string; snapshot: string }): Promise<void> => {
      await withLock(store.lock('pointer'), 'exclusive', () =>
        withLock(store.lock('vault', from.id), 'exclusive', async () => {
          if ((await store.readPointer()) !== from.id) {
            throw new VaultFsError('changed', undefined, { detail: 'another vault became active' })
          }
          const now = snapshotKey(await store.handle(from.id).list('', { recursive: true }))
          if (now !== from.snapshot) {
            throw new VaultFsError('changed', undefined, {
              detail: 'the active vault changed meanwhile',
            })
          }
          // The registry changes around the switch: first both vaults with the switch marked, then
          // only the new one. Stopped anywhere in between, the next restore reads the pointer to
          // tell which one the person keeps (settleRegistry). A registry that does not read well
          // is left as it is (see keepRegistered).
          const toVaultId = await readVaultId(fs)
          const read = await store.readRegistry()
          const settled =
            read.status === 'unreadable'
              ? null
              : settleRegistry(
                  read.status === 'ok' ? read.registry : EMPTY_REGISTRY,
                  from.id,
                  await store.folderIds(),
                  null,
                  Date.now(),
                )
          // The vault replaced may have this vaultId (the same vault imported again); another
          // kept vault may not.
          const twin =
            settled === null ? undefined : keptWithVaultId(settled, toVaultId, new Set([from.id]))
          if (twin !== undefined) await refuse(alreadyKept(twin.id, toVaultId))
          const registry =
            settled === null ? null : replaceInRegistry(settled, from.id, id, toVaultId, Date.now())
          if (registry !== null) await store.writeRegistry(registry.during)
          await withLock(store.lock('vault', id), 'exclusive', () => store.writePointer(id))
          state = 'committed'
          fs.share()
          // The switch is done. The old vault goes only once the pointer and the registry no
          // longer name it; if the registry could not be written, or the removal fails, the next
          // restore finishes the switch and collects it.
          const unlisted =
            registry === null ||
            (await store.writeRegistry(registry.after).then(
              () => true,
              () => false,
            ))
          if (unlisted) {
            await (
              await store.vaultsDir()
            )
              .removeEntry(from.id, { recursive: true })
              .catch(() => undefined)
          }
          store.announce(from.id, [''])
        }),
      )
    }

    const add = async (): Promise<void> => {
      await withLock(store.lock('pointer'), 'exclusive', async () => {
        const from = await store.ensureActive()
        const { registry } = await store.settled(from)
        const toVaultId = await readVaultId(fs)
        const twin = keptWithVaultId(registry, toVaultId)
        if (twin !== undefined) await refuse(alreadyKept(twin.id, toVaultId))
        // Kept first, then active: stopped in between, the new vault is one more vault kept, and
        // the one active before still is.
        kept = true
        await store.writeRegistry(addToRegistry(registry, id, toVaultId, Date.now()))
        // Writes to the vault active before finish first; later ones find it no longer active.
        await withLock(store.lock('vault', from), 'exclusive', () =>
          withLock(store.lock('vault', id), 'exclusive', () => store.writePointer(id)),
        )
        state = 'committed'
        fs.share()
        store.announce(from, [''])
      })
    }

    const runCommit = async (): Promise<void> => {
      if (state === 'committed') return
      if (state === 'discarded') {
        throw new VaultFsError('unavailable', undefined, { detail: 'staged vault discarded' })
      }
      await (base === null ? add() : replace(base))
      release()
    }
    // Concurrent calls share one attempt; after a failure a new call tries again.
    let committing: Promise<void> | null = null
    const commit = (): Promise<void> => {
      committing ??= runCommit().catch((error: unknown) => {
        committing = null
        throw error
      })
      return committing
    }

    const discard = async (): Promise<void> => {
      if (state !== 'staging') return
      state = 'discarded'
      try {
        // Under the pointer lock, so the pointer read is the one in force: a staged vault the
        // pointer names (a commit whose pointer write did land, though it reported a failure) is
        // the active vault and is never removed here; nor is one an 'add' commit already kept.
        await withLock(store.lock('pointer'), 'exclusive', () =>
          withLock(store.lock('vault', id), 'exclusive', async () => {
            if ((await store.readPointer()) === id) return
            if (kept) {
              const read = await store.readRegistry()
              if (read.status !== 'ok' || read.registry.vaults.some((entry) => entry.id === id)) {
                return
              }
            }
            await (await store.vaultsDir()).removeEntry(id, { recursive: true })
          }),
        )
      } catch {
        // Left for the next restore to collect.
      } finally {
        release()
      }
      fs.retire()
    }

    return { fs, commit, discard }
  }

  /** Workspaces.list: the vaults kept, as the registry and their vault.json say. */
  list(): Promise<KeptVault[]> {
    const store = this.store
    return withLock(store.lock('pointer'), 'exclusive', async () => {
      const active = await store.ensureActive()
      const { registry } = await store.settled(active)
      return Promise.all(
        registry.vaults.map(async (entry): Promise<KeptVault> => {
          const info = await readVaultInfo(store.handle(entry.id))
          return {
            id: entry.id,
            vaultId: info?.vaultId ?? entry.vaultId,
            createdAt: info?.createdAt ?? null,
            active: entry.id === active,
          }
        }),
      )
    })
  }

  active(): Promise<string> {
    return withLock(this.store.lock('pointer'), 'exclusive', () => this.store.ensureActive())
  }

  async create(): Promise<KeptVault> {
    const store = this.store
    const id = ulid()
    // A restore elsewhere must not collect the folder before the registry keeps it.
    const release = await holdLock(store.lock('stage', id))
    try {
      return await withLock(store.lock('pointer'), 'exclusive', async () => {
        const active = await store.ensureActive()
        const { registry } = await store.settled(active)
        const vaults = await store.vaultsDir()
        try {
          await vaults.getDirectoryHandle(id, { create: true })
        } catch (error) {
          throw toVaultFsError(error, undefined, 'write')
        }
        try {
          const own = new OpfsVaultFS(store, id, () => Promise.resolve(), true)
          const { info } = await createVault(own)
          await store.writeRegistry(addToRegistry(registry, id, info.vaultId, Date.now()))
          return { id, vaultId: info.vaultId, createdAt: info.createdAt, active: false }
        } catch (error) {
          // Not kept: nothing of the person's is in it yet.
          await vaults.removeEntry(id, { recursive: true }).catch(() => undefined)
          throw error
        }
      })
    } finally {
      release()
    }
  }

  async switchTo(id: string): Promise<void> {
    const store = this.store
    if (!VAULT_ID.test(id)) throw new WorkspacesError('not-kept', { folder: id })
    await withLock(store.lock('pointer'), 'exclusive', async () => {
      const from = await store.ensureActive()
      if (from === id) return
      // The vault active now is kept before the pointer leaves it, or a restore would collect it.
      const { registry, stored } = await store.settled(from)
      if (!registry.vaults.some((entry) => entry.id === id)) {
        throw new WorkspacesError('not-kept', { folder: id })
      }
      if (!stored) await store.writeRegistry(registry)
      // Writes to the vault active now finish first; later ones find it no longer active.
      await withLock(store.lock('vault', from), 'exclusive', () => store.writePointer(id))
      store.announce(from, [''])
    })
  }

  async forget(id: string): Promise<void> {
    const store = this.store
    // The target is vaults/<id>: only the name of a vault folder, one level below this namespace's
    // vaults folder, kept in the registry read under the pointer lock, and not the active vault.
    if (!VAULT_ID.test(id)) throw new WorkspacesError('not-kept', { folder: id })
    await withLock(store.lock('pointer'), 'exclusive', async () => {
      const active = await store.ensureActive()
      if (id === active) throw new WorkspacesError('active', { folder: id })
      const { registry, stored, present } = await store.settled(active)
      const entry = registry.vaults.find((kept) => kept.id === id)
      if (entry === undefined) {
        // Not kept: a folder still there is not this call's to remove (an import running, or one
        // left for a restore to collect); one already gone was forgotten before.
        if (present.has(id)) throw new WorkspacesError('not-kept', { folder: id })
        if (!stored) await store.writeRegistry(registry)
        return
      }
      // Its vault.json must still be the vault the registry kept there.
      const found = entry.vaultId === null ? null : await readVaultId(store.handle(id))
      if (found !== null && found !== entry.vaultId) {
        throw new WorkspacesError('not-kept', { folder: id })
      }
      // Out of the registry first: stopped before the removal, the folder is left for a restore
      // to collect, never kept but missing.
      await store.writeRegistry(removeFromRegistry(registry, id))
      await store.removeFolder(id)
      store.announce(id, [''])
    })
  }

  folderOf(fs: VaultFS): string | null {
    return fs instanceof OpfsVaultFS && fs.store.namespace === this.store.namespace ? fs.id : null
  }
}

/** Workspaces.keepFolder: the browser keeps its vaults itself, never a folder of the computer. */
function keptInStorage(): VaultFsError {
  return new VaultFsError('unavailable', undefined, {
    detail: 'the browser keeps its vaults itself, not in folders of the computer',
  })
}

function alreadyKept(folder: string, vaultId: string | null): WorkspacesError {
  return new WorkspacesError('already-kept', { folder, ...(vaultId === null ? {} : { vaultId }) })
}

/** Opens the vault in folder `id` as it is; see Workspaces.open. */
async function openFolder(store: OpfsStore, id: string): Promise<VaultFS> {
  if (!VAULT_ID.test(id)) {
    throw new VaultFsError('unavailable', undefined, { detail: 'not a vault folder' })
  }
  // Rejects 'unavailable' when the folder is gone; never creates it.
  await store.vaultRoot(id)
  return store.handle(id)
}

async function orFallback<T>(operation: () => Promise<T> | undefined, fallback: T): Promise<T> {
  try {
    return (await operation()) ?? fallback
  } catch {
    return fallback
  }
}

function storageOf(options: OpfsOptions): OpfsOptions['storage'] {
  return 'storage' in options
    ? options.storage
    : (globalThis as { navigator?: { storage?: StorageManager } }).navigator?.storage
}

/**
 * The vault in folder `id`, opened as it is, without the rest of the platform: what the vault
 * index worker opens for its page (Workspaces.open). It neither follows the active pointer nor
 * collects anything, and rejects VaultFsError('unavailable') when the folder is gone.
 */
export function openOpfsVault(id: string, options: OpfsOptions = {}): Promise<VaultFS> {
  return openFolder(new OpfsStore(options.namespace ?? DEFAULT_NAMESPACE, storageOf(options)), id)
}

export function createOpfsPlatform(
  options: OpfsOptions = {},
): Platform & { workspaces: Workspaces } {
  const namespace = options.namespace ?? DEFAULT_NAMESPACE
  const storage = storageOf(options)
  const store = new OpfsStore(namespace, storage)
  const vaults = new OpfsVaults(store)
  // Created on first use: a worker that only reads the vault never holds a page lock.
  let recoveryPage: WebRecoveryPage | null = null
  return {
    kind: 'web',
    local: createIndexedDbLocalStore(`${namespace}-local`),
    // Chrome and Edge only: copies into a folder of the computer, kept apart from the vault.
    backupFolders: createFsAccessBackupFolders({ namespace }),
    vaultFolders: null,
    // The web app's new versions come through its service worker (app/offline).
    updates: null,
    desktop: null,
    restoreVault: () => vaults.restore(),
    stageVault: () => vaults.stage('replace'),
    workspaces: {
      kind: 'storage',
      list: () => vaults.list(),
      active: () => vaults.active(),
      folderOf: (fs) => vaults.folderOf(fs),
      open: (id) => openFolder(store, id),
      create: () => vaults.create(),
      keepFolder: () => Promise.reject(keptInStorage()),
      stageNew: () => vaults.stage('add'),
      switchTo: (id) => vaults.switchTo(id),
      forget: (id) => vaults.forget(id),
    },
    recovery: (vaultId) =>
      (recoveryPage ??= createWebRecoveryPage({ namespace })).recovery(vaultId),
    storage: {
      persisted: () => orFallback(() => storage?.persisted(), false),
      // Firefox asks the user first; until they answer, this promise stays pending.
      requestPersist: () => orFallback(() => storage?.persist(), false),
      estimate: async () => {
        const estimate = await orFallback(() => storage?.estimate(), undefined)
        if (estimate?.usage === undefined || estimate.quota === undefined) return null
        return { usage: estimate.usage, quota: estimate.quota }
      },
    },
  }
}
