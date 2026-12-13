import { ulid } from 'ulid'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Platform, VaultFS, VaultPath } from '@/platform/types'
import { expectVaultFsError } from './vaultfs-contract'

/**
 * The storage behind a platform that keeps its vaults itself, as a test reaches it: the vault
 * folders, the active pointer and the registry of the vaults kept, without the platform's locks.
 */
export interface KeptVaults {
  /** Ids of the vault folders in storage, sorted. */
  folders(): Promise<string[]>
  /** The active vault folder, or null before the first restore. */
  pointer(): Promise<string | null>
  /** The registry's text; null when there is no registry. */
  readRegistry(): Promise<string | null>
  /** Replaces the registry's text; null removes it, as on an origin from before registries. */
  writeRegistry(text: string | null): Promise<void>
  /** A vault folder with one file in it (`kept.md`), registered nowhere; returns its id. */
  plantFolder(): Promise<string>
}

export interface PlatformUnderTest {
  platform: Platform
  storage: KeptVaults
  /** Another platform on the same storage: another tab, or the index worker. */
  another: () => Platform
}

async function restore(platform: Platform): Promise<VaultFS> {
  const fs = await platform.restoreVault()
  if (fs === null) throw new Error('this platform keeps its vault itself and must restore it')
  return fs
}

async function paths(fs: VaultFS): Promise<VaultPath[]> {
  return (await fs.list('', { recursive: true })).map((entry) => entry.path)
}

function vaultInfo(vaultId: string): string {
  return JSON.stringify({ schemaVersion: 1, vaultId, createdAt: '2026-12-13T10:00:00.000Z' })
}

interface Registered {
  id: string
  vaultId: string | null
}

/** The registry's vaults (id and vaultId), as the platform left them. */
async function registered(storage: KeptVaults): Promise<Registered[]> {
  const text = await storage.readRegistry()
  if (text === null) throw new Error('no registry')
  const registry = JSON.parse(text) as { v: number; vaults: Registered[]; replacing?: unknown }
  expect(registry.v).toBe(1)
  expect(registry.replacing).toBeUndefined()
  return registry.vaults.map(({ id, vaultId }) => ({ id, vaultId }))
}

function registryOf(vaults: Registered[]): string {
  return JSON.stringify({ v: 1, vaults })
}

async function activeId(storage: KeptVaults): Promise<string> {
  const id = await storage.pointer()
  if (id === null) throw new Error('no active vault')
  return id
}

/**
 * Behavior shared by platforms that keep the vault themselves (browser, memory): one active
 * vault, replaced in a single step by a staged one. `make` returns a platform with no vault yet.
 */
