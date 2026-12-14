import {
  VaultFsError,
  WorkspacesError,
  isUsableFolder,
  type KeptVault,
  type DesktopSystem,
  type PickedVaultFolder,
  type StagedVault,
  type VaultFS,
  type VaultFolder,
  type VaultFolderContents,
  type VaultFolders,
  type VaultPath,
  type Workspaces,
} from '@/platform/types'
import { readVaultInfo } from '@/platform/vault-registry'
import { createVault } from '@/vault/vault'

/** The folders of a pretend computer, for tests of the desktop flows. */
export interface MemoryVaultFolders extends VaultFolders {
  /**
   * What the next pick() answers: that folder (made empty if new), or null as a cancel. A
   * `refused` kind stands for a folder the real dialog would report as such (a whole drive, a
   * link to another folder).
   */
  nextPick(name: string | null, refused?: 'drive' | 'system' | 'unusable'): void
  /** A folder's files, as another program sees them; made empty if new. */
  folder(name: string): VaultFS
  /** The folder goes away (moved, or the Drive is not running). */
  lose(name: string): void
  /** For the platform: the vault in the folder in use (see Platform.restoreVault). */
  restore(): Promise<VaultFS | null>
  /**
   * The other vault folders this pretend computer keeps, as the desktop's Workspaces keeps them
   * (`kind: 'folders'`): the folder in use first, a folder enters the list only from the dialog or
   * as the folder in use before a switch, and forgetting never touches a folder.
   */
  readonly workspaces: Workspaces
  /** The list of kept folders stops reading well (true) or reads again (false). */
  breakList(broken: boolean): void
}

interface Handle {
  fs: VaultFS
  retire(): void
}

/** A handle that stops answering once retired, and tells its watchers the vault went away. */
function retirable(fs: VaultFS): Handle {
  let retired = false
  const watchers = new Set<(paths: VaultPath[]) => void>()
  const live = <T>(operation: () => Promise<T>): Promise<T> =>
    new Promise<T>((resolve) => {
      if (retired) throw new VaultFsError('unavailable', undefined, { detail: 'not in use' })
      resolve(operation())
    })
  return {
    fs: {
      list: (dir, opts) => live(() => fs.list(dir, opts)),
      stat: (path) => live(() => fs.stat(path)),
      readText: (path) => live(() => fs.readText(path)),
      readBytes: (path) => live(() => fs.readBytes(path)),
      write: (path, data, opts) => live(() => fs.write(path, data, opts)),
      rename: (from, to) => live(() => fs.rename(from, to)),
      remove: (path) => live(() => fs.remove(path)),
      watch(onChange) {
        const stop = fs.watch(onChange)
        watchers.add(onChange)
        return () => {
          stop()
          watchers.delete(onChange)
        }
      },
    },
    retire() {
      if (retired) return
      retired = true
      for (const watcher of watchers) {
        queueMicrotask(() => {
          watcher([''])
        })
      }
    },
  }
}

async function contentsOf(fs: VaultFS): Promise<VaultFolderContents> {
  if ((await fs.list('')).length === 0) return 'empty'
  return (await fs.stat('.studydom/vault.json')) === null ? 'other' : 'vault'
}

