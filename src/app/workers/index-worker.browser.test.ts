import { ulid } from 'ulid'
import { afterEach, describe, expect, it } from 'vitest'
import { createIndexCacheName, createIndexedDbIndexCache } from '@/platform/opfs/index-cache'
import { createOpfsPlatform } from '@/platform/opfs/opfs'
import { createIndexedDbMountStore, createMountStoreName } from '@/platform/mounts/idb-mount-store'
import { expectVaultFsError, rejectionOf } from '@/platform/testing/vaultfs-contract'
import type { Platform, VaultFS, VaultPath } from '@/platform/types'
import { INDEX_VERSION, createVault, type IndexEvent, type VaultIndexHandle } from '@/vault'
import { COURSES_LIST } from '@/vault/contrib/courses-queries'
import { IndexWorkerError, createIndexClient } from './index-client'

// The real index worker, over the real OPFS adapter and IndexedDB, in each engine.

const namespaces: string[] = []
const clients: VaultIndexHandle[] = []

afterEach(async () => {
  for (const client of clients.splice(0)) client.dispose()
  const opfs = await navigator.storage.getDirectory()
  for (const namespace of namespaces.splice(0)) {
    await opfs.removeEntry(namespace, { recursive: true }).catch(() => undefined)
    indexedDB.deleteDatabase(`${namespace}-local`)
    indexedDB.deleteDatabase(createIndexCacheName(namespace))
    indexedDB.deleteDatabase(createMountStoreName(namespace))
  }
})

interface Setup {
  namespace: string
  platform: Platform
  fs: VaultFS
  vaultId: string
  /** The vault's folder, which the page names to the worker. */
  folder: string
}

async function namespaceDir(namespace: string): Promise<FileSystemDirectoryHandle> {
  return (await navigator.storage.getDirectory()).getDirectoryHandle(namespace)
}

async function vaultFolders(namespace: string): Promise<string[]> {
  const vaults = await (await namespaceDir(namespace)).getDirectoryHandle('vaults')
  const names: string[] = []
  for await (const name of vaults.keys()) names.push(name)
  return names.sort()
}

/** The active vault's folder, as storage holds it. */
async function pointer(namespace: string): Promise<string> {
  const file = await (await (await namespaceDir(namespace)).getFileHandle('current')).getFile()
  return (await file.text()).trim()
}

async function setup(files: Record<VaultPath, string>): Promise<Setup> {
  const namespace = `test-${ulid()}`
  namespaces.push(namespace)
  const platform = createOpfsPlatform({ namespace })
  const fs = await platform.restoreVault()
  if (fs === null) throw new Error('no vault')
  const { info } = await createVault(fs)
  for (const [path, text] of Object.entries(files)) await fs.write(path, text)
  return { namespace, platform, fs, vaultId: info.vaultId, folder: await pointer(namespace) }
}

function client(options: Parameters<typeof createIndexClient>[0]): VaultIndexHandle {
  const index = createIndexClient(options)
  clients.push(index)
  return index
}

async function ready(index: VaultIndexHandle): Promise<void> {
  await expect.poll(async () => (await index.status()).phase, { timeout: 20_000 }).toBe('ready')
}

function nextEvent(
  index: VaultIndexHandle,
  matches: (event: IndexEvent) => boolean,
): Promise<IndexEvent> {
  return new Promise((resolve) => {
    const stop = index.subscribe((event) => {
      if (!matches(event)) return
      stop()
      resolve(event)
    })
  })
}

const NOTES = {
  'notes/Grafos.md': '---\ntags: [estudo]\n---\n# Grafos\n\nBusca em largura e [[Árvores]].\n',
  'notes/Árvores.md': '# Árvores\n\nVer [[Grafos]]. Revisão espaçada.\n',
  'notes/vazia/.keep': '',
}