export function platformContract(name: string, make: () => Promise<PlatformUnderTest>): void {
  describe(`Platform contract: ${name}`, { timeout: 30_000 }, () => {
    let platform: Platform
    let storage: KeptVaults
    let another: () => Platform

    beforeEach(async () => {
      ;({ platform, storage, another } = await make())
    })

    it('restores the same vault every time', async () => {
      const first = await restore(platform)
      await first.write('notes/a.md', 'a')

      const second = await restore(platform)

      expect((await second.readText('notes/a.md')).text).toBe('a')
    })

    it('stages into an empty area that the active vault does not see', async () => {
      const active = await restore(platform)
      await active.write('old.md', 'old')

      const staged = await platform.stageVault()
      await staged.fs.write('new.md', 'new')

      expect(await paths(staged.fs)).toEqual(['new.md'])
      expect(await paths(active)).toEqual(['old.md'])
      await staged.discard()
    })

    it('switches the active vault on commit and retires the old one', async () => {
      const active = await restore(platform)
      await active.write('old.md', 'old')
      const seen: VaultPath[][] = []
      active.watch((changed) => {
        seen.push(changed)
      })

      const staged = await platform.stageVault()
      await staged.fs.write('new.md', 'new')
      await staged.commit()

      expect(await paths(await restore(platform))).toEqual(['new.md'])
      expect(await paths(staged.fs)).toEqual(['new.md'])
      await expectVaultFsError(active.write('old.md', 'late edit'), 'unavailable')
      await expectVaultFsError(active.readText('old.md'), 'unavailable')
      await expect.poll(() => seen).toContainEqual([''])
      expect(await paths(await restore(platform))).toEqual(['new.md'])
    })

    it('discards a staged vault without touching the active one', async () => {
      const active = await restore(platform)
      await active.write('old.md', 'old')

      const staged = await platform.stageVault()
      await staged.fs.write('new.md', 'new')
      await staged.discard()

      expect((await (await restore(platform)).readText('old.md')).text).toBe('old')
      await expectVaultFsError(staged.fs.write('again.md', 'x'), 'unavailable')
      await expectVaultFsError(staged.commit(), 'unavailable')
    })

    it('treats a second commit, or a discard after commit, as a no-op', async () => {
      await restore(platform)
      const staged = await platform.stageVault()
      await staged.fs.write('new.md', 'new')

      await Promise.all([staged.commit(), staged.commit()])
      await staged.commit()
      await staged.discard()

      expect(await paths(await restore(platform))).toEqual(['new.md'])
    })

    it('refuses to commit over an active vault that changed after staging', async () => {
      const active = await restore(platform)
      await active.write('old.md', 'old')
      const staged = await platform.stageVault()
      await staged.fs.write('new.md', 'new')

      await active.write('edited-meanwhile.md', 'do not lose me')

      await expectVaultFsError(staged.commit(), 'changed')
      await staged.discard()
      expect(await paths(await restore(platform))).toEqual(['edited-meanwhile.md', 'old.md'])
    })

    it('refuses to commit when another staged vault was committed first', async () => {
      await restore(platform)
      const first = await platform.stageVault()
      const second = await platform.stageVault()
      await first.fs.write('first.md', '1')
      await second.fs.write('second.md', '2')

      await first.commit()

      await expectVaultFsError(second.commit(), 'changed')
      await second.discard()
      expect(await paths(await restore(platform))).toEqual(['first.md'])
    })

    it('registers the active vault on first open, with its vaultId once vault.json exists', async () => {
      const fs = await restore(platform)
      const id = await activeId(storage)

      expect(await registered(storage)).toEqual([{ id, vaultId: null }])

      const vaultId = ulid()
      await fs.write('.studydom/vault.json', vaultInfo(vaultId))
      await restore(platform)

      expect(await registered(storage)).toEqual([{ id, vaultId }])
    })

    it('registers the vault an origin from before registries already has (the update)', async () => {
      const fs = await restore(platform)
      const vaultId = ulid()
      await fs.write('.studydom/vault.json', vaultInfo(vaultId))
      await fs.write('notes/a.md', 'mine')
      await storage.writeRegistry(null)

      const reopened = await restore(another())

      expect((await reopened.readText('notes/a.md')).text).toBe('mine')
      expect(await registered(storage)).toEqual([{ id: await activeId(storage), vaultId }])
    })

    it('keeps a registered vault folder that is not the active one, in every tab', async () => {
      await restore(platform)
      const id = await activeId(storage)
      const kept = await storage.plantFolder()
      const leftover = await storage.plantFolder()
      await storage.writeRegistry(
        registryOf([
          { id, vaultId: null },
          { id: kept, vaultId: ulid() },
        ]),
      )

      await restore(platform)
      await restore(another())

      expect(await storage.folders()).toEqual([id, kept].sort())
      expect(await storage.folders()).not.toContain(leftover)
      expect((await registered(storage)).map((entry) => entry.id).sort()).toEqual([id, kept].sort())
    })

    it('collects a folder left by an interrupted import on the first open after the update', async () => {
      await restore(platform)
      const id = await activeId(storage)
      const leftover = await storage.plantFolder()
      await storage.writeRegistry(null)

      await restore(another())

      expect(await storage.folders()).toEqual([id])
      expect(await storage.folders()).not.toContain(leftover)
      expect(await registered(storage)).toEqual([{ id, vaultId: null }])
    })

    for (const [problem, text] of [
      ['not JSON', '{"v":1,"vaults":['],
      ['a later version', JSON.stringify({ v: 2, vaults: [] })],
      ['an entry that is not a vault folder', JSON.stringify({ v: 1, vaults: [{ id: 'x' }] })],
      ['a field this version does not know', JSON.stringify({ v: 1, vaults: [], owner: 'x' })],
      ['a folder listed twice', '__twice__'],
    ] as const) {
      it(`deletes nothing and keeps the registry as it is when it has ${problem}`, async () => {
        await restore(platform)
        const id = await activeId(storage)
        const unregistered = await storage.plantFolder()
        const broken =
          text === '__twice__'
            ? registryOf([
                { id, vaultId: null },
                { id, vaultId: null },
              ])
            : text
        await storage.writeRegistry(broken)

        const fs = await restore(another())
        await fs.write('still-opens.md', 'yes')

        expect(await storage.folders()).toEqual([id, unregistered].sort())
        expect(await storage.readRegistry()).toBe(broken)
      })
    }

    it('rewrites an empty registry with the active vault, collecting nothing that time', async () => {
      await restore(platform)
      const id = await activeId(storage)
      const unregistered = await storage.plantFolder()
      await storage.writeRegistry('')

      await restore(platform)

      expect(await storage.folders()).toEqual([id, unregistered].sort())
      expect(await registered(storage)).toEqual([{ id, vaultId: null }])
    })

    it('drops a registered folder that is gone from storage, without an error', async () => {
      await restore(platform)
      const id = await activeId(storage)
      const gone = ulid()
      await storage.writeRegistry(
        registryOf([
          { id: gone, vaultId: ulid() },
          { id, vaultId: null },
        ]),
      )

      await restore(platform)

      expect(await registered(storage)).toEqual([{ id, vaultId: null }])
    })

    it('replacing takes the old vault out of the registry and registers the new one', async () => {
      const active = await restore(platform)
      const oldId = await activeId(storage)
      await active.write('.studydom/vault.json', vaultInfo(ulid()))
      const kept = await storage.plantFolder()
      await storage.writeRegistry(
        registryOf([
          { id: oldId, vaultId: null },
          { id: kept, vaultId: ulid() },
        ]),
      )
      const keptEntry = (await registered(storage))[1]

      const staged = await platform.stageVault()
      const newVaultId = ulid()
      await staged.fs.write('.studydom/vault.json', vaultInfo(newVaultId))
      await staged.commit()

      const newId = await activeId(storage)
      expect(newId).not.toBe(oldId)
      expect(await storage.folders()).toEqual([kept, newId].sort())
      expect(await registered(storage)).toEqual([keptEntry, { id: newId, vaultId: newVaultId }])
      await restore(another())
      expect(await storage.folders()).toEqual([kept, newId].sort())
    })

    it('replacing over an unreadable registry still deletes the old vault and nothing else', async () => {
      await restore(platform)
      const oldId = await activeId(storage)
      const unregistered = await storage.plantFolder()
      await storage.writeRegistry('{"v":2}')

      const staged = await platform.stageVault()
      await staged.fs.write('new.md', 'new')
      await staged.commit()

      const newId = await activeId(storage)
      expect(await storage.folders()).toEqual([newId, unregistered].sort())
      expect(await storage.folders()).not.toContain(oldId)
      expect(await storage.readRegistry()).toBe('{"v":2}')
    })

    it('keeps device state in the local store', async () => {
      expect(await platform.local.get('theme')).toBeUndefined()

      await platform.local.set('theme', { mode: 'dark', since: 3 })
      expect(await platform.local.get('theme')).toEqual({ mode: 'dark', since: 3 })

      await platform.local.delete('theme')
      expect(await platform.local.get('theme')).toBeUndefined()
    })

    it('answers storage questions without throwing', async () => {
      expect(typeof (await platform.storage.persisted())).toBe('boolean')
      const estimate = await platform.storage.estimate()
      if (estimate !== null) {
        expect(estimate.quota).toBeGreaterThanOrEqual(0)
        expect(estimate.usage).toBeGreaterThanOrEqual(0)
      }
    })
  })
}
