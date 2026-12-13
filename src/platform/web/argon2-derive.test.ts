import { argon2Sync } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { deriveArgon2id, type Argon2Reply, type Argon2Request } from './argon2-derive'

// The derivation the Argon2id worker runs (hash-wasm), checked against Node's own Argon2id: the
// same password, salt and costs give the same key, byte for byte. A request the worker cannot run
// comes back described, never thrown; and the worker's copy of the password is zeroed.

const encoder = new TextEncoder()

function request(overrides: Partial<Argon2Request> = {}): Argon2Request {
  return {
    password: encoder.encode('senha de teste do diagnóstico'),
    salt: Uint8Array.from({ length: 16 }, (_, index) => index * 7 + 1),
    m: 64,
    t: 2,
    p: 1,
    length: 32,
    ...overrides,
  }
}

function nodeKey({ password, salt, m, t, p, length }: Argon2Request): Uint8Array {
  return new Uint8Array(
    argon2Sync('argon2id', {
      message: password,
      nonce: salt,
      memory: m,
      passes: t,
      parallelism: p,
      tagLength: length,
    }),
  )
}

function key(reply: Argon2Reply): Uint8Array {
  if (!reply.ok) throw new Error(`${reply.name}: ${reply.message}`)
  return reply.key
}

describe('deriveArgon2id', () => {
  it.each([
    { name: 'set A (19 MiB, t2, p1)', m: 19_456, t: 2, p: 1, length: 32 },
    { name: 'a small set with four lanes', m: 256, t: 3, p: 4, length: 32 },
    { name: 'a short key', m: 64, t: 1, p: 2, length: 16 },
  ])('gives the key Node gives for $name', async ({ m, t, p, length }) => {
    const sent = request({ m, t, p, length })
    const expected = nodeKey(request({ m, t, p, length }))
    const derived = key(await deriveArgon2id(sent))
    expect(derived).toHaveLength(length)
    expect(Buffer.from(derived).toString('hex')).toBe(Buffer.from(expected).toString('hex'))
  })

  it('gives another key for another salt', async () => {
    const one = key(await deriveArgon2id(request()))
    const other = key(await deriveArgon2id(request({ salt: new Uint8Array(16).fill(9) })))
    expect(Buffer.from(one).equals(Buffer.from(other))).toBe(false)
  })

  it('zeroes its copy of the password once the key is derived, and on failure', async () => {
    const sent = request()
    key(await deriveArgon2id(sent))
    expect(sent.password.every((byte) => byte === 0)).toBe(true)

    const refused = request({ m: 4_194_304, t: 1 })
    await deriveArgon2id(refused)
    expect(refused.password.every((byte) => byte === 0)).toBe(true)
  })

  it('hands back a key of its own, not a view of the WebAssembly memory', async () => {
    const derived = key(await deriveArgon2id(request()))
    expect(derived.byteOffset).toBe(0)
    expect(derived.buffer.byteLength).toBe(derived.length)
  })

  it('describes a memory the engine refuses to allocate instead of throwing', async () => {
    // 4 GiB and a block more: past what a 32-bit WebAssembly memory can ever hold.
    const reply = await deriveArgon2id(request({ m: 4_194_304, t: 1 }))
    expect(reply).toMatchObject({ ok: false, name: 'RangeError' })
  })

  it.each([
    ['a password that is not bytes', { password: 'senha' }],
    ['an empty password', { password: new Uint8Array(0) }],
    ['a salt under 8 bytes', { salt: new Uint8Array(4) }],
    ['a fractional memory', { m: 64.5 }],
    ['less memory than 8 KiB per lane', { m: 16, p: 4 }],
    ['no pass', { t: 0 }],
    ['no lane', { p: 0 }],
    ['a key under 4 bytes', { length: 2 }],
    ['a key over 1 KiB', { length: 2048 }],
  ])('refuses %s, described', async (_, overrides) => {
    const reply = await deriveArgon2id({ ...request(), ...overrides })
    expect(reply).toMatchObject({ ok: false, name: 'TypeError' })
  })

  it('refuses a message that is not a request at all', async () => {
    for (const message of [null, 'senha', 42, { password: new Uint8Array(4) }]) {
      expect(await deriveArgon2id(message)).toMatchObject({ ok: false, name: 'TypeError' })
    }
  })
})
