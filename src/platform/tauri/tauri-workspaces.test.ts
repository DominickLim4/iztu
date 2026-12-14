import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { ulid } from 'ulid'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createNodeDisk } from '@/platform/node/node-disk'
import type { KeptVaults, PlatformUnderTest } from '@/platform/testing/platform-contract'
import { expectVaultFsError } from '@/platform/testing/vaultfs-contract'
import { workspacesContract } from '@/platform/testing/workspaces-contract'
import {
  isVaultFsError,
  isWorkspacesError,
  type Platform,
  type VaultFS,
  type VaultPath,
  type Workspaces,
  type WorkspacesRefusal,
} from '@/platform/types'
import { FakeShell } from './fake-shell'

// The desktop platform's Workspaces over a stand-in for the shell's commands (fake-shell.ts, which
// plays src-tauri/src/workspaces.rs in Node), with the vault folders on real temporary folders.

const stand = vi.hoisted(() => ({ shell: null as FakeShell | null }))

vi.mock('@tauri-apps/api/core', () => ({
  invoke: (command: string, args?: Record<string, unknown>) => {
    if (stand.shell === null) return Promise.reject(new Error('no shell'))
    return stand.shell.invoke(command, args)
  },
}))
vi.mock('./tauri-disk', () => ({ createTauriDisk: () => createNodeDisk() }))
vi.mock('./shell', () => ({ currentSystem: () => 'macos', createTauriShell: () => null }))
vi.mock('./app-updates', () => ({ createTauriAppUpdates: () => null }))

const { createTauriPlatform } = await import('./tauri-platform')

const VAULT_INFO = '.studydom/vault.json'
const roots: string[] = []

afterAll(async () => {
  for (const root of roots) await rm(root, { recursive: true, force: true })
})

/** A computer: the app's data folder, a folder of vault folders, and the shell, which has
 *  `first` (an empty folder) as the folder in use. */
async function computer(): Promise<{ shell: FakeShell; root: string; folders: string }> {
  const root = await mkdtemp(join(tmpdir(), 'study-dom-workspaces-'))
  roots.push(root)
  const folders = join(root, 'folders')
  await mkdir(folders)
  const shell = new FakeShell(join(root, 'data'))
  const first = join(folders, ulid())
  await mkdir(first)
  await shell.chooseAtStart(first)
  stand.shell = shell
  return { shell, root, folders }
}

function keptVaults(shell: FakeShell, folders: string): KeptVaults {
  const registry = join(shell.dataDir, 'workspaces.json')
  return {
    folders: async () => (await readdir(folders)).map((name) => join(folders, name)).sort(),
    pointer: async () => {
      const text = await readFile(join(shell.dataDir, 'vault-folder.json'), 'utf8')
      return (JSON.parse(text) as { path: string }).path
    },
    readRegistry: () => readFile(registry, 'utf8').catch(() => null),
    writeRegistry: (text) =>
      text === null ? rm(registry, { force: true }) : writeFile(registry, text),
    plantFolder: async () => {
      const folder = join(folders, ulid())
      await mkdir(folder)
      await writeFile(join(folder, 'kept.md'), 'kept')
      return folder
    },
  }
}

const NOT_HERE = {
  create: 'a new vault on the computer is an empty folder the person picks (keepFolder)',
  stageNew:
    'an import as a new vault goes into a picked folder (VaultFolders.stage), which keeps the folder before',
  tabs: 'one window, and switching starts the app again: no tab reopens on the new vault',
  reach: 'the app reaches only the folder in use until it switches to another',
  forget: 'forgetting only takes a folder off the list; the folder stays on the computer',
  registry: 'workspaces.json lists the other folders by path, not the active one by id',
}

