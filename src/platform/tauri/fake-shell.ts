import { lstat, mkdir, readFile, readdir, realpath, rename, rm, writeFile } from 'node:fs/promises'
import { basename, isAbsolute, join } from 'node:path'
import { VAULT_FOLDER_ID } from '@/platform/vault-registry'

// For tests only: the shell's vault folder and workspaces commands (src-tauri/src/vault_folder.rs
// and workspaces.rs) played in Node over real folders, so the desktop platform can be driven
// without the app. It follows the Rust side rule for rule; the Rust tests prove the Rust side.

const POINTER_FILE = 'vault-folder.json'
const REGISTRY_FILE = 'workspaces.json'
const MAX_FOLDERS = 1000
const MAX_REGISTRY_BYTES = 1024 * 1024
const MAX_VAULT_INFO_BYTES = 64 * 1024

type FailureKind =
  'already-kept' | 'active' | 'not-kept' | 'registry-unreadable' | 'not-found' | 'unusable' | 'io'

/** What the shell rejects a command with, as Tauri hands it to the page. */
interface Failure {
  kind: FailureKind
  folder?: string
  vaultId?: string
}

interface Entry {
  path: string
  vaultId: string
  since: number
}

interface Loaded {
  folders: Entry[]
  original: Buffer | null
}

/** Thrown inside the fake; `invoke` rejects with its `failure`, as Tauri rejects with the value. */
class Refused extends Error {
  constructor(readonly failure: Failure) {
    super(failure.kind)
  }
}

function failure(kind: FailureKind, folder?: string, vaultId?: string): Refused {
  return new Refused({
    kind,
    ...(folder === undefined ? {} : { folder }),
    ...(vaultId === undefined ? {} : { vaultId }),
  })
}

function plainPath(path: string): boolean {
  return isAbsolute(path) && !path.split(/[\\/]/).some((part) => part === '..' || part === '.')
}

async function kindOf(path: string): Promise<'missing' | 'dir' | 'other'> {
  try {
    const stat = await lstat(path)
    return stat.isDirectory() && !stat.isSymbolicLink() ? 'dir' : 'other'
  } catch {
    return 'missing'
  }
}

async function checkFolder(path: string): Promise<'ok' | 'missing' | 'unusable'> {
  if (!plainPath(path)) return 'unusable'
  const kind = await kindOf(path)
  return kind === 'dir' ? 'ok' : kind === 'missing' ? 'missing' : 'unusable'
}

async function smallFile(path: string, max: number): Promise<Buffer | null> {
  try {
    const stat = await lstat(path)
    if (!stat.isFile() || stat.size > max) return null
    return await readFile(path)
  } catch {
    return null
  }
}

async function vaultInfo(
  folder: string,
): Promise<{ vaultId: string; createdAt: string | null } | null> {
  if ((await kindOf(join(folder, '.studydom'))) !== 'dir') return null
  const bytes = await smallFile(join(folder, '.studydom', 'vault.json'), MAX_VAULT_INFO_BYTES)
  if (bytes === null) return null
  try {
    const data = JSON.parse(bytes.toString('utf8')) as { vaultId?: unknown; createdAt?: unknown }
    if (typeof data.vaultId !== 'string' || !VAULT_FOLDER_ID.test(data.vaultId)) return null
    const createdAt =
      typeof data.createdAt === 'string' && data.createdAt.length <= 64 ? data.createdAt : null
    return { vaultId: data.vaultId, createdAt }
  } catch {
    return null
  }
}

async function contents(path: string): Promise<'empty' | 'vault' | 'other'> {
  const names = await readdir(path)
  if (names.length === 0) return 'empty'
  return (await smallFile(join(path, '.studydom', 'vault.json'), Infinity)) === null
    ? 'other'
    : 'vault'
}

async function sameFolder(a: string, b: string): Promise<boolean> {
  if (a === b) return true
  try {
    return (await realpath(a)) === (await realpath(b))
  } catch {
    return false
  }
}

async function keptFolder(path: string) {
  const info = (await checkFolder(path)) === 'ok' ? await vaultInfo(path) : null
  return {
    path,
    name: basename(path),
    vaultId: info?.vaultId ?? null,
    createdAt: info?.createdAt ?? null,
  }
}

