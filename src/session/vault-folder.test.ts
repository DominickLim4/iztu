import { describe, expect, it, vi } from 'vitest'
import {
  createMemoryPlatform,
  createMemoryVaultFS,
  createMemoryVaultFolders,
} from '@/platform/memory/memory'
import type { PickedVaultFolder } from '@/platform/types'
import { createVault, exportVault } from '@/vault'
import { createSession, vaultNameKey } from './session'

// On the computer the vault is a folder the person picks. These are the session's flows over a
// memory stand-in for that port: picking an empty folder, an existing vault, bringing a browser
// export into a folder, and a folder that went missing.

const now = new Date('2026-12-06T10:00:00.000Z')

function setup() {
  const folders = createMemoryVaultFolders()
  const platform = createMemoryPlatform({ vaultFolders: folders })
  const session = createSession(platform, { save: () => undefined, now: () => now })
  return { folders, platform, session }
}

async function picked(
  folders: ReturnType<typeof createMemoryVaultFolders>,
  name: string,
): Promise<PickedVaultFolder> {
  folders.nextPick(name)
  const folder = await folders.pick()
  if (folder === null) throw new Error('the memory dialog always picks the folder it was told')
  return folder
}

async function archive(): Promise<Uint8Array> {
  const fs = createMemoryVaultFS()
  await createVault(fs, now)
  await fs.write('notes/grafos.md', '# Grafos\n')
  return exportVault(fs)
}

