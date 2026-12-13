import { describe, expect, it } from 'vitest'
import { DIAGNOSTIC_IDS, type PasswordKeyParams } from '@/platform/types'
import {
  createDeviceDiagnostics,
  type DiagnosticsStorage,
  type PasswordKeyDerivation,
} from './diagnostics'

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

  describe('argon2', () => {
    const sets = [
      { name: 'a', m: 64, t: 2, p: 1 },
      { name: 'b', m: 128, t: 3, p: 4 },
      { name: 'c', m: 4_194_304, t: 2, p: 4 },
    ]

    function recorder(answer: (params: PasswordKeyParams, signal?: AbortSignal) => Promise<void>) {
      const calls: { params: PasswordKeyParams; password: string }[] = []
      const derive: PasswordKeyDerivation = async (password, params, options) => {
        calls.push({ params, password: new TextDecoder().decode(password) })
        await answer(params, options?.signal)
        return new Uint8Array(params.length)
      }
      return { calls, derive }
    }

    it('measures the plan sets by default: A (19 MiB, t2, p1), B (64 MiB, t3, p4), C (256 MiB, t2, p4)', async () => {
      const { calls, derive } = recorder(() => Promise.resolve())
      const result = await createDeviceDiagnostics({
        storage: undefined,
        indexedDB: undefined,
        argon2: { derive },
      }).run('argon2')
      expect(result).toMatchObject({
        ok: true,
        value: { a: 'm=19456 t=2 p=1', b: 'm=65536 t=3 p=4', c: 'm=262144 t=2 p=4' },
      })
      const costs = calls.map(({ params: { m, t, p } }) => `${String(m)}/${String(t)}/${String(p)}`)
      expect(costs).toEqual([
        ...Array<string>(4).fill('19456/2/1'),
        ...Array<string>(4).fill('65536/3/4'),
        ...Array<string>(4).fill('262144/2/4'),
      ])
      // Salt of 128 bits, key of 256 bits, in every call.
      expect(calls.every(({ params }) => params.salt.length === 16 && params.length === 32)).toBe(
        true,
      )
    })

    it('times each set: the first call apart, then the median of three', async () => {
      const { calls, derive } = recorder(() => Promise.resolve())
      const result = await createDeviceDiagnostics({
        storage: undefined,
        indexedDB: undefined,
        argon2: { sets: sets.slice(0, 2), derive },
      }).run('argon2')
      expect(result).toMatchObject({
        ok: true,
        value: { deviceMemory: null, runs: 3, a: 'm=64 t=2 p=1', b: 'm=128 t=3 p=4' },
      })
      for (const fact of ['aFirstMs', 'aMs', 'bFirstMs', 'bMs']) {
        expect(result.value[fact], fact).toEqual(expect.any(Number))
      }
      expect(calls.map(({ params }) => params.m)).toEqual([64, 64, 64, 64, 128, 128, 128, 128])
      for (const { params, password } of calls) {
        expect(params.salt).toHaveLength(16)
        expect(params.length).toBe(32)
        expect(password).toMatch(/\S/)
      }
      // A salt of its own for every set.
      expect(calls[0]?.params.salt).not.toEqual(calls[4]?.params.salt)
    })

    it('describes a set the device does not allocate and goes on with the next', async () => {
      const { calls, derive } = recorder((params) =>
        params.m > 1_000_000
          ? Promise.reject(
              new RangeError('WebAssembly.Memory.grow(): Maximum memory size exceeded'),
            )
          : Promise.resolve(),
      )
      const result = await createDeviceDiagnostics({
        storage: undefined,
        indexedDB: undefined,
        argon2: { sets: [sets[0], sets[2], sets[1]].filter((set) => set !== undefined), derive },
      }).run('argon2')
      expect(result.ok).toBe(true)
      expect(result.value['cError']).toBe(
        'RangeError: WebAssembly.Memory.grow(): Maximum memory size exceeded',
      )
      expect(result.value['cFirstMs']).toBeUndefined()
      expect(result.value['cMs']).toBeUndefined()
      expect(result.value['bMs']).toEqual(expect.any(Number))
      // The refused set is tried once, not four times.
      expect(calls.filter(({ params }) => params.m === 4_194_304)).toHaveLength(1)
    })

    it('fails when the floor, the first set, does not run, and still tries the others', async () => {
      const { derive } = recorder((params) =>
        params.m === 64 ? Promise.reject(new Error('sem memória')) : Promise.resolve(),
      )
      const result = await createDeviceDiagnostics({
        storage: undefined,
        indexedDB: undefined,
        argon2: { sets: sets.slice(0, 2), derive },
      }).run('argon2')
      expect(result).toMatchObject({
        ok: false,
        error: 'o conjunto a não rodou: Error: sem memória',
      })
      expect(result.value['bMs']).toEqual(expect.any(Number))
    })

    it('cuts a call that never answers at its own deadline, cancels it and goes on', async () => {
      const cancelled: unknown[] = []
      const { derive } = recorder((params, signal) =>
        params.m === 128
          ? new Promise<void>((_, reject) => {
              signal?.addEventListener('abort', () => {
                cancelled.push(signal.reason)
                reject(signal.reason as Error)
              })
            })
          : Promise.resolve(),
      )
      const result = await createDeviceDiagnostics({
        storage: undefined,
        indexedDB: undefined,
        argon2: {
          sets: [sets[1], sets[0]].filter((set) => set !== undefined),
          derive,
          callDeadline: 30,
        },
      }).run('argon2')
      expect(result.ok ? null : result.error).toBe(
        'o conjunto b não rodou: prazo de 30 ms esgotado',
      )
      expect(result.value['bError']).toBe('prazo de 30 ms esgotado')
      expect(result.value['aMs']).toEqual(expect.any(Number))
      expect(cancelled).toHaveLength(1)
    })

    it('cancels the derivation in flight when the whole measure runs out of time', async () => {
      let signalSeen: AbortSignal | undefined
      const { derive } = recorder((_, signal) => {
        signalSeen = signal
        return never()
      })
      const result = await createDeviceDiagnostics({
        storage: undefined,
        indexedDB: undefined,
        deadlines: { argon2: 40 },
        argon2: { sets, derive },
      }).run('argon2')
      expect(result).toMatchObject({ ok: false, error: 'prazo de 40 ms esgotado' })
      expect(signalSeen?.aborted).toBe(true)
    })

    it('says so where no worker can start, without rejecting', async () => {
      const result = await createDeviceDiagnostics({
        storage: undefined,
        indexedDB: undefined,
        argon2: { sets: sets.slice(0, 1) },
      }).run('argon2')
      expect(result).toMatchObject({
        ok: false,
        error: 'o conjunto a não rodou: Error: Worker ausente',
        value: { aError: 'Error: Worker ausente' },
      })
    })
  })

  it('clears nothing and says so where there is no storage', async () => {
    const diagnostics = createDeviceDiagnostics({ storage: undefined, indexedDB: undefined })
    expect(await diagnostics.clear()).toEqual({ ok: true })
  })
})