function parse(bytes: Buffer): Entry[] | null {
  let data: unknown
  try {
    data = JSON.parse(bytes.toString('utf8'))
  } catch {
    return null
  }
  if (typeof data !== 'object' || data === null) return null
  const registry = data as Record<string, unknown>
  const keys = Object.keys(registry).sort().join()
  if (keys !== 'folders,v' || registry['v'] !== 1 || !Array.isArray(registry['folders'])) {
    return null
  }
  const folders = registry['folders'] as unknown[]
  if (folders.length > MAX_FOLDERS) return null
  const entries: Entry[] = []
  for (const item of folders) {
    if (typeof item !== 'object' || item === null) return null
    const entry = item as Record<string, unknown>
    const { path, vaultId, since } = entry
    if (
      Object.keys(entry).sort().join() !== 'path,since,vaultId' ||
      typeof path !== 'string' ||
      !plainPath(path) ||
      typeof vaultId !== 'string' ||
      !VAULT_FOLDER_ID.test(vaultId) ||
      typeof since !== 'number' ||
      !Number.isInteger(since) ||
      since < 0 ||
      entries.some((before) => before.path === path)
    ) {
      return null
    }
    entries.push({ path, vaultId, since })
  }
  return entries
}

export class FakeShell {
  /** The folder in use (vault-folder.json). */
  current: string | null = null
  /** Folders picked in the dialog in this run. */
  readonly picked = new Set<string>()
  /** What the dialog gives next; null: the person cancels. */
  nextPick: string | null = null
  readonly calls: string[] = []
  restarts = 0

  constructor(readonly dataDir: string) {}

  /** Records `folder` as the folder in use, as an earlier run of the app left it. */
  async chooseAtStart(folder: string): Promise<void> {
    await this.writePointer(folder)
    this.current = folder
  }

  async invoke(command: string, args: Record<string, unknown> = {}): Promise<unknown> {
    try {
      return await this.run(command, args)
    } catch (error) {
      // Tauri rejects with the command's error value itself, not an Error.
      throw error instanceof Refused ? error.failure : error
    }
  }

  private async run(command: string, args: Record<string, unknown>): Promise<unknown> {
    this.calls.push(command)
    const path = typeof args['path'] === 'string' ? args['path'] : ''
    switch (command) {
      case 'vault_folder_current':
        return this.current === null ? null : { path: this.current, name: basename(this.current) }
      case 'vault_folder_reopen':
        return (
          this.current !== null &&
          (await checkFolder(this.current)) === 'ok' &&
          (await contents(this.current)) === 'vault'
        )
      case 'vault_folder_pick':
        return this.pick()
      case 'vault_folder_use':
        return this.use(path)
      case 'app_restart':
        this.restarts += 1
        return null
      case 'workspaces_list':
        return this.list()
      case 'workspaces_keep':
        return this.keep(path, Date.now())
      case 'workspaces_forget':
        await this.forget(path)
        return null
      case 'workspaces_switch':
        return this.switch(path, Date.now())
      default:
        throw new Error(`unexpected command ${command}`)
    }
  }

  // ---- the files of the app's data folder ------------------------------------------------

  private async writeAtomically(name: string, bytes: string | Buffer): Promise<void> {
    try {
      await mkdir(this.dataDir, { recursive: true })
      const temp = join(this.dataDir, `${name}.tmp`)
      await writeFile(temp, bytes)
      await rename(temp, join(this.dataDir, name))
    } catch {
      throw failure('io')
    }
  }

  private writePointer(folder: string): Promise<void> {
    return this.writeAtomically(POINTER_FILE, JSON.stringify({ v: 1, path: folder }))
  }

  private save(folders: Entry[]): Promise<void> {
    return this.writeAtomically(REGISTRY_FILE, `${JSON.stringify({ v: 1, folders }, null, 2)}\n`)
  }

  private async load(): Promise<Loaded> {
    const file = join(this.dataDir, REGISTRY_FILE)
    if ((await kindOf(file)) === 'missing') return { folders: [], original: null }
    const bytes = await smallFile(file, MAX_REGISTRY_BYTES)
    const folders = bytes === null ? null : parse(bytes)
    if (folders === null || bytes === null) throw failure('registry-unreadable')
    return { folders, original: bytes }
  }

  // ---- the commands -------------------------------------------------------------------------

  private async pick() {
    const path = this.nextPick
    if (path === null) return null
    const checked = await checkFolder(path)
    const found = checked === 'ok' ? await contents(path) : 'unusable'
    if (found === 'empty' || found === 'vault') this.picked.add(path)
    return { path, name: basename(path), contents: found }
  }

  private async use(path: string): Promise<boolean> {
    if (!this.picked.has(path) && this.current !== path) {
      throw new Error('this folder was not picked in this run of the app')
    }
    if ((await checkFolder(path)) !== 'ok' || (await contents(path)) !== 'vault') {
      throw new Error('this folder does not hold a vault')
    }
    const target = await vaultInfo(path)
    const loaded = await this.load().catch(() => null)
    try {
      if (loaded !== null && target !== null) {
        await this.moveActive(loaded, this.current, path, target.vaultId, Date.now())
      } else {
        await this.writePointer(path)
      }
    } catch {
      throw new Error('the vault folder could not be recorded')
    }
    const restart = this.current !== null && this.current !== path
    this.current = path
    return restart
  }