describe('the vault folder on a computer', () => {
  it('asks for a folder before any vault exists', async () => {
    const { session } = setup()

    await session.open()

    expect(session.getSnapshot().state).toEqual({ status: 'first-run' })
    expect(session.vaultFolders()).not.toBeNull()
  })

  it('makes an empty folder a new vault and opens it', async () => {
    const { folders, session } = setup()
    await session.open()

    const result = await session.useFolder(await picked(folders, 'Estudos'))

    expect(result).toEqual({ ok: true })
    const state = session.getSnapshot().state
    expect(state.status).toBe('ready')
    expect(await folders.current()).toMatchObject({ name: 'Estudos' })
    expect(await folders.folder('Estudos').stat('.studydom/vault.json')).not.toBeNull()
  })

  it('opens a folder that already holds a vault, writing nothing', async () => {
    const { folders, session } = setup()
    const existing = await createVault(folders.folder('Drive'), now)
    await folders.folder('Drive').write('notes/a.md', 'a')
    await session.open()

    const result = await session.useFolder(await picked(folders, 'Drive'))

    expect(result).toEqual({ ok: true })
    const state = session.getSnapshot().state
    expect(state.status === 'ready' && state.vault.info.vaultId).toBe(existing.info.vaultId)
    expect((await folders.folder('Drive').readText('notes/a.md')).text).toBe('a')
  })

  it('refuses a folder that holds other files, and stays where it was', async () => {
    const { folders, session } = setup()
    await folders.folder('Documentos').write('carta.docx', 'x')
    await session.open()

    const result = await session.useFolder(await picked(folders, 'Documentos'))

    expect(result).toEqual({ ok: false, failure: { kind: 'folder', problem: 'not-empty' } })
    expect(session.getSnapshot().state).toEqual({ status: 'first-run' })
    expect(await folders.current()).toBeNull()
    expect((await folders.folder('Documentos').list('')).map((entry) => entry.path)).toEqual([
      'carta.docx',
    ])
  })

  it('switches to another folder and leaves the previous one as it was', async () => {
    const { folders, session } = setup()
    await session.open()
    await session.useFolder(await picked(folders, 'Antigo'))
    const before = session.getSnapshot().state
    await folders.folder('Antigo').write('notes/a.md', 'kept')

    await session.useFolder(await picked(folders, 'Novo'))

    const after = session.getSnapshot().state
    expect(after.status).toBe('ready')
    expect(after.status === 'ready' && before.status === 'ready').toBe(true)
    if (after.status === 'ready' && before.status === 'ready') {
      expect(after.vault.info.vaultId).not.toBe(before.vault.info.vaultId)
    }
    expect((await folders.folder('Antigo').readText('notes/a.md')).text).toBe('kept')
    expect(await folders.current()).toMatchObject({ name: 'Novo' })
  })

  it('saves what the editor holds before switching folders', async () => {
    const { folders, session } = setup()
    await session.open()
    await session.useFolder(await picked(folders, 'Antigo'))
    const saved: string[] = []
    session.registerPendingWrite('notes/a.md', () => {
      saved.push('notes/a.md')
      return Promise.resolve(true)
    })

    await session.useFolder(await picked(folders, 'Novo'))

    expect(saved).toEqual(['notes/a.md'])
  })

  it('does not switch while some text cannot be saved', async () => {
    const { folders, session } = setup()
    await session.open()
    await session.useFolder(await picked(folders, 'Antigo'))
    session.registerPendingWrite('notes/a.md', () => Promise.resolve(false))

    const result = await session.useFolder(await picked(folders, 'Novo'))

    expect(result).toEqual({ ok: false, failure: { kind: 'folder', problem: 'unsaved' } })
    expect(await folders.current()).toMatchObject({ name: 'Antigo' })
  })

  it('brings a browser export into an empty folder and opens it there', async () => {
    const { folders, session } = setup()
    await session.open()

    const result = await session.importArchiveToFolder(
      await picked(folders, 'Estudos'),
      await archive(),
    )

    expect(result).toEqual({ ok: true })
    expect(session.getSnapshot().state.status).toBe('ready')
    expect((await folders.folder('Estudos').readText('notes/grafos.md')).text).toBe('# Grafos\n')
    expect(await folders.current()).toMatchObject({ name: 'Estudos' })
  })

  it('brings an export only into an empty folder', async () => {
    const { folders, session } = setup()
    await createVault(folders.folder('Drive'), now)
    await session.open()

    const result = await session.importArchiveToFolder(
      await picked(folders, 'Drive'),
      await archive(),
    )

    expect(result).toEqual({ ok: false, failure: { kind: 'folder', problem: 'not-empty' } })
    expect(await folders.current()).toBeNull()
  })

  it('leaves no vault and no switch behind when the archive is refused', async () => {
    const { folders, session } = setup()
    await session.open()

    const result = await session.importArchiveToFolder(
      await picked(folders, 'Estudos'),
      Uint8Array.from([1, 2, 3]),
    )

    expect(result.ok).toBe(false)
    expect(await folders.current()).toBeNull()
    expect(await folders.folder('Estudos').list('')).toEqual([])
  })

  it('says the folder is missing when the folder in use cannot be found', async () => {
    const { folders, session } = setup()
    await session.open()
    await session.useFolder(await picked(folders, 'Drive'))
    folders.lose('Drive')

    await session.open()

    expect(session.getSnapshot().state).toEqual({
      status: 'error',
      problem: { kind: 'folder-missing' },
    })
  })

  it('never makes a vault of a whole drive or a folder it cannot use', async () => {
    const { session, folders } = setup()
    await session.open()

    for (const contents of ['drive', 'unusable', 'other'] as const) {
      const result = await session.useFolder({ path: 'E:\\', name: 'E:\\', contents })
      expect(result.ok).toBe(false)
    }
    expect(await folders.current()).toBeNull()
  })

  it('has no folders in the browser', async () => {
    const session = createSession(createMemoryPlatform(), { save: () => undefined })

    expect(session.vaultFolders()).toBeNull()
    expect(await session.useFolder({ path: 'x', name: 'x', contents: 'empty' })).toEqual({
      ok: false,
      failure: { kind: 'folder', problem: 'unsupported' },
    })
  })
})

