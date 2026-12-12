import { describe, expect, it } from 'vitest'
import { DIAGNOSTIC_IDS } from '@/platform/types'
import { createDeviceDiagnostics, type DiagnosticsStorage } from './diagnostics'

// In Node there is no origin storage, no IndexedDB and no service worker: each measure must still
// come back, described, and never reject. A browser that never answers must not hold a measure
// past its deadline.

const never = <T>() => new Promise<T>(() => undefined)

describe('device diagnostics', () => {
  it('answers every measure without rejecting where the browser has none of the storage', async () => {
    const diagnostics = createDeviceDiagnostics({ storage: undefined, indexedDB: undefined })
    for (const id of DIAGNOSTIC_IDS) {
      const result = await diagnostics.run(id)
      expect(result.id).toBe(id)
      expect(result.ms).toBeGreaterThanOrEqual(0)
      if (!result.ok) expect(result.error).toMatch(/\S/)
    }
    const storage = await diagnostics.run('storage.persisted')
    expect(storage.ok ? null : storage.error).toMatch(/navigator\.storage/)
    const kept = await diagnostics.run('crypto.key-kept')
    expect(kept.ok ? null : kept.error).toMatch(/IndexedDB/)
  }, 30_000)

  it('stops waiting for a browser that never answers at the measure deadline', async () => {
    const storage: DiagnosticsStorage = {
      persisted: () => Promise.resolve(false),
      persist: never,
      estimate: never,
      getDirectory: never,
    }
    const diagnostics = createDeviceDiagnostics({
      storage,
      indexedDB: undefined,
      deadlines: { 'storage.persist': 40, 'storage.estimate': 40, opfs: 40 },
    })
    const started = Date.now()
    const results = await Promise.all([
      diagnostics.run('storage.persist'),
      diagnostics.run('storage.estimate'),
      diagnostics.run('opfs'),
    ])
    expect(Date.now() - started).toBeLessThan(2_000)
    for (const result of results) {
      expect(result).toMatchObject({ ok: false, error: 'prazo de 40 ms esgotado' })
    }
  })

  it('describes a browser call that throws instead of answering, and keeps the facts found', async () => {
    const storage: DiagnosticsStorage = {
      persisted: () => {
        throw new TypeError('Illegal invocation')
      },
      persist: () => Promise.reject(new DOMException('denied', 'NotAllowedError')),
      estimate: () => Promise.resolve({ usage: 2048 }),
      getDirectory: () => Promise.reject(new DOMException('no', 'SecurityError')),
    }
    const diagnostics = createDeviceDiagnostics({ storage, indexedDB: undefined })
    expect(await diagnostics.run('storage.persisted')).toMatchObject({
      ok: false,
      error: 'TypeError: Illegal invocation',
    })
    expect(await diagnostics.run('storage.persist')).toMatchObject({
      ok: false,
      error: 'NotAllowedError: denied',
    })
    expect(await diagnostics.run('storage.estimate')).toMatchObject({
      ok: true,
      value: { usage: 2048, quota: null },
    })
    expect(await diagnostics.run('opfs')).toMatchObject({
      ok: false,
      error: 'SecurityError: no',
    })
  })

  it('measures the primitives an account would use and says which curves exist', async () => {
    const diagnostics = createDeviceDiagnostics({ storage: undefined, indexedDB: undefined })
    const result = await diagnostics.run('crypto.primitives')
    expect(result).toMatchObject({
      ok: true,
      value: { ecdsaP256: true, ecdhP256: true, aesGcm256: true, hkdfSha256: true },
    })
    // Node has both; a browser without them reports the error instead of true.
    expect(result.value['ed25519']).toBe(true)
    expect(result.value['x25519']).toBe(true)
  })

  it('times PBKDF2 at both counts as the median of three runs', async () => {
    const diagnostics = createDeviceDiagnostics({ storage: undefined, indexedDB: undefined })
    const result = await diagnostics.run('pbkdf2')
    expect(result.ok).toBe(true)
    expect(result.value['runs']).toBe(3)
    expect(result.value['it100000Ms']).toEqual(expect.any(Number))
    expect(result.value['it600000Ms']).toEqual(expect.any(Number))
  }, 30_000)

  it('clears nothing and says so where there is no storage', async () => {
    const diagnostics = createDeviceDiagnostics({ storage: undefined, indexedDB: undefined })
    expect(await diagnostics.clear()).toEqual({ ok: true })
  })
})
