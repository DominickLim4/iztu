import { ulid } from 'ulid'
import { afterEach, describe, expect, it } from 'vitest'
import { server } from 'vitest/browser'
import { DIAGNOSTIC_IDS, type DiagnosticResult } from '@/platform/types'
import { ARGON2_SETS, createDeviceDiagnostics } from './diagnostics'

// The device diagnostics in a real engine: every measure comes back, ok or with its error
// described, and none rejects; the test key is read back by a second run as the same key; and
// "Apagar dados do diagnóstico" leaves neither the database nor the folder behind. The Argon2id
// measure runs here with set A alone (the floor); B and C are timed by the e2e, in the built app.

const names: string[] = []

afterEach(async () => {
  for (const name of names.splice(0)) {
    indexedDB.deleteDatabase(name)
    const root = await navigator.storage.getDirectory()
    await root.removeEntry(name, { recursive: true }).catch(() => undefined)
  }
})

const floor = ARGON2_SETS.slice(0, 1)

function fresh() {
  const name = `diag-test-${ulid()}`
  names.push(name)
  return { name, diagnostics: createDeviceDiagnostics({ name, argon2: { sets: floor } }) }
}

async function folderExists(name: string): Promise<boolean> {
  const root = await navigator.storage.getDirectory()
  return root.getDirectoryHandle(name).then(
    () => true,
    () => false,
  )
}

async function databaseExists(name: string): Promise<boolean> {
  return (await indexedDB.databases()).some((database) => database.name === name)
}

describe('device diagnostics', { timeout: 120_000 }, () => {
  it('runs every measure to an answer, and the ones the app needs work', async () => {
    const { name, diagnostics } = fresh()
    const results: DiagnosticResult[] = []
    for (const id of DIAGNOSTIC_IDS) results.push(await diagnostics.run(id))
    const byId = Object.fromEntries(results.map((result) => [result.id, result]))

    for (const result of results) {
      if (!result.ok) expect(result.error, result.id).toMatch(/\S/)
    }
    // What the app itself relies on works in every engine it supports.
    for (const id of ['env', 'storage.persisted', 'storage.estimate', 'opfs', 'idb'] as const) {
      expect(byId[id], `${id} in ${server.browser}`).toMatchObject({ ok: true })
    }
    expect(byId['opfs']?.value).toMatchObject({ same: true, writable: true, removed: true })
    // The measure deletes its folder itself.
    expect(await folderExists(name)).toBe(false)
    expect(byId['crypto.primitives']).toMatchObject({
      ok: true,
      value: { ecdsaP256: true, ecdhP256: true, aesGcm256: true, hkdfSha256: true },
    })
    expect(byId['crypto.key-kept']).toMatchObject({
      ok: true,
      value: { state: 'criada', extractable: false, exportRefused: true, decrypted: true },
    })
    expect(byId['pbkdf2']).toMatchObject({ ok: true, value: { runs: 3 } })
    expect(byId['argon2']).toMatchObject({ ok: true, value: { runs: 3, a: 'm=19456 t=2 p=1' } })
    expect(byId['argon2']?.value['aFirstMs']).toEqual(expect.any(Number))
    expect(byId['argon2']?.value['aMs']).toEqual(expect.any(Number))
    expect(byId['argon2']?.value['aError']).toBeUndefined()
    expect(byId['sw']).toMatchObject({ ok: true, value: { supported: true } })
  })

  it('describes a memory the engine refuses and goes on with the next set', async () => {
    const result = await createDeviceDiagnostics({
      name: `diag-test-${ulid()}`,
      argon2: {
        sets: [
          { name: 'a', m: 64, t: 1, p: 1 },
          // 4 GiB and a block more: past what a 32-bit WebAssembly memory can ever hold.
          { name: 'x', m: 4_194_304, t: 1, p: 1 },
          { name: 'b', m: 256, t: 1, p: 4 },
        ],
      },
    }).run('argon2')
    expect(result.ok).toBe(true)
    expect(result.value['xError']).toMatch(/^RangeError: /)
    expect(result.value['bMs']).toEqual(expect.any(Number))
  })

  it('reads the test key back, the same key, in a second run', async () => {
    const { name } = fresh()
    const first = await createDeviceDiagnostics({ name }).run('crypto.key-kept')
    // A new instance stands for the app opened again.
    const second = await createDeviceDiagnostics({ name }).run('crypto.key-kept')
    expect(first).toMatchObject({ ok: true, value: { state: 'criada' } })
    expect(second).toMatchObject({ ok: true, value: { state: 'relida', decrypted: true } })
    expect(second.value['createdAt']).toBe(first.value['createdAt'])
  })

  it('clears the database and the folder it keeps, also a folder an interrupted run left', async () => {
    const { name, diagnostics } = fresh()
    await diagnostics.run('crypto.key-kept')
    const root = await navigator.storage.getDirectory()
    await (
      await root.getDirectoryHandle(name, { create: true })
    ).getFileHandle('probe.bin', {
      create: true,
    })
    expect(await databaseExists(name)).toBe(true)
    expect(await folderExists(name)).toBe(true)

    expect(await diagnostics.clear()).toEqual({ ok: true })
    expect(await databaseExists(name)).toBe(false)
    expect(await folderExists(name)).toBe(false)
    // Clearing what is already gone is no error.
    expect(await diagnostics.clear()).toEqual({ ok: true })
  })

  it('leaves the origin private file system as it found it', async () => {
    const { name, diagnostics } = fresh()
    const root = await navigator.storage.getDirectory()
    const before: string[] = []
    for await (const entry of root.keys()) before.push(entry)
    await diagnostics.run('opfs')
    await diagnostics.run('idb')
    const after: string[] = []
    for await (const entry of root.keys()) after.push(entry)
    expect(after.sort()).toEqual(before.sort())
    expect(await databaseExists(name)).toBe(true)
  })
})