describe('the vault folders kept on a computer', () => {
  /** A session on the folder `Atual`, and the folder vaults it manages. */
  async function opened() {
    const { folders, platform, session } = setup()
    await session.open()
    await session.useFolder(await picked(folders, 'Atual'))
    const vaults = session.vaults()
    if (vaults?.kind !== 'folders') throw new Error('a computer keeps its vaults in folders')
    return { folders, platform, session, vaults }
  }

  function openVaultId(session: ReturnType<typeof setup>['session']): string {
    const { state } = session.getSnapshot()
    if (state.status !== 'ready') throw new Error('not ready')
    return state.vault.info.vaultId
  }

  const shown = async (vaults: { list: () => Promise<{ folderName?: string; open: boolean }[]> }) =>
    (await vaults.list()).map(({ folderName, open }) => ({ folderName, open }))

  it('lists the folder in use first, marked open, with the name this device gave it', async () => {
    const { platform, session, vaults } = await opened()
    await platform.local.set(vaultNameKey(openVaultId(session)), 'Faculdade')

    const list = await vaults.list()

    expect(list).toEqual([
      {
        id: 'C:\\Pastas\\Atual',
        folderName: 'Atual',
        vaultId: openVaultId(session),
        createdAt: now.toISOString(),
        active: true,
        open: true,
        name: 'Faculdade',
      },
    ])
  })

  it('keeps a picked folder holding a vault without opening it, writing nothing into it', async () => {
    const { folders, session, vaults } = await opened()
    const before = openVaultId(session)
    const other = await createVault(folders.folder('Drive'), now)
    const listened = vi.fn()
    vaults.subscribe(listened)

    const result = await vaults.keep(await picked(folders, 'Drive'))

    expect(result).toEqual({ ok: true, id: 'C:\\Pastas\\Drive' })
    expect(openVaultId(session)).toBe(before)
    expect(await shown(vaults)).toEqual([
      { folderName: 'Atual', open: true },
      { folderName: 'Drive', open: false },
    ])
    expect((await vaults.list())[1]?.vaultId).toBe(other.info.vaultId)
    expect(listened).toHaveBeenCalled()
  })

  it('makes a new vault in a picked empty folder and keeps it, still on the folder in use', async () => {
    const { folders, session, vaults } = await opened()
    const before = openVaultId(session)

    const result = await vaults.keep(await picked(folders, 'Nova'))

    expect(result.ok).toBe(true)
    expect(openVaultId(session)).toBe(before)
    expect(await folders.folder('Nova').stat('.studydom/vault.json')).not.toBeNull()
  })

  it('refuses a folder kept already, the folder in use, and a folder of a vault kept already', async () => {
    const { folders, vaults } = await opened()
    await createVault(folders.folder('Drive'), now)
    await vaults.keep(await picked(folders, 'Drive'))
    // A copy of Atual's vault in another folder: the same vaultId.
    const copy = folders.folder('Copia')
    const info = await folders.folder('Atual').readText('.studydom/vault.json')
    await copy.write('.studydom/vault.json', info.text)

    expect(await vaults.keep(await picked(folders, 'Drive'))).toEqual({
      ok: false,
      failure: { kind: 'vaults', refusal: 'already-kept', folder: 'C:\\Pastas\\Drive' },
    })
    expect(await vaults.keep(await picked(folders, 'Atual'))).toEqual({
      ok: false,
      failure: { kind: 'vaults', refusal: 'already-kept', folder: 'C:\\Pastas\\Atual' },
    })
    expect(await vaults.keep(await picked(folders, 'Copia'))).toEqual({
      ok: false,
      failure: { kind: 'vaults', refusal: 'already-kept', folder: 'C:\\Pastas\\Atual' },
    })
    expect(await shown(vaults)).toHaveLength(2)
  })

  it('refuses a folder that cannot hold a vault, writing nothing', async () => {
    const { folders, vaults } = await opened()
    await folders.folder('Documentos').write('carta.docx', 'x')

    const result = await vaults.keep(await picked(folders, 'Documentos'))

    expect(result).toEqual({ ok: false, failure: { kind: 'folder', problem: 'not-empty' } })
    expect((await folders.folder('Documentos').list('')).map((entry) => entry.path)).toEqual([
      'carta.docx',
    ])
  })

  it('opens a kept folder after saving what the editor holds; the one before stays on the list', async () => {
    const { folders, session, vaults } = await opened()
    const other = await createVault(folders.folder('Drive'), now)
    await vaults.keep(await picked(folders, 'Drive'))
    const saved: string[] = []
    const stop = session.registerPendingWrite('notes/a.md', () => {
      saved.push(openVaultId(session))
      return Promise.resolve(true)
    })
    const before = openVaultId(session)

    const result = await vaults.switchTo('C:\\Pastas\\Drive')
    stop()

    expect(result).toEqual({ ok: true })
    expect(saved).toEqual([before])
    expect(openVaultId(session)).toBe(other.info.vaultId)
    expect(await shown(vaults)).toEqual([
      { folderName: 'Drive', open: true },
      { folderName: 'Atual', open: false },
    ])
  })

  it('does not open another folder while some text cannot be saved', async () => {
    const { folders, session, vaults } = await opened()
    await createVault(folders.folder('Drive'), now)
    await vaults.keep(await picked(folders, 'Drive'))
    session.registerPendingWrite('notes/a.md', () => Promise.resolve(false))

    const result = await vaults.switchTo('C:\\Pastas\\Drive')

    expect(result).toEqual({ ok: false, failure: { kind: 'folder', problem: 'unsaved' } })
    expect(await folders.current()).toMatchObject({ name: 'Atual' })
  })

  it('says a kept folder is not there now, and stays where it was', async () => {
    const { folders, vaults } = await opened()
    await createVault(folders.folder('Drive'), now)
    await vaults.keep(await picked(folders, 'Drive'))
    folders.lose('Drive')

    const result = await vaults.switchTo('C:\\Pastas\\Drive')

    expect(result).toEqual({ ok: false, failure: { kind: 'storage', code: 'not-found' } })
    expect(await folders.current()).toMatchObject({ name: 'Atual' })
    // Listed all the same, without a vault to tell: the Drive may just not be running.
    expect((await vaults.list())[1]).toMatchObject({ folderName: 'Drive', vaultId: null })
  })

  it('forgets a kept folder: off the list, its files and this device’s name for it untouched', async () => {
    const { folders, platform, vaults } = await opened()
    const other = await createVault(folders.folder('Drive'), now)
    await folders.folder('Drive').write('notes/a.md', 'fica')
    await vaults.keep(await picked(folders, 'Drive'))
    await vaults.rename(other.info.vaultId, 'Trabalho')

    const result = await vaults.forget('C:\\Pastas\\Drive')

    expect(result).toEqual({ ok: true })
    expect(await shown(vaults)).toEqual([{ folderName: 'Atual', open: true }])
    expect((await folders.folder('Drive').readText('notes/a.md')).text).toBe('fica')
    // Kept again later, it comes back with its name.
    expect(await platform.local.get(vaultNameKey(other.info.vaultId))).toBe('Trabalho')
  })

  it('never forgets the folder in use', async () => {
    const { vaults } = await opened()

    const result = await vaults.forget('C:\\Pastas\\Atual')

    expect(result).toEqual({
      ok: false,
      failure: { kind: 'vaults', refusal: 'active', folder: 'C:\\Pastas\\Atual' },
    })
    expect(await shown(vaults)).toHaveLength(1)
  })

  it('changes nothing while the list of kept folders does not read well', async () => {
    const { folders, vaults } = await opened()
    folders.breakList(true)
    const unreadable = { kind: 'vaults', refusal: 'registry-unreadable', folder: null }

    await expect(vaults.list()).rejects.toMatchObject({ code: 'registry-unreadable' })
    expect(await vaults.keep(await picked(folders, 'Nova'))).toEqual({
      ok: false,
      failure: unreadable,
    })
    expect(await folders.folder('Nova').list('')).toEqual([])
  })
})