export function createMemoryVaultFolders(
  makeFs: () => VaultFS,
  system: DesktopSystem = 'windows',
): MemoryVaultFolders {
  const folders = new Map<string, VaultFS>()
  const lost = new Set<string>()
  let pickNext: string | null = null
  let pickRefused: 'drive' | 'system' | 'unusable' | undefined
  let current: string | null = null
  /** Handles given out for the folder in use; retired when another folder takes its place. */
  let active: Handle[] = []

  const folder = (name: string): VaultFS => {
    lost.delete(name)
    let fs = folders.get(name)
    if (fs === undefined) {
      fs = makeFs()
      folders.set(name, fs)
    }
    return fs
  }
  const pathOf = (name: string) => `C:\\Pastas\\${name}`
  const describe = (name: string): VaultFolder => ({ path: pathOf(name), name })
  /** The other folders kept, by name, in the order they were kept. */
  let kept: string[] = []
  let listBroken = false
  /** The folder behind each handle given out. */
  const behind = new WeakMap<VaultFS, string>()
  const nameOf = (id: string): string | null => {
    const prefix = pathOf('')
    return id.startsWith(prefix) ? id.slice(prefix.length) : null
  }
  const vaultIdOf = async (name: string): Promise<string | null> =>
    lost.has(name) ? null : ((await readVaultInfo(folder(name)))?.vaultId ?? null)
  const listed = async (name: string, active: boolean): Promise<KeptVault> => {
    const info = lost.has(name) ? null : await readVaultInfo(folder(name))
    return {
      id: pathOf(name),
      vaultId: info?.vaultId ?? null,
      createdAt: info?.createdAt ?? null,
      active,
      folderName: name,
    }
  }
  const readable = () => {
    if (listBroken) throw new WorkspacesError('registry-unreadable')
  }
  /** The folder (in use or kept) whose vault is `vaultId`, other than `except`. */
  const holding = async (vaultId: string, except: string): Promise<string | null> => {
    for (const other of current === null ? kept : [current, ...kept]) {
      if (other !== except && (await vaultIdOf(other)) === vaultId) return other
    }
    return null
  }
  /** `name` becomes the folder in use; the one before stays on the list when it holds another vault. */
  const takeUp = async (name: string) => {
    const before = current
    if (before === name) return
    const vaultId = await vaultIdOf(name)
    const beforeId = before === null ? null : await vaultIdOf(before)
    const others: string[] = []
    for (const other of kept) {
      if (other !== name && (vaultId === null || (await vaultIdOf(other)) !== vaultId)) {
        others.push(other)
      }
    }
    if (before !== null && beforeId !== null && beforeId !== vaultId && !others.includes(before)) {
      others.push(before)
    }
    kept = others
    for (const old of active) old.retire()
    active = []
    current = name
  }
  const workspaces: Workspaces = {
    kind: 'folders',
    async list() {
      readable()
      const listing = await Promise.all(kept.map((name) => listed(name, false)))
      return current === null ? listing : [await listed(current, true), ...listing]
    },
    active() {
      if (current === null) {
        return Promise.reject(new VaultFsError('unavailable', undefined, { detail: 'no folder' }))
      }
      return Promise.resolve(pathOf(current))
    },
    folderOf: (fs) => {
      const name = behind.get(fs)
      return name === undefined ? null : pathOf(name)
    },
    open(id) {
      if (current === null || nameOf(id) !== current) {
        return Promise.reject(new VaultFsError('unavailable', undefined, { detail: 'not in use' }))
      }
      return restore().then((fs) => {
        if (fs === null) throw new VaultFsError('unavailable', undefined)
        return fs
      })
    },
    create: () => Promise.reject(new VaultFsError('unavailable', undefined)),
    stageNew: () => Promise.reject(new VaultFsError('unavailable', undefined)),
    async keepFolder(picked) {
      if (!isUsableFolder(picked.contents)) {
        throw new VaultFsError('exists', undefined, { detail: 'the folder cannot hold a vault' })
      }
      const name = nameOf(picked.path)
      if (name === null || !folders.has(name)) {
        throw new VaultFsError(lost.has(name ?? '') ? 'not-found' : 'unavailable', undefined)
      }
      readable()
      if (name === current || kept.includes(name)) {
        throw new WorkspacesError('already-kept', { folder: picked.path })
      }
      const fs = folder(name)
      const found = await contentsOf(fs)
      if (found === 'other') throw new VaultFsError('exists', undefined)
      const made = found === 'empty' ? await createVault(fs) : null
      const vaultId = made?.info.vaultId ?? (await vaultIdOf(name))
      const twin = vaultId === null ? null : await holding(vaultId, name)
      if (twin !== null) {
        if (made !== null) await fs.remove('.studydom')
        throw new WorkspacesError('already-kept', {
          folder: pathOf(twin),
          ...(vaultId === null ? {} : { vaultId }),
        })
      }
      kept = [...kept, name]
      return listed(name, false)
    },
    async switchTo(id) {
      readable()
      const name = nameOf(id)
      if (name !== null && name === current) return
      if (name === null || !kept.includes(name))
        throw new WorkspacesError('not-kept', { folder: id })
      if (lost.has(name)) throw new VaultFsError('not-found', undefined)
      const vaultId = await vaultIdOf(name)
      if (vaultId === null) throw new VaultFsError('unavailable', undefined)
      const twin = await holding(vaultId, name)
      if (twin !== null)
        throw new WorkspacesError('already-kept', { folder: pathOf(twin), vaultId })
      await takeUp(name)
    },
    forget: (id) =>
      Promise.resolve().then(() => {
        readable()
        const name = nameOf(id)
        if (name !== null && name === current) throw new WorkspacesError('active', { folder: id })
        kept = kept.filter((other) => other !== name)
      }),
  }

  function restore(): Promise<VaultFS | null> {
    if (current === null) return Promise.resolve(null)
    if (lost.has(current)) {
      return Promise.reject(
        new VaultFsError('not-found', undefined, { detail: 'the vault folder is missing' }),
      )
    }
    const handle = retirable(folder(current))
    behind.set(handle.fs, current)
    active.push(handle)
    return Promise.resolve(handle.fs)
  }

  return {
    system,
    nextPick(name, refused) {
      pickNext = name
      pickRefused = refused
    },
    folder,
    lose(name) {
      lost.add(name)
      folders.delete(name)
    },
    current: () => Promise.resolve(current === null ? null : describe(current)),
    async pick(): Promise<PickedVaultFolder | null> {
      if (pickNext === null) return null
      const name = pickNext
      if (pickRefused !== undefined) return { ...describe(name), contents: pickRefused }
      return { ...describe(name), contents: await contentsOf(folder(name)) }
    },
    async stage(picked): Promise<StagedVault> {
      const name = picked.name
      if (!isUsableFolder(picked.contents) || (await contentsOf(folder(name))) === 'other') {
        throw new VaultFsError('exists', undefined, { detail: 'the folder holds other files' })
      }
      const handle = retirable(folder(name))
      behind.set(handle.fs, name)
      let state: 'staging' | 'committed' | 'discarded' = 'staging'
      return {
        fs: handle.fs,
        async commit() {
          if (state === 'committed') return
          if (state === 'discarded' || lost.has(name)) {
            throw new VaultFsError('unavailable', undefined)
          }
          state = 'committed'
          if (current !== name) {
            await takeUp(name)
            active = [handle]
          }
        },
        discard() {
          if (state === 'staging') {
            state = 'discarded'
            handle.retire()
          }
          return Promise.resolve()
        },
      }
    },
    restore,
    workspaces,
    breakList(broken) {
      listBroken = broken
    },
  }
}