workspacesContract(
  'desktop folders',
  async (): Promise<PlatformUnderTest> => {
    const { shell, folders } = await computer()
    return {
      platform: createTauriPlatform(),
      storage: keptVaults(shell, folders),
      another: () => createTauriPlatform(),
    }
  },
  {
    skip: {
      'names the folder behind the handles it made, and no other': `${NOT_HERE.create} (folderOf has its own test)`,
      'creates a vault that is kept, not active, and survives the restores of every tab':
        NOT_HERE.create,
      'switches the active vault, tells the tabs on the old one, and keeps both': NOT_HERE.tabs,
      'lets a write started before a switch finish in its own vault or fail, never land in another':
        NOT_HERE.tabs,
      'adds a staged vault as the active one, keeping the vault active before': NOT_HERE.stageNew,
      'refuses to add a vault whose vaultId is already kept, leaving nothing behind':
        NOT_HERE.stageNew,
      'refuses to replace the active vault with one whose vaultId another kept vault has':
        "stageVault is the browser's; picking a folder of a kept vault takes its place on the list (Rust tests)",
      'forgets a kept vault that is not active, and its folder with it': NOT_HERE.forget,
      'refuses to forget the active vault, or a folder it does not keep': `${NOT_HERE.forget}, and a folder not on the list is nothing to forget`,
      'forgets without an error a kept vault whose folder is already gone, or one forgotten before':
        NOT_HERE.registry,
      'opens a kept vault by its folder, reading but not writing while it is not active':
        NOT_HERE.reach,
      'changes nothing while the registry does not read well': `${NOT_HERE.create} (its own test below)`,
    },
  },
)

// ---- the computer's own behavior --------------------------------------------------------------

function vaultJson(vaultId: string): string {
  return JSON.stringify({ schemaVersion: 1, vaultId, createdAt: '2026-12-13T10:00:00.000Z' })
}

/** A folder holding a vault of its own, with one note. */
async function vaultFolder(parent: string, vaultId = ulid()): Promise<string> {
  const folder = join(parent, ulid())
  await mkdir(join(folder, '.studydom'), { recursive: true })
  await writeFile(join(folder, '.studydom', 'vault.json'), vaultJson(vaultId))
  await writeFile(join(folder, 'nota.md'), 'minha nota')
  return folder
}

async function expectRefusal(promise: Promise<unknown>, code: WorkspacesRefusal) {
  const error = await promise.then(
    () => null,
    (reason: unknown) => reason,
  )
  expect(isWorkspacesError(error, code), `expected ${code}, got ${String(error)}`).toBe(true)
  return error
}

function spacesOf(platform: Platform): Workspaces {
  if (platform.workspaces === null) throw new Error('the computer keeps several vault folders')
  return platform.workspaces
}

