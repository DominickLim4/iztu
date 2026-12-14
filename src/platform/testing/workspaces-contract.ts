import { ulid } from 'ulid'
import { beforeEach, describe, expect, it as vitestIt } from 'vitest'
import {
  isWorkspacesError,
  type Platform,
  type VaultFS,
  type VaultPath,
  type Workspaces,
  type WorkspacesRefusal,
} from '@/platform/types'
import type { PlatformUnderTest, KeptVaults } from './platform-contract'
import { expectVaultFsError } from './vaultfs-contract'

const VAULT_INFO = '.studydom/vault.json'

function vaultInfo(vaultId: string): string {
  return JSON.stringify({ schemaVersion: 1, vaultId, createdAt: '2026-12-13T10:00:00.000Z' })
}

async function restore(platform: Platform): Promise<VaultFS> {
  const fs = await platform.restoreVault()
  if (fs === null) throw new Error('this platform keeps its vault itself and must restore it')
  return fs
}

function workspacesOf(platform: Platform): Workspaces {
  if (platform.workspaces === null) throw new Error('this platform keeps several vaults')
  return platform.workspaces
}

async function paths(fs: VaultFS): Promise<VaultPath[]> {
  return (await fs.list('', { recursive: true })).map((entry) => entry.path)
}

async function registeredIds(storage: KeptVaults): Promise<string[]> {
  const text = await storage.readRegistry()
  if (text === null) return []
  const registry = JSON.parse(text) as { vaults: { id: string }[] }
  return registry.vaults.map((entry) => entry.id).sort()
}

async function expectRefusal(promise: Promise<unknown>, code: WorkspacesRefusal) {
  const error = await promise.then(
    () => null,
    (reason: unknown) => reason,
  )
  expect(
    isWorkspacesError(error, code),
    `expected WorkspacesError(${code}), got ${String(error)}`,
  ).toBe(true)
  return error
}

export interface WorkspacesContractOptions {
  /**
   * Cases that do not apply to this platform, by title, each with the reason (shown in the
   * skipped test's name). A title that names no case fails the run.
   */
  skip?: Readonly<Record<string, string>>
}

/**
 * Behavior shared by platforms that keep several vaults (browser, memory; the computer's folders,
 * where the cases it cannot follow are skipped with the reason): the vaults kept side by side,
 * switching between them, adding one, forgetting one. `make` returns a platform with no vault yet
 * (on the computer: an empty vault folder chosen); `another()` is another tab (or worker) on the
 * same storage.
 */