describe('vault index in a dedicated worker', { timeout: 60_000 }, () => {
  it('indexes the vault and follows what the page writes', async () => {
    const { namespace, fs, vaultId, folder } = await setup(NOTES)
    const index = client({ vaultId, folder, namespace })
    await ready(index)

    expect((await index.tree()).map((entry) => entry.path)).toEqual([
      'notes',
      'notes/Grafos.md',
      'notes/vazia',
      'notes/Árvores.md',
    ])
    expect((await index.search('revisao')).map((hit) => hit.path)).toEqual(['notes/Árvores.md'])
    expect((await index.note('notes/Grafos.md'))?.tags).toEqual(['estudo'])

    const changed = nextEvent(index, (event) => event.changed.includes('notes/Filas.md'))
    await fs.write('notes/Filas.md', 'Filas de prioridade usam [[Grafos]]?\n')
    await changed

    expect((await index.backlinks('notes/Grafos.md')).map((link) => link.from)).toEqual([
      'notes/Filas.md',
      'notes/Árvores.md',
    ])
    expect(await index.resolveLink('Filas', 'notes/Grafos.md')).toBe('notes/Filas.md')
  })

  it('computes the profile in the worker and pages its history', async () => {
    const reviews = Array.from({ length: 30 }, (_, index) => {
      const at = new Date(Date.UTC(2026, 10, 1, 12) + index * 86_400_000).toISOString()
      return JSON.stringify({
        v: 1,
        id: ulid(Date.parse(at)),
        at,
        device: 'mac-a1',
        type: 'review',
        item: 'c-1',
        kind: 'card',
        rating: 3,
      })
    })
    const { namespace, vaultId, folder } = await setup({
      ...NOTES,
      '.studydom/log/mac-a1/2026-11.jsonl': `${reviews.join('\n')}\n`,
    })
    const index = client({ vaultId, folder, namespace })
    await ready(index)
    const profile = await index.profile('2026-11-30T20:00:00.000Z', 'America/Sao_Paulo')
    expect(profile.totals).toMatchObject({ reviews: 30, points: 60, studyDays: 30 })
    expect(profile.streak).toEqual({ current: 30, longest: 30 })
    expect(profile.badges.find((badge) => badge.id === 'sequencia')?.tier).toBe('prata')
    expect(profile.grid.cells.at(-1)?.date).toBe('2026-11-30')
    const page = await index.profileHistory(null, 25, 'America/Sao_Paulo')
    const rest = await index.profileHistory(page.next, 25, 'America/Sao_Paulo')
    expect(rest.days.flatMap((day) => day.entries)).toHaveLength(5)
    expect(rest.next).toBeNull()
  })

  it('shows the device’s mounts, and follows a mount the page stores or removes', async () => {
    const { namespace, vaultId, folder } = await setup(NOTES)
    const store = createIndexedDbMountStore({ databaseName: createMountStoreName(namespace) })
    const encoder = new TextEncoder()
    const mount = (title: string) => ({
      id: 'turma-a',
      origin: { organization: 'org-sintetica', turma: 'turma-manha' },
      publication: 1,
      folder: 'grafos-turma',
      files: new Map([
        [
          'courses/course.md',
          encoder.encode(`---\ntype: course\ntitle: ${title}\n---\n- [[aula]]\n`),
        ],
        ['courses/aula.md', encoder.encode('---\ntype: lesson\n---\nTexto.\n')],
      ]),
    })
    try {
      await store.put(mount('Grafos da turma'))
      const index = client({ vaultId, folder, namespace })
      await ready(index)
      const courses = () => index.contribution(COURSES_LIST)

      expect((await courses()).map((course) => [course.title, course.mount])).toEqual([
        ['Grafos da turma', { id: 'turma-a', folder: 'grafos-turma' }],
      ])
      await store.put(mount('Grafos, segunda publicação'))
      await expect
        .poll(async () => (await courses()).map((course) => course.title), { timeout: 20_000 })
        .toEqual(['Grafos, segunda publicação'])
      await store.remove('turma-a')
      await expect.poll(async () => (await courses()).length, { timeout: 20_000 }).toBe(0)
    } finally {
      store.close()
    }
  })

  it('keeps its cache in IndexedDB and answers the same from it after a restart', async () => {
    const { namespace, vaultId, folder } = await setup(NOTES)
    const first = client({ vaultId, folder, namespace })
    await ready(first)
    const notes = await first.notes()
    const cache = createIndexedDbIndexCache(createIndexCacheName(namespace))
    await expect.poll(async () => (await cache.load(vaultId))?.version).toBe(INDEX_VERSION)
    expect(Object.keys((await cache.load(vaultId))?.entries ?? {}).sort()).toEqual([
      'notes/Grafos.md',
      'notes/Árvores.md',
    ])
    first.dispose()

    const second = client({ vaultId, folder, namespace })
    await ready(second)

    expect(await second.notes()).toEqual(notes)
  })

  it('fails as unavailable when the vault is replaced, so its owner can start a new one', async () => {
    const { namespace, platform, vaultId, folder } = await setup(NOTES)
    const index = client({ vaultId, folder, namespace })
    await ready(index)
    const failed = nextEvent(index, (event) => event.status.phase === 'error')

    const staged = await platform.stageVault()
    await createVault(staged.fs)
    await staged.commit()

    expect((await failed).status).toMatchObject({ errorCode: 'unavailable' })
    await expectVaultFsError(index.notes(), 'unavailable')
  })

  it('refuses to index a vault other than the one asked for', async () => {
    const { namespace, folder } = await setup(NOTES)
    const index = client({ vaultId: '01JE5Z1AXRQ2N4V6B8D0F2H4K6', folder, namespace })

    await expect
      .poll(async () => (await index.status()).errorCode, { timeout: 20_000 })
      .toBe('unavailable')
    await expectVaultFsError(index.tree(), 'unavailable')
  })

  it('fails when the folder it is asked for does not exist, and never opens another', async () => {
    const { namespace, vaultId } = await setup(NOTES)
    const index = client({ vaultId, folder: ulid(), namespace })

    await expect
      .poll(async () => (await index.status()).errorCode, { timeout: 20_000 })
      .toBe('unavailable')
    await expectVaultFsError(index.tree(), 'unavailable')
  })

  it('opens the folder it is asked for, without collecting the other vaults kept', async () => {
    const { namespace, vaultId, folder } = await setup(NOTES)
    const vaults = await (await namespaceDir(namespace)).getDirectoryHandle('vaults')
    const [kept, leftover] = [ulid(), ulid()]
    for (const id of [kept, leftover]) await vaults.getDirectoryHandle(id, { create: true })
    // Only `folder` and `kept` are registered: a restore would collect `leftover`.
    const registry = await (
      await (await namespaceDir(namespace)).getFileHandle('vaults.json')
    ).createWritable()
    await registry.write(
      JSON.stringify({
        v: 1,
        vaults: [
          { id: folder, vaultId },
          { id: kept, vaultId: ulid() },
        ],
      }),
    )
    await registry.close()

    const index = client({ vaultId, folder, namespace })
    await ready(index)

    expect((await index.notes()).map((note) => note.path)).toContain('notes/Grafos.md')
    expect(await vaultFolders(namespace)).toEqual([folder, kept, leftover].sort())
  })

  it('opens the vault of its page even after another tab made another vault the active one', async () => {
    const { namespace, vaultId, folder } = await setup(NOTES)
    // Another vault becomes the active one (as Workspaces.switchTo does): the pointer moves.
    const app = await namespaceDir(namespace)
    const next = ulid()
    await (await app.getDirectoryHandle('vaults')).getDirectoryHandle(next, { create: true })
    const current = await (await app.getFileHandle('current')).createWritable()
    await current.write(next)
    await current.close()

    // An index made for the page's vault meanwhile (its owner retrying) still opens that vault.
    const index = client({ vaultId, folder, namespace })
    await ready(index)

    expect((await index.search('revisao')).map((hit) => hit.path)).toEqual(['notes/Árvores.md'])
    expect(await pointer(namespace)).toBe(next)
    expect(await vaultFolders(namespace)).toEqual([folder, next].sort())
  })

  it('reports a worker script that cannot load as a worker error', async () => {
    const index = client({
      vaultId: '01JE5Z1AXRQ2N4V6B8D0F2H4K6',
      folder: '01JE5Z1AXRQ2N4V6B8D0F2H4K7',
      createWorker: () => new Worker(new URL('./nao-existe.js', location.href), { type: 'module' }),
    })

    await expect
      .poll(async () => (await index.status()).errorCode, { timeout: 20_000 })
      .toBe('worker')
    expect(await rejectionOf(index.notes())).toBeInstanceOf(IndexWorkerError)
  })

  it('rejects what is pending when disposed', async () => {
    const { namespace, vaultId, folder } = await setup(NOTES)
    const index = client({ vaultId, folder, namespace })
    const pending = index.notes()

    index.dispose()

    await expectVaultFsError(pending, 'unavailable')
  })
})