describe('desktop workspaces', () => {
  let shell: FakeShell
  let folders: string
  let platform: Platform
  let spaces: Workspaces
  let active: string
  let fs: VaultFS
  const registry = () => readFile(join(shell.dataDir, 'workspaces.json'), 'utf8').catch(() => null)
  const pointer = () => readFile(join(shell.dataDir, 'vault-folder.json'), 'utf8')

  /** The person picks `folder` in the system's dialog. */
  async function pick(folder: string) {
    shell.nextPick = folder
    const picked = await platform.vaultFolders?.pick()
    if (picked === null || picked === undefined) throw new Error('nothing picked')
    return picked
  }

  beforeEach(async () => {
    ;({ shell, folders } = await computer())
    platform = createTauriPlatform()
    spaces = spacesOf(platform)
    active = await spaces.active()
    const restored = await platform.restoreVault()
    if (restored === null) throw new Error('a folder is in use')
    fs = restored
    await fs.write(VAULT_INFO, vaultJson(ulid()))
  })

  it('is the folders kind, and names the folder behind its own handles only', async () => {
    expect(spaces.kind).toBe('folders')
    expect(spaces.folderOf(fs)).toBe(active)
    expect(spaces.folderOf(await spaces.open(active))).toBe(active)
    expect(createTauriPlatform().workspaces?.folderOf(fs)).toBeNull()
  })

  it('keeps a picked vault folder, not active, and lists it after the folder in use', async () => {
    const other = await vaultFolder(folders)

    const kept = await spaces.keepFolder(await pick(other))

    // Its folder's own name comes with it: what the person reads first, before the whole path.
    expect(kept).toMatchObject({ id: other, active: false, folderName: basename(other) })
    expect(kept.vaultId).toMatch(/^[0-7][0-9A-Z]{25}$/)
    expect(
      (await spaces.list()).map((vault) => [vault.id, vault.active, vault.folderName]),
    ).toEqual([
      [active, true, basename(active)],
      [other, false, basename(other)],
    ])
    expect(JSON.parse(await pointer())).toEqual({ v: 1, path: active })
    expect(shell.restarts).toBe(0)
  })

  it('makes a new vault in a picked empty folder and keeps it', async () => {
    const empty = join(folders, 'novo')
    await mkdir(empty)

    const kept = await spaces.keepFolder(await pick(empty))

    const info = JSON.parse(await readFile(join(empty, VAULT_INFO), 'utf8')) as { vaultId: string }
    expect(kept).toMatchObject({ id: empty, vaultId: info.vaultId, active: false })
    expect(await readdir(empty)).toEqual(['.studydom'])
    expect(await readdir(join(empty, '.studydom'))).toEqual(['vault.json'])
  })

  it('refuses what it should not keep and writes nothing', async () => {
    const other = await vaultFolder(folders)
    await spaces.keepFolder(await pick(other))
    const before = await registry()

    // A folder the dialog reported as unfit: refused before anything is written.
    const messy = join(folders, 'messy')
    await mkdir(messy)
    await writeFile(join(messy, 'a.txt'), 'x')
    await expectVaultFsError(spaces.keepFolder(await pick(messy)), 'exists')
    // A folder never picked in this run.
    const unpicked = await vaultFolder(folders)
    const error = await spaces
      .keepFolder({ path: unpicked, name: 'x', contents: 'vault' })
      .catch((reason: unknown) => reason)
    expect(isVaultFsError(error, 'unavailable')).toBe(true)
    // The folder in use, a folder kept already, a copy of a kept vault.
    await expectRefusal(spaces.keepFolder(await pick(active)), 'already-kept')
    await expectRefusal(spaces.keepFolder(await pick(other)), 'already-kept')
    const listed = await spaces.list()
    const copy = await vaultFolder(folders, String(listed[1]?.vaultId))
    const twin = await expectRefusal(spaces.keepFolder(await pick(copy)), 'already-kept')
    expect(twin).toMatchObject({ folder: other })
    const copyOfActive = await vaultFolder(folders, String(listed[0]?.vaultId))
    expect(
      await expectRefusal(spaces.keepFolder(await pick(copyOfActive)), 'already-kept'),
    ).toMatchObject({ folder: active })

    expect(await registry()).toBe(before)
  })

  it('writes nothing into an empty folder while the list does not read well', async () => {
    await writeFile(join(shell.dataDir, 'workspaces.json'), '{"v":2,"folders":[]}')
    const empty = join(folders, 'novo')
    await mkdir(empty)

    await expectRefusal(spaces.keepFolder(await pick(empty)), 'registry-unreadable')

    expect(await readdir(empty)).toEqual([])
  })

  it('leaves an empty folder empty again when keeping it fails after its vault was written', async () => {
    const empty = join(folders, 'novo')
    await mkdir(empty)
    const picked = await pick(empty)
    // The list cannot be written: it is written beside itself first.
    await mkdir(join(shell.dataDir, 'workspaces.json.tmp'))

    await expectVaultFsError(spaces.keepFolder(picked), 'io')

    expect(await readdir(empty)).toEqual([])
    expect(await registry()).toBeNull()
  })

  it('switches to a kept folder: writes the folder in use, stops the handles and starts the app again', async () => {
    const other = await vaultFolder(folders)
    await spaces.keepFolder(await pick(other))
    const seen: VaultPath[][] = []
    fs.watch((paths) => {
      seen.push(paths)
    })

    await spaces.switchTo(other)

    expect(shell.restarts).toBe(1)
    expect(JSON.parse(await pointer())).toEqual({ v: 1, path: other })
    expect(seen).toContainEqual([''])
    await expectVaultFsError(fs.write('notes/late.md', 'late'), 'unavailable')
    // The app, started again, opens the new folder; the one before stays kept, as it was.
    const after = createTauriPlatform()
    const reopened = await after.restoreVault()
    expect(reopened === null ? null : spacesOf(after).folderOf(reopened)).toBe(other)
    expect((await spacesOf(after).list()).map((vault) => [vault.id, vault.active])).toEqual([
      [other, true],
      [active, false],
    ])
    expect(await readdir(active)).toContain('.studydom')
  })

  it('changes nothing and stays open when the folder in use cannot be written', async () => {
    const other = await vaultFolder(folders)
    await spaces.keepFolder(await pick(other))
    const before = { registry: await registry(), pointer: await pointer() }
    await mkdir(join(shell.dataDir, 'vault-folder.json.tmp'))

    await expectVaultFsError(spaces.switchTo(other), 'io')

    expect(shell.restarts).toBe(0)
    expect({ registry: await registry(), pointer: await pointer() }).toEqual(before)
    await fs.write('notes/still.md', 'still writable')
  })

  it('refuses to switch to a kept folder that now holds the vault in use', async () => {
    const other = await vaultFolder(folders)
    await spaces.keepFolder(await pick(other))
    const [own] = await spaces.list()
    await writeFile(join(other, VAULT_INFO), vaultJson(String(own?.vaultId)))

    const error = await expectRefusal(spaces.switchTo(other), 'already-kept')

    expect(error).toMatchObject({ folder: active, vaultId: own?.vaultId })
    expect(shell.restarts).toBe(0)
  })

  it('forgets a kept folder without touching it, and refuses the folder in use', async () => {
    const other = await vaultFolder(folders)
    await spaces.keepFolder(await pick(other))

    await expectRefusal(spaces.forget(active), 'active')
    await spaces.forget(other)
    await spaces.forget(other)

    expect((await spaces.list()).map((vault) => vault.id)).toEqual([active])
    expect(await readFile(join(other, 'nota.md'), 'utf8')).toBe('minha nota')
    expect(await readdir(folders)).toContain(other.slice(folders.length + 1))
  })

  it('refuses every change while the list does not read well, and writes nothing over it', async () => {
    const other = await vaultFolder(folders)
    await spaces.keepFolder(await pick(other))
    const broken = JSON.stringify({ v: 1, folders: [], extra: true })
    await writeFile(join(shell.dataDir, 'workspaces.json'), broken)

    await expectRefusal(spaces.list(), 'registry-unreadable')
    await expectRefusal(
      spaces.keepFolder(await pick(await vaultFolder(folders))),
      'registry-unreadable',
    )
    await expectRefusal(spaces.switchTo(other), 'registry-unreadable')
    await expectRefusal(spaces.forget(other), 'registry-unreadable')

    expect(await registry()).toBe(broken)
    expect(JSON.parse(await pointer())).toEqual({ v: 1, path: active })
    expect(shell.restarts).toBe(0)
  })

  it('reaches only the folder in use, and leaves making vaults to folders the person picks', async () => {
    const other = await vaultFolder(folders)
    await spaces.keepFolder(await pick(other))

    await expectVaultFsError(spaces.open(other), 'unavailable')
    await expectVaultFsError(spaces.create(), 'unavailable')
    await expectVaultFsError(spaces.stageNew(), 'unavailable')
  })

  it('keeps the folder used before when another folder is chosen in the dialog', async () => {
    const other = await vaultFolder(folders)
    const folderApi = platform.vaultFolders
    if (folderApi === null) throw new Error('the computer has vault folders')

    const staged = await folderApi.stage(await pick(other))
    await staged.commit()

    expect(shell.restarts).toBe(1)
    const after = createTauriPlatform()
    expect((await spacesOf(after).list()).map((vault) => [vault.id, vault.active])).toEqual([
      [other, true],
      [active, false],
    ])
  })
})

describe('desktop workspaces before a folder is chosen', () => {
  it('has no active folder and lists nothing', async () => {
    const root = await mkdtemp(join(tmpdir(), 'study-dom-workspaces-'))
    roots.push(root)
    stand.shell = new FakeShell(join(root, 'data'))
    const spaces = spacesOf(createTauriPlatform())

    await expectVaultFsError(spaces.active(), 'unavailable')
    expect(await spaces.list()).toEqual([])
  })
})