export function workspacesContract(
  name: string,
  make: () => Promise<PlatformUnderTest>,
  options: WorkspacesContractOptions = {},
): void {
  const skip = options.skip ?? {}
  const titles = new Set<string>()
  const it = (title: string, test: () => Promise<void>) => {
    titles.add(title)
    const reason = skip[title]
    if (reason === undefined) vitestIt(title, test)
    else vitestIt.skip(`${title} (not here: ${reason})`, test)
  }

  describe(`Workspaces contract: ${name}`, { timeout: 30_000 }, () => {
    let platform: Platform
    let storage: KeptVaults
    let another: () => Platform
    let spaces: Workspaces

    beforeEach(async () => {
      ;({ platform, storage, another } = await make())
      spaces = workspacesOf(platform)
    })

    /** The active vault, with a vault.json of its own; returns its handle and vaultId. */
    async function activeVault(): Promise<{ fs: VaultFS; vaultId: string; id: string }> {
      const fs = await restore(platform)
      const vaultId = ulid()
      await fs.write(VAULT_INFO, vaultInfo(vaultId))
      await fs.write('notes/a.md', 'first vault')
      return { fs, vaultId, id: await spaces.active() }
    }

    it('lists the active vault, with what its vault.json says', async () => {
      const { vaultId, id } = await activeVault()

      // A computer also names the folder (folderName); a browser's vaults have none to name.
      const listed = (await spaces.list()).map(({ folderName, ...vault }) => {
        expect(folderName === undefined || folderName.length > 0).toBe(true)
        return vault
      })
      expect(listed).toEqual([{ id, vaultId, createdAt: '2026-12-13T10:00:00.000Z', active: true }])
      expect(await storage.pointer()).toBe(id)
    })

    it('names the folder behind the handles it made, and no other', async () => {
      const { fs, id } = await activeVault()
      const created = await spaces.create()

      expect(spaces.folderOf(fs)).toBe(id)
      expect(spaces.folderOf(await spaces.open(created.id))).toBe(created.id)
      expect(workspacesOf(another()).folderOf(fs)).toBe(id)
      const foreign = (await make()).platform
      expect(spaces.folderOf(await restore(foreign))).toBeNull()
    })

    it('creates a vault that is kept, not active, and survives the restores of every tab', async () => {
      const { fs, vaultId, id } = await activeVault()

      const created = await spaces.create()

      expect(created.active).toBe(false)
      expect(created.id).not.toBe(id)
      expect(created.vaultId).not.toBeNull()
      expect(created.vaultId).not.toBe(vaultId)
      expect(await storage.pointer()).toBe(id)
      expect((await (await spaces.open(created.id)).readText(VAULT_INFO)).text).toContain(
        String(created.vaultId),
      )
      await restore(platform)
      await restore(another())
      await restore(another())
      expect(await storage.folders()).toEqual([id, created.id].sort())
      expect(await registeredIds(storage)).toEqual([id, created.id].sort())
      expect(await spaces.list()).toEqual([
        { id, vaultId, createdAt: '2026-12-13T10:00:00.000Z', active: true },
        created,
      ])
      expect((await fs.readText('notes/a.md')).text).toBe('first vault')
    })

    it('switches the active vault, tells the tabs on the old one, and keeps both', async () => {
      const { fs: old, id } = await activeVault()
      const created = await spaces.create()
      const tab = another()
      const inTab = await restore(tab)
      const seen: VaultPath[][] = []
      inTab.watch((changed) => {
        seen.push(changed)
      })

      await spaces.switchTo(created.id)

      expect(await storage.pointer()).toBe(created.id)
      expect(await spaces.active()).toBe(created.id)
      await expect.poll(() => seen).toContainEqual([''])
      // The tab opens again, now on the new vault; the old one is kept as it was.
      const reopened = await restore(tab)
      expect(workspacesOf(tab).folderOf(reopened)).toBe(created.id)
      expect(await paths(reopened)).toEqual(['.studydom', VAULT_INFO])
      await expectVaultFsError(inTab.write('notes/late.md', 'late'), 'unavailable')
      await expectVaultFsError(old.write('notes/late.md', 'late'), 'unavailable')
      expect((await old.readText('notes/a.md')).text).toBe('first vault')
      expect(await storage.folders()).toEqual([id, created.id].sort())
      expect((await spaces.list()).map((vault) => [vault.id, vault.active])).toEqual([
        [id, false],
        [created.id, true],
      ])

      await workspacesOf(tab).switchTo(id)
      expect((await (await restore(platform)).readText('notes/a.md')).text).toBe('first vault')
    })

    it('lets a write started before a switch finish in its own vault or fail, never land in another', async () => {
      const { fs: old } = await activeVault()
      const created = await spaces.create()
      const tab = await restore(another())

      const writes = Array.from({ length: 8 }, (_, index) =>
        tab.write(`notes/w${String(index)}.md`, String(index)).then(
          () => 'written' as const,
          (error: unknown) => error,
        ),
      )
      const switching = workspacesOf(another()).switchTo(created.id)
      const outcomes = await Promise.all(writes)
      await switching

      const written = (await paths(old)).filter((path) => path.startsWith('notes/w'))
      outcomes.forEach((outcome, index) => {
        if (outcome === 'written') expect(written).toContain(`notes/w${String(index)}.md`)
        else expect(outcome).toMatchObject({ name: 'VaultFsError', code: 'unavailable' })
      })
      expect(
        (await paths(await spaces.open(created.id))).filter((path) => path.startsWith('notes')),
      ).toEqual([])
    })

    it('does nothing when switching to the vault already active', async () => {
      const { fs, id } = await activeVault()
      const seen: VaultPath[][] = []
      fs.watch((changed) => {
        seen.push(changed)
      })

      await spaces.switchTo(id)

      await fs.write('notes/b.md', 'still writable')
      // Time for a message from another context to arrive, had one been sent.
      await new Promise((resolve) => setTimeout(resolve, 100))
      expect(seen).toEqual([['notes/b.md']])
    })

    it('refuses to switch to a folder it does not keep', async () => {
      const { id } = await activeVault()
      const planted = await storage.plantFolder()

      await expectRefusal(spaces.switchTo(planted), 'not-kept')
      await expectRefusal(spaces.switchTo(ulid()), 'not-kept')
      await expectRefusal(spaces.switchTo('../current'), 'not-kept')

      expect(await storage.pointer()).toBe(id)
    })

    it('adds a staged vault as the active one, keeping the vault active before', async () => {
      const { fs: old, id } = await activeVault()
      const seen: VaultPath[][] = []
      old.watch((changed) => {
        seen.push(changed)
      })
      const staged = await spaces.stageNew()
      const added = ulid()
      await staged.fs.write(VAULT_INFO, vaultInfo(added))
      await staged.fs.write('notes/b.md', 'second vault')

      await staged.commit()

      const newId = await storage.pointer()
      expect(newId).not.toBe(id)
      await expect.poll(() => seen).toContainEqual([''])
      expect((await (await restore(another())).readText('notes/b.md')).text).toBe('second vault')
      expect(await storage.folders()).toEqual([id, String(newId)].sort())
      expect(await registeredIds(storage)).toEqual([id, String(newId)].sort())
      expect((await spaces.list()).map((vault) => [vault.vaultId, vault.active])).toEqual([
        [expect.any(String), false],
        [added, true],
      ])
      expect((await old.readText('notes/a.md')).text).toBe('first vault')
      await staged.discard()
      expect(await storage.folders()).toContain(newId)
    })

    it('refuses to add a vault whose vaultId is already kept, leaving nothing behind', async () => {
      const { vaultId, id } = await activeVault()
      const other = await spaces.create()
      const registryBefore = await storage.readRegistry()

      for (const [twin, folder] of [
        [vaultId, id],
        [String(other.vaultId), other.id],
      ] as const) {
        const staged = await spaces.stageNew()
        await staged.fs.write('notes/c.md', 'a copy')
        await staged.fs.write(VAULT_INFO, vaultInfo(twin))

        const error = await expectRefusal(staged.commit(), 'already-kept')

        expect(error).toMatchObject({ folder, vaultId: twin })
        await staged.discard()
        expect(await storage.folders()).toEqual([id, other.id].sort())
        expect(await storage.pointer()).toBe(id)
        expect(await storage.readRegistry()).toBe(registryBefore)
      }
    })

    it('refuses to replace the active vault with one whose vaultId another kept vault has', async () => {
      const { vaultId, id } = await activeVault()
      const other = await spaces.create()

      const staged = await platform.stageVault()
      await staged.fs.write(VAULT_INFO, vaultInfo(String(other.vaultId)))
      await expectRefusal(staged.commit(), 'already-kept')
      await staged.discard()

      expect(await storage.folders()).toEqual([id, other.id].sort())
      expect(await storage.pointer()).toBe(id)

      // The same vault, imported again over itself, still replaces it as before.
      const again = await platform.stageVault()
      await again.fs.write(VAULT_INFO, vaultInfo(vaultId))
      await again.commit()
      const newId = String(await storage.pointer())
      expect(await storage.folders()).toEqual([other.id, newId].sort())
      expect(await registeredIds(storage)).toEqual([other.id, newId].sort())
    })

    it('forgets a kept vault that is not active, and its folder with it', async () => {
      const { id } = await activeVault()
      const created = await spaces.create()
      const opened = await spaces.open(created.id)
      const seen: VaultPath[][] = []
      opened.watch((changed) => {
        seen.push(changed)
      })

      await spaces.forget(created.id)

      expect(await storage.folders()).toEqual([id])
      expect(await registeredIds(storage)).toEqual([id])
      await expect.poll(() => seen).toContainEqual([''])
      await expectVaultFsError(spaces.open(created.id), 'unavailable')
      expect(await paths(await restore(another()))).toContain('notes/a.md')
    })

    it('refuses to forget the active vault, or a folder it does not keep', async () => {
      const { id } = await activeVault()
      const planted = await storage.plantFolder()

      await expectRefusal(spaces.forget(id), 'active')
      await expectRefusal(spaces.forget(planted), 'not-kept')
      await expectRefusal(spaces.forget('../vaults'), 'not-kept')

      expect(await storage.folders()).toEqual([id, planted].sort())
      expect(await registeredIds(storage)).toEqual([id])
    })

    it('forgets without an error a kept vault whose folder is already gone, or one forgotten before', async () => {
      const { id } = await activeVault()
      const gone = ulid()
      await storage.writeRegistry(
        JSON.stringify({
          v: 1,
          vaults: [
            { id, vaultId: null },
            { id: gone, vaultId: ulid() },
          ],
        }),
      )

      await spaces.forget(gone)
      await spaces.forget(gone)

      expect(await registeredIds(storage)).toEqual([id])
      expect(await storage.folders()).toEqual([id])
    })

    it('opens a kept vault by its folder, reading but not writing while it is not active', async () => {
      const { id } = await activeVault()
      const created = await spaces.create()

      const opened = await spaces.open(created.id)

      expect(await paths(opened)).toEqual(['.studydom', VAULT_INFO])
      await expectVaultFsError(opened.write('notes/x.md', 'x'), 'unavailable')
      expect(await storage.pointer()).toBe(id)
    })

    it('fails to open a folder that does not exist, and never opens another one', async () => {
      const { id } = await activeVault()
      const leftover = await storage.plantFolder()

      await expectVaultFsError(workspacesOf(another()).open(ulid()), 'unavailable')
      await expectVaultFsError(workspacesOf(another()).open('../current'), 'unavailable')

      // Opening by folder collects nothing, as a restore would.
      await workspacesOf(another()).open(id)
      expect(await storage.folders()).toEqual([id, leftover].sort())
    })

    it('changes nothing while the registry does not read well', async () => {
      const { id } = await activeVault()
      const created = await spaces.create()
      const broken = JSON.stringify({ v: 2, vaults: [] })
      await storage.writeRegistry(broken)

      await expectRefusal(spaces.list(), 'registry-unreadable')
      await expectRefusal(spaces.create(), 'registry-unreadable')
      await expectRefusal(spaces.switchTo(created.id), 'registry-unreadable')
      await expectRefusal(spaces.forget(created.id), 'registry-unreadable')
      const staged = await spaces.stageNew()
      await staged.fs.write(VAULT_INFO, vaultInfo(ulid()))
      await expectRefusal(staged.commit(), 'registry-unreadable')
      await staged.discard()

      expect(await storage.readRegistry()).toBe(broken)
      expect(await storage.pointer()).toBe(id)
      expect(await storage.folders()).toEqual([id, created.id].sort())
    })

    vitestIt('skips only cases it has', () => {
      expect(Object.keys(skip).filter((title) => !titles.has(title))).toEqual([])
    })
  })
}