  private async list() {
    const { folders } = await this.load()
    const others = []
    for (const entry of folders) {
      if (this.current !== null && (await sameFolder(entry.path, this.current))) continue
      others.push(await keptFolder(entry.path))
    }
    return {
      active: this.current === null ? null : await keptFolder(this.current),
      others,
    }
  }

  private async vaultFolder(path: string): Promise<string> {
    const checked = await checkFolder(path)
    if (checked === 'missing') throw failure('not-found')
    if (checked !== 'ok' || (await contents(path)) !== 'vault') throw failure('unusable')
    const info = await vaultInfo(path)
    if (info === null) throw failure('unusable')
    return info.vaultId
  }

  private async listedVaultId(entry: Entry): Promise<string> {
    return (await vaultInfo(entry.path))?.vaultId ?? entry.vaultId
  }

  private async keep(path: string, now: number) {
    if (!this.picked.has(path)) throw failure('unusable')
    const vaultId = await this.vaultFolder(path)
    const { folders } = await this.load()
    const active = this.current
    if (active !== null) {
      if (await sameFolder(path, active)) throw failure('already-kept', active, vaultId)
      if ((await vaultInfo(active))?.vaultId === vaultId) {
        throw failure('already-kept', active, vaultId)
      }
    }
    for (const entry of folders) {
      if (await sameFolder(entry.path, path)) throw failure('already-kept', entry.path, vaultId)
    }
    for (const entry of folders) {
      if ((await this.listedVaultId(entry)) === vaultId) {
        throw failure('already-kept', entry.path, vaultId)
      }
    }
    if (folders.length >= MAX_FOLDERS) throw failure('io')
    await this.save([...folders, { path, vaultId, since: now }])
    return keptFolder(path)
  }

  private async forget(path: string): Promise<void> {
    if (!plainPath(path)) throw failure('not-kept')
    if (this.current !== null && (await sameFolder(path, this.current))) throw failure('active')
    const { folders } = await this.load()
    const left: Entry[] = []
    for (const entry of folders) if (!(await sameFolder(entry.path, path))) left.push(entry)
    if (left.length !== folders.length) await this.save(left)
  }

  private async switch(path: string, now: number): Promise<boolean> {
    if (!plainPath(path)) throw failure('not-kept')
    const active = this.current
    if (active !== null && (await sameFolder(path, active))) return false
    const loaded = await this.load()
    let listed: Entry | undefined
    for (const entry of loaded.folders) {
      if (await sameFolder(entry.path, path)) {
        listed = entry
        break
      }
    }
    if (listed === undefined) throw failure('not-kept')
    const target = listed.path
    const targetId = await this.vaultFolder(target)
    if (active !== null && (await vaultInfo(active))?.vaultId === targetId) {
      throw failure('already-kept', active, targetId)
    }
    for (const entry of loaded.folders) {
      if (
        !(await sameFolder(entry.path, target)) &&
        (await this.listedVaultId(entry)) === targetId
      ) {
        throw failure('already-kept', entry.path, targetId)
      }
    }
    await this.moveActive(loaded, active, target, targetId, now)
    this.current = target
    return true
  }

  private async previousEntry(
    folders: Entry[],
    previous: string | null,
    target: string,
    targetId: string,
    now: number,
  ): Promise<Entry | null> {
    if (previous === null || (await sameFolder(previous, target))) return null
    if (folders.length >= MAX_FOLDERS) return null
    let vaultId: string
    try {
      vaultId = await this.vaultFolder(previous)
    } catch {
      return null
    }
    if (vaultId === targetId) return null
    for (const entry of folders) {
      if (
        (await sameFolder(entry.path, previous)) ||
        (await this.listedVaultId(entry)) === vaultId
      ) {
        return null
      }
    }
    return { path: previous, vaultId, since: now }
  }

  private async moveActive(
    loaded: Loaded,
    previous: string | null,
    target: string,
    targetId: string,
    now: number,
  ): Promise<void> {
    const added = await this.previousEntry(loaded.folders, previous, target, targetId, now)
    const during = added === null ? loaded.folders : [...loaded.folders, added]
    if (added !== null) await this.save(during)
    try {
      await this.writePointer(target)
    } catch (error) {
      if (added !== null) {
        if (loaded.original === null) await rm(join(this.dataDir, REGISTRY_FILE), { force: true })
        else await this.writeAtomically(REGISTRY_FILE, loaded.original).catch(() => undefined)
      }
      throw error
    }
    const after: Entry[] = []
    for (const entry of during) {
      if (
        !(await sameFolder(entry.path, target)) &&
        (await this.listedVaultId(entry)) !== targetId
      ) {
        after.push(entry)
      }
    }
    if (after.length !== during.length) await this.save(after).catch(() => undefined)
  }
}
